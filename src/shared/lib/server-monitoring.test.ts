// @vitest-environment node
import { execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createServer as collector } from 'node:https';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { expect, it, vi } from 'vitest';
import { startServerMonitoring } from './server-monitoring';

it('exports the Next route template and correlated span through a mutual TLS collector', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'cg-next-monitoring-'));
    const cert = join(dir, 'cert.pem'), key = join(dir, 'key.pem'), ca = join(dir, 'ca.pem');
    const manifest = join(dir, 'server', 'app-paths-manifest.json');
    const bundled = join(process.env.ProgramFiles ?? '', 'Git', 'usr', 'bin', 'openssl.exe');
    const openssl = process.env.OPENSSL_BIN ?? (process.platform === 'win32' && existsSync(bundled) ? bundled : 'openssl');
    execFileSync(openssl, ['req', '-new', '-newkey', 'rsa:2048', '-nodes', '-x509', '-days', '1', '-subj', '/CN=localhost',
        '-addext', 'subjectAltName=IP:127.0.0.1', '-keyout', key, '-out', cert], { stdio: 'ignore' });
    writeFileSync(ca, readFileSync(cert));
    mkdirSync(join(dir, 'server'));
    writeFileSync(manifest, JSON.stringify({ '/hotels/[id]/page': 'app/hotels/[id]/page.js' }));
    type Signal = { traceId: string; spanId: string; name?: string };
    type Logs = { resourceLogs: { scopeLogs: { logRecords: Signal[] }[] }[] };
    type Traces = { resourceSpans: { scopeSpans: { spans: Signal[] }[] }[] };
    const batches: Record<string, unknown> = {};
    const receiver = collector({ key: readFileSync(key), cert: readFileSync(cert), ca: readFileSync(ca), requestCert: true }, (req, res) => {
        let text = ''; req.setEncoding('utf8'); req.on('data', data => { text += data; });
        req.on('end', () => { batches[req.url!] = JSON.parse(text); res.end('{}'); });
    }).listen(0, '127.0.0.1');
    await once(receiver, 'listening');
    const web = createServer((_req, res) => { res.statusCode = 201; res.end('unchanged'); }).listen(0, '127.0.0.1');
    await once(web, 'listening');
    const origin = (s: typeof web | typeof receiver) => '127.0.0.1:' + (s.address() as AddressInfo).port;
    vi.stubEnv('TELEMETRY_CERT_DIR', dir); vi.stubEnv('TELEMETRY_ENDPOINT', 'https://' + origin(receiver));
    vi.stubEnv('NEXT_DIST_DIR', relative(process.cwd(), dir));
    const stop = startServerMonitoring();
    try {
        expect(stop).toBeTypeOf('function');
        const reply = await fetch('http://' + origin(web) + '/hotels/PRIVATE?token=PRIVATE');
        expect(await reply.text()).toBe('unchanged');
        const id = reply.headers.get('x-request-id');
        expect(id).toBeTruthy();
        await vi.waitFor(() => expect(Object.keys(batches).sort()).toEqual(['/v1/logs','/v1/traces']), { timeout: 6000 });
        const record = (batches['/v1/logs'] as Logs).resourceLogs[0].scopeLogs[0].logRecords[0];
        const span = (batches['/v1/traces'] as Traces).resourceSpans[0].scopeSpans[0].spans[0];
        expect(span).toMatchObject({ name: 'GET /hotels/[id]', traceId: record.traceId, spanId: record.spanId });
        expect(JSON.stringify(span)).toContain(id!);
        expect(JSON.stringify(batches)).not.toContain('PRIVATE');
    } finally {
        stop?.(); vi.unstubAllEnvs(); web.closeAllConnections(); receiver.closeAllConnections();
        await Promise.all([new Promise<void>(r => web.close(() => r())), new Promise<void>(r => receiver.close(() => r()))]);
        for (const file of [cert, key, ca, manifest]) unlinkSync(file);
        rmdirSync(join(dir, 'server')); rmdirSync(dir);
    }
}, 15000);
