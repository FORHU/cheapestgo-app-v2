/**
 * The hotel search, as the frames it arrives in.
 *
 * `/hotels/search` answers only once the supplier has. Measured against production on
 * 2026-12-04, a Seoul search took 7–15s, and almost none of that is ours: the same search
 * served from api-v2's cache came back in 0.2s. `/hotels/search/stream` sends the same answer
 * in phases instead, and on that search they landed like this:
 *
 * | at      | frame  | what                                      |
 * |---------|--------|-------------------------------------------|
 * | 0.50 s  | hotels | 954 stays api-v2 already holds, unpriced  |
 * | 11.47 s | prices | 39 of them priced by the supplier         |
 * | 11.47 s | remove | 946 the supplier had nothing for          |
 * | 12.05 s | done   |                                           |
 *
 * So a page can show stays in half a second rather than fifteen.
 *
 * This is the part every caller needs and none should write twice: open the stream, reassemble
 * the frames across chunk boundaries, and hand them over parsed. What to *do* with each frame
 * is the page's own business — the search page draws a map and filters, a destination page does
 * not — so that stays with the page.
 */

import { env } from '@/shared/lib/env';

/** A frame, as api-v2's `searchStream` emits it. */
export interface SearchFrame {
    type: 'hotels' | 'instant' | 'prices' | 'remove' | 'content' | 'maintenance' | 'done' | 'error';
    data?: unknown;
    ids?: unknown[];
    totalCount?: number;
    source?: string;
    /**
     * On `done`: the stream stays open and the rest is still coming.
     *
     * `done` is emitted *before* the collecting pass, because it is what stops the spinner — a
     * traveller has a usable answer the moment the first supplier pass lands. Stopping on it
     * discards every stay that pass missed, which on a truncated city is most of them.
     */
    collecting?: boolean;
    /** The availability count is final. Only card content can follow. */
    contentPending?: boolean;
    tgxFailed?: boolean;
    tgxUnanswered?: boolean;
    message?: string;
}

/**
 * Every frame of one search, in order, until the stream closes.
 *
 * Throws if the stream is refused outright; a frame that will not parse is skipped, because a
 * chunk can split one in half and the half is meaningless on its own.
 */
export async function* searchFrames(
    body: unknown,
    { signal }: { signal?: AbortSignal } = {},
): AsyncGenerator<SearchFrame> {
    const res = await fetch(`${env.NEXT_PUBLIC_API_URL}/hotels/search/stream`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal,
        credentials: 'include',
    });

    if (!res.ok || !res.body) {
        throw new Error(`Hotel search stream refused (HTTP ${res.status})`);
    }

    const reader  = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    try {
        for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });

            // The last piece is held back: a chunk boundary falls mid-frame often enough that
            // parsing it would drop a whole batch of stays rather than one character.
            const lines = buffer.split('\n');
            buffer = lines.pop() ?? '';

            for (const line of lines) {
                const trimmed = line.trim();
                if (!trimmed) continue;
                const json = trimmed.startsWith('data: ') ? trimmed.slice(6) : trimmed;
                let frame: SearchFrame | null = null;
                try {
                    frame = JSON.parse(json) as SearchFrame;
                } catch {
                    frame = null;   // not a frame yet, or not one at all
                }
                if (frame) yield frame;
            }
        }
    } finally {
        // Parsed out early, abandoned, or thrown past: the connection is let go either way.
        await reader.cancel().catch(() => {});
    }
}

/** The stays in a `hotels` or `instant` frame, whichever field carried them. */
export function framedHotels<T>(frame: SearchFrame): T[] {
    if (Array.isArray(frame.data)) return frame.data as T[];
    const hotels = (frame as { hotels?: unknown }).hotels;
    return Array.isArray(hotels) ? (hotels as T[]) : [];
}
