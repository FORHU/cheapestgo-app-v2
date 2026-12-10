import { expect, it, vi } from 'vitest';
import { installMonitoring } from './client-monitoring';
vi.mock('./env', () => ({ env: { NEXT_PUBLIC_API_URL: 'https://shop.test/api/v2' } }));

it('correlates failed requests, omits private data, and survives a blocked collector', async () => {
    const id = '750a0c58-3d24-4883-973c-b2dbfbbcf255';
    const calls: { url: string; init?: RequestInit }[] = [];
    const browser = Object.assign(new EventTarget(), { location: { href: 'https://shop.test/' },
        crypto: { randomUUID: () => id }, fetch: async (url: string, init?: RequestInit) => {
            calls.push({ url, init });
            if (url.endsWith('/client-events')) throw new Error('blocked');
            return new Response('PRIVATE', { status: 503 });
        } });
    const stop = installMonitoring(browser as unknown as Window, () => 0);
    try {
        const res = await browser.fetch('https://shop.test/api/v2/hotels/PRIVATE');
        expect(await res.text()).toBe('PRIVATE');
        expect(new Headers(calls[0].init?.headers).get('x-request-id')).toBe(id);
        expect(JSON.parse(String(calls[1].init?.body))).toMatchObject({ kind: 'http', requestId: id });
        expect(JSON.stringify(calls[1])).not.toContain('PRIVATE');
        await browser.fetch('https://outside.test/a');
        expect(calls[2].init).toBeUndefined();
    } finally { stop(); }
});
