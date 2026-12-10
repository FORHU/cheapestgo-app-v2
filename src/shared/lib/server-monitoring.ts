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
            key: readFileSync(join(dir, 'key.pem')), keepAlive: true, maxSockets: 1 });
        const manifest = JSON.parse(readFileSync(join(process.cwd(), process.env.NEXT_DIST_DIR ?? '.next', 'server/app-paths-manifest.json'), 'utf8'));
        const routes = Object.keys(manifest).map(normalizeAppPath).sort((a,b) => Number(a.includes('[')) - Number(b.includes('[')))
            .map(template => ({ template, re: getRouteRegex(template).re }));
        const resource = { attributes: [attr('service.name', service), attr('deployment.environment.name', process.env.DEPLOY_ENV ?? process.env.NODE_ENV ?? 'unknown')] };
        const starts = new WeakMap<IncomingMessage, { id: string; trace: string; start: number }>();
        const logs: object[] = [];
        let busy = false, dropped = 0;
        channel('http.server.request.start').subscribe(value => {
            const { request, response } = value as { request: IncomingMessage; response: ServerResponse };
            const header = request.headers['x-request-id'];
            const id = typeof header === 'string' && validId.test(header) ? header : randomUUID();
            starts.set(request, { id, trace: randomBytes(16).toString('hex'), start: performance.now() });
            if (!response.headersSent) response.setHeader('X-Request-ID', id);
        });
        channel('http.server.response.finish').subscribe(value => {
            const { request, response } = value as { request: IncomingMessage; response: ServerResponse };
            const ctx = starts.get(request);
            if (!ctx) return;
            if (logs.length >= 128) { dropped++; return; }
            const path = (request.url ?? '').split('?', 1)[0];
            const route = routes.find(r => r.re.test(path))?.template ?? 'unmatched';
            const method = ['GET','HEAD','POST','PATCH','PUT','DELETE','OPTIONS'].includes(request.method ?? '') ? request.method! : 'OTHER';
            logs.push({ timeUnixNano: String(BigInt(Date.now()) * BigInt(1000000)), traceId: ctx.trace,
                body: { stringValue: 'next.request' }, attributes: [attr('request.id', ctx.id), attr('http.route', route),
                    attr('http.request.method', method), attr('http.response.status_code', String(response.statusCode)),
                    { key: 'duration.ms', value: { doubleValue: performance.now() - ctx.start } }] });
        });
        setInterval(() => {
            if (busy || !logs.length) return;
            busy = true;
            const batch = logs.splice(0);
            const missed = dropped;
            dropped = 0;
            if (missed) batch.push({ body: { stringValue: 'next.telemetry_dropped' }, attributes: [attr('count', String(missed))] });
            const req = post(endpoint, { method: 'POST', agent, headers: { 'Content-Type': 'application/json' } }, res => {
                res.resume();
                res.on('error', () => req.destroy());
                res.on('end', () => { if (res.statusCode !== 200) dropped += batch.length + missed; });
            });
            const deadline = setTimeout(() => req.destroy(new Error('deadline')), 3000);
            req.once('error', () => { dropped += batch.length + missed; });
            req.once('close', () => { clearTimeout(deadline); busy = false; });
            req.end(JSON.stringify({ resourceLogs: [{ resource, scopeLogs: [{ scope: { name: service }, logRecords: batch }] }] }));
        }, 1000).unref();
        active = true;
    } catch { console.warn('[monitoring] Check the Next manifest and collector certificate configuration'); }
}
