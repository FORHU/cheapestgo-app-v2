import { channel } from 'node:diagnostics_channel';
import { randomBytes, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Agent, request as post } from 'node:https';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { normalizeAppPath } from 'next/dist/shared/lib/router/utils/app-paths';
import { getRouteRegex } from 'next/dist/shared/lib/router/utils/route-regex';
import { DEPLOYMENT_BRAND_NAME } from './brand';

const attr = (key: string, text: string) => ({ key, value: { stringValue: text } });
const service = DEPLOYMENT_BRAND_NAME === 'AirangGo' ? 'airanggo-web' : 'cheapestgo-web';
const validId = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
let active = false;

export function startServerMonitoring() {
    if (active) return;
    try {
        const dir = process.env.TELEMETRY_CERT_DIR ?? '/run/monitoring';
        const endpoint = new URL('/v1/logs', process.env.TELEMETRY_ENDPOINT);
        if (endpoint.protocol !== 'https:' || endpoint.username || endpoint.password) return;
        const agent = new Agent({ ca: readFileSync(join(dir, 'ca.pem')), cert: readFileSync(join(dir, 'cert.pem')),
            key: readFileSync(join(dir, 'key.pem')), keepAlive: true, maxSockets: 2 });
        const manifest = JSON.parse(readFileSync(join(process.cwd(), process.env.NEXT_DIST_DIR ?? '.next', 'server/app-paths-manifest.json'), 'utf8'));
        const routes = Object.keys(manifest).map(normalizeAppPath).sort((a,b) => Number(a.includes('[')) - Number(b.includes('[')))
            .map(template => ({ template, re: getRouteRegex(template).re }));
        const resource = { attributes: [attr('service.name', service), attr('deployment.environment.name', process.env.DEPLOY_ENV ?? process.env.NODE_ENV ?? 'unknown')] };
        const spans: object[] = [];
        const starts = new WeakMap<IncomingMessage, { id: string; trace: string; start: number; span: string; unixMs: number }>();
        const logs: object[] = [];
        let busy = false, dropped = 0;
        const onStart = (value: unknown) => {
            const { request, response } = value as { request: IncomingMessage; response: ServerResponse };
            const header = request.headers['x-request-id'];
            const id = typeof header === 'string' && validId.test(header) ? header : randomUUID();
            starts.set(request, { id, trace: randomBytes(16).toString('hex'), span: randomBytes(8).toString('hex'), start: performance.now(), unixMs: Date.now() });
            if (!response.headersSent) response.setHeader('X-Request-ID', id);
        };
        const onFinish = (value: unknown) => {
            const { request, response } = value as { request: IncomingMessage; response: ServerResponse };
            const ctx = starts.get(request);
            if (!ctx) return;
            if (logs.length >= 128) { dropped += 2; return; }
            const path = (request.url ?? '').split('?', 1)[0];
            const route = routes.find(r => r.re.test(path))?.template ?? 'unmatched';
            const method = ['GET','HEAD','POST','PATCH','PUT','DELETE','OPTIONS'].includes(request.method ?? '') ? request.method! : 'OTHER';
            const duration = performance.now() - ctx.start;
            const start = BigInt(ctx.unixMs) * BigInt(1000000);
            const end = String(start + BigInt(Math.round(duration * 1e6)));
            const attributes = [attr('request.id', ctx.id), attr('http.route', route), attr('http.request.method', method),
                { key: 'http.response.status_code', value: { intValue: String(response.statusCode) } },
                { key: 'duration.ms', value: { doubleValue: duration } }];
            logs.push({ timeUnixNano: end, traceId: ctx.trace, spanId: ctx.span, body: { stringValue: 'next.request' }, attributes });
            // Collector tail sampling decides which complete traces to retain.
            spans.push({ traceId: ctx.trace, spanId: ctx.span, name: method + ' ' + route, kind: 2,
                startTimeUnixNano: String(start), endTimeUnixNano: end, attributes });
        };
        channel('http.server.request.start').subscribe(onStart);
        channel('http.server.response.finish').subscribe(onFinish);
        function send(signal: string, payload: object): Promise<boolean> {
            return new Promise(resolve => {
                const req = post(new URL('/v1/' + signal, endpoint), { method: 'POST', agent, headers: { 'Content-Type': 'application/json' } }, res => {
                    let reply = '';
                    res.setEncoding('utf8');
                    res.on('data', chunk => { if (reply.length < 8192) reply += chunk; });
                    res.on('error', () => req.destroy(new Error('incomplete')));
                    res.on('end', () => {
                        try {
                            const partial = JSON.parse(reply || '{}').partialSuccess;
                            resolve(res.statusCode === 200 && !Number(partial?.rejectedSpans ?? partial?.rejectedLogRecords ?? 0));
                        } catch { resolve(false); }
                    });
                });
                const deadline = setTimeout(() => req.destroy(new Error('deadline')), 3000);
                req.once('error', () => resolve(false));
                req.once('close', () => clearTimeout(deadline));
                req.end(JSON.stringify(payload));
            });
        }
        const timer = setInterval(async () => {
            if (busy || (!logs.length && !dropped)) return;
            busy = true;
            const batch = logs.splice(0), traces = spans.splice(0);
            const missed = dropped;
            dropped = 0;
            if (missed) batch.push({ body: { stringValue: 'next.telemetry_dropped' }, attributes: [attr('count', String(missed))] });
            try {
                const scope = { name: service };
                const [logOk, traceOk] = await Promise.all([
                    send('logs', { resourceLogs: [{ resource, scopeLogs: [{ scope, logRecords: batch }] }] }),
                    traces.length ? send('traces', { resourceSpans: [{ resource, scopeSpans: [{ scope, spans: traces }] }] }) : true,
                ]);
                if (!logOk) dropped += (missed ? batch.length - 1 + missed : batch.length);
                if (!traceOk) dropped += traces.length;
            } catch { dropped += batch.length + traces.length; } finally { busy = false; }
        }, 1000);
        timer.unref();
        active = true;
        return () => {
            channel('http.server.request.start').unsubscribe(onStart);
            channel('http.server.response.finish').unsubscribe(onFinish);
            clearInterval(timer);
            agent.destroy();
            active = false;
        };
    } catch { console.warn('[monitoring] Check the Next manifest and collector certificate configuration'); }
}
