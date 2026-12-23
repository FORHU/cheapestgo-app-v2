import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

import { readSearchCache, writeSearchCache, readSearchView, writeSearchView } from '../search-cache';
import type { MappableProperty } from '@/shared/components/map/types';

/**
 * Coming back from a property used to blank the search.
 *
 * `/search` → `/property/:id` is a route change, so the page unmounts and back remounts it. The
 * server answers a repeat search from its own cache in about half a second, but half a second of
 * empty map still reads as starting over. This is what paints the previous answer in the
 * meantime, so it has to be exactly as careful as a cache of prices should be.
 */

const hotel = (id: string): MappableProperty => ({
    id,
    name:        `Hotel ${id}`,
    price:       100,
    currency:    'USD',
    coordinates: { lat: 1, lng: 2 },
} as unknown as MappableProperty);

const KEY = 'Phuket|2026-12-29|2026-12-30|1|0|1||';

beforeEach(() => {
    sessionStorage.clear();
    vi.useRealTimers();
});

afterEach(() => {
    vi.useRealTimers();
});

describe('the search cache', () => {
    it('gives back what was put in', () => {
        writeSearchCache(KEY, [hotel('a'), hotel('b')]);

        expect(readSearchCache(KEY)?.map(h => h.id)).toEqual(['a', 'b']);
    });

    it('knows nothing about a search it has not seen', () => {
        writeSearchCache(KEY, [hotel('a')]);

        expect(readSearchCache('Seoul|2026-12-29|2026-12-30|1|0|1||')).toBeNull();
    });

    /** An empty answer is not worth painting, and storing it would hide a real one. */
    it('stores nothing for an empty result', () => {
        writeSearchCache(KEY, [hotel('previously-available')]);
        writeSearchCache(KEY, []);

        expect(readSearchCache(KEY)).toBeNull();
    });

    /**
     * These are prices. A tab left open over lunch must not quote breakfast's — and because the
     * stream is reopened on every mount anyway, forgetting costs only the first paint.
     */
    it('forgets an answer older than fifteen minutes', () => {
        vi.useFakeTimers();
        writeSearchCache(KEY, [hotel('a')]);

        vi.advanceTimersByTime(14 * 60_000);
        expect(readSearchCache(KEY)).not.toBeNull();

        vi.advanceTimersByTime(2 * 60_000);
        expect(readSearchCache(KEY)).toBeNull();
    });

    /** A country rung can answer with a thousand; sessionStorage is a few megabytes in total. */
    it('keeps at most four hundred hotels', () => {
        writeSearchCache(KEY, Array.from({ length: 1000 }, (_, i) => hotel(String(i))));

        expect(readSearchCache(KEY)).toHaveLength(400);
    });

    it('survives a stored value that will not parse', () => {
        sessionStorage.setItem('cg.search.v1.' + KEY, 'not json');

        expect(() => readSearchCache(KEY)).not.toThrow();
        expect(readSearchCache(KEY)).toBeNull();
    });

    /**
     * Safari in private mode throws on the first write. A page that cannot cache is a page that
     * searches the slow way, never one that breaks.
     */
    it('does not throw when storage refuses to write', () => {
        const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
            throw new DOMException('QuotaExceededError');
        });

        expect(() => writeSearchCache(KEY, [hotel('a')])).not.toThrow();

        setItem.mockRestore();
    });

    /** Out of room, the other searches are the thing to drop: all of them are rebuildable. */
    it('clears its own earlier searches to make room, and keeps nothing else', () => {
        sessionStorage.setItem('somebody.elses.key', 'precious');
        writeSearchCache('older-search', [hotel('old')]);

        // Fails the first write only, so the retry after clearing is the one that lands.
        const real = Storage.prototype.setItem;
        let failed = false;
        const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (
            this: Storage, k: string, v: string,
        ) {
            if (!failed) { failed = true; throw new DOMException('QuotaExceededError'); }
            real.call(this, k, v);
        });

        writeSearchCache(KEY, [hotel('a')]);
        spy.mockRestore();

        expect(readSearchCache(KEY)?.map(h => h.id)).toEqual(['a']);
        expect(readSearchCache('older-search')).toBeNull();
        expect(sessionStorage.getItem('somebody.elses.key')).toBe('precious');
    });
});

/**
 * Painting the previous results is only half of coming back. Without the camera and the scroll
 * the map still jumps to the destination and the list still starts at the top, which is the
 * same "I lost my place" the blank screen caused — just faster.
 */
describe('the remembered view', () => {
    const VIEW = {
        camera:     { lng: 98.38, lat: 7.88, zoom: 14.5 },
        scrollY:    1200,
        viewMode:   'list',
        selectedId: 'h-42',
    };

    it('gives back where the traveller was', () => {
        writeSearchView(KEY, VIEW);

        expect(readSearchView(KEY)).toEqual(VIEW);
    });

    it('knows nothing about a search that was never left', () => {
        expect(readSearchView(KEY)).toBeNull();
    });

    /** A search left before the map settled has no camera, and must still restore the rest. */
    it('accepts a view with no camera', () => {
        writeSearchView(KEY, { scrollY: 0, viewMode: 'map', selectedId: null });

        const back = readSearchView(KEY);
        expect(back?.camera).toBeUndefined();
        expect(back?.viewMode).toBe('map');
    });

    it('survives a stored value that will not parse', () => {
        sessionStorage.setItem('cg.searchview.v1.' + KEY, '{{{');

        expect(() => readSearchView(KEY)).not.toThrow();
        expect(readSearchView(KEY)).toBeNull();
    });

    /** Clearing room for results drops remembered positions too — they are the cheapest thing. */
    it('is cleared along with the results when storage runs out', () => {
        writeSearchView('older-search', VIEW);

        const real = Storage.prototype.setItem;
        let failed = false;
        const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (
            this: Storage, k: string, v: string,
        ) {
            if (!failed) { failed = true; throw new DOMException('QuotaExceededError'); }
            real.call(this, k, v);
        });

        writeSearchCache(KEY, [hotel('a')]);
        spy.mockRestore();

        expect(readSearchView('older-search')).toBeNull();
    });
});
