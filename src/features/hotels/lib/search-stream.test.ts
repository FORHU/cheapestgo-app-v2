/**
 * Reading the hotel search stream.
 *
 * The phases are the point: api-v2 sends the stays it already holds in about half a second,
 * then the supplier's prices and removals around eleven, where the blocking endpoint answered
 * nothing at all until 7–15s had passed. A page can only show that if the frames survive the
 * trip — and the two ways they do not are a frame split across chunk boundaries and a `done`
 * that is not the end.
 */

import { describe, it, expect, vi, afterEach } from 'vitest';
import { searchFrames, framedHotels, type SearchFrame } from './search-stream';

vi.mock('@/shared/lib/env', () => ({ env: { NEXT_PUBLIC_API_URL: 'https://api.test' } }));

/** A response whose body arrives in exactly these pieces, byte boundaries included. */
function serving(chunks: string[], { ok = true, status = 200 } = {}) {
    const encoder = new TextEncoder();
    const body = new ReadableStream<Uint8Array>({
        start(controller) {
            for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
            controller.close();
        },
    });
    return vi.fn().mockResolvedValue({ ok, status, body: ok ? body : null });
}

const frame = (f: unknown) => `data: ${JSON.stringify(f)}\n\n`;

async function collect(body: unknown = {}): Promise<SearchFrame[]> {
    const out: SearchFrame[] = [];
    for await (const f of searchFrames(body)) out.push(f);
    return out;
}

afterEach(() => { vi.unstubAllGlobals(); });

describe('searchFrames', () => {
    it('reads the phases in the order they were sent', async () => {
        vi.stubGlobal('fetch', serving([
            frame({ type: 'hotels', data: [{ id: 'a' }], source: 'catalog' }),
            frame({ type: 'prices', data: [{ hotelId: 'a', price: 4200 }] }),
            frame({ type: 'remove', ids: ['b'] }),
            frame({ type: 'done' }),
        ]));

        expect((await collect()).map((f) => f.type)).toEqual(['hotels', 'prices', 'remove', 'done']);
    });

    it('reassembles a frame split across chunks', async () => {
        // The failure this prevents is not a dropped character but a dropped batch: half of
        // `{"type":"hotels","data":[...954 stays...]}` parses to nothing.
        const whole = frame({ type: 'hotels', data: [{ id: 'a' }, { id: 'b' }] });
        const cut = Math.floor(whole.length / 2);
        vi.stubGlobal('fetch', serving([whole.slice(0, cut), whole.slice(cut), frame({ type: 'done' })]));

        const frames = await collect();
        expect(frames.map((f) => f.type)).toEqual(['hotels', 'done']);
        expect(framedHotels<{ id: string }>(frames[0]).map((h) => h.id)).toEqual(['a', 'b']);
    });

    it('keeps going past a done that is still collecting', async () => {
        // `done` is emitted BEFORE the collecting pass, because it is what stops the spinner.
        // Treating it as the end discards every stay the first supplier pass missed.
        vi.stubGlobal('fetch', serving([
            frame({ type: 'hotels', data: [{ id: 'a' }] }),
            frame({ type: 'done', collecting: true }),
            frame({ type: 'hotels', data: [{ id: 'z' }] }),
        ]));

        const frames = await collect();
        expect(frames.map((f) => f.type)).toEqual(['hotels', 'done', 'hotels']);
        expect(frames[1].collecting).toBe(true);
        expect(framedHotels<{ id: string }>(frames[2]).map((h) => h.id)).toEqual(['z']);
    });

    it('skips a line that is not a frame rather than ending the search', async () => {
        vi.stubGlobal('fetch', serving([
            ': keep-alive\n\n',
            frame({ type: 'hotels', data: [{ id: 'a' }] }),
            frame({ type: 'done' }),
        ]));

        expect((await collect()).map((f) => f.type)).toEqual(['hotels', 'done']);
    });

    it('throws when the stream is refused, so the page can say so', async () => {
        vi.stubGlobal('fetch', serving([], { ok: false, status: 503 }));

        await expect(collect()).rejects.toThrow('HTTP 503');
    });

    it('asks the stream endpoint, by POST, with the query as its body', async () => {
        const fetcher = serving([frame({ type: 'done' })]);
        vi.stubGlobal('fetch', fetcher);

        await collect({ destination: 'Seoul', adults: 2 });

        const [url, init] = fetcher.mock.calls[0];
        expect(url).toBe('https://api.test/hotels/search/stream');
        expect(init.method).toBe('POST');
        expect(JSON.parse(init.body)).toEqual({ destination: 'Seoul', adults: 2 });
    });
});

describe('framedHotels', () => {
    it('reads either field the stays can arrive under', () => {
        expect(framedHotels<{ id: string }>({ type: 'hotels', data: [{ id: 'a' }] })).toEqual([{ id: 'a' }]);
        expect(framedHotels({ type: 'hotels', hotels: [{ id: 'b' }] } as SearchFrame)).toEqual([{ id: 'b' }]);
    });

    it('answers a frame carrying no stays with none, not a crash', () => {
        expect(framedHotels({ type: 'done' })).toEqual([]);
        expect(framedHotels({ type: 'remove', ids: ['a'] })).toEqual([]);
    });
});
