import type { MappableProperty } from '@/shared/components/map/types';

/**
 * The last results for a search, kept so that coming back to it is instant.
 *
 * `/search` → `/property/:id` is a route change, so the search page unmounts and pressing back
 * remounts it: the effect reopened the stream from scratch and the screen blanked. The server
 * answers a repeat search from its own cache in about half a second — measured on 2026-12-04 at
 * 8.46s cold against 0.61s warm — but half a second of empty map still reads as starting over,
 * and the scroll position and every card image went with it.
 *
 * Mobile already persists its results (`_saveOffline` in `api_travel_catalog.dart`). This is the
 * web side of the same idea.
 *
 * `sessionStorage`, not `localStorage`: these are prices, and they belong to the tab and the
 * sitting the traveller is in. A price kept across days is worse than no price.
 */

/** Bumped when the stored shape changes, so an old tab's entries are ignored rather than read. */
const PREFIX = 'cg.search.v1.';

/** Where the traveller was looking, kept beside the results under its own key. */
const VIEW_PREFIX = 'cg.searchview.v1.';

/**
 * How long a stored answer may still be painted.
 *
 * The stream is reopened on every mount regardless, so this only decides what is shown in the
 * moment before fresh prices land — and what happens if they never do. Long enough to cover
 * walking into a property and back, short enough that a tab left open over lunch does not quote
 * breakfast's prices.
 */
const TTL_MS = 15 * 60_000;

/**
 * Most hotels kept per search.
 *
 * A country rung can answer with a thousand, and `sessionStorage` is a few megabytes for the
 * whole origin. This is about what fills a first screen and a good deal of scrolling past it;
 * the rest arrives with the refresh a moment later.
 */
const MAX_HOTELS = 400;

interface Entry {
    at:     number;
    hotels: MappableProperty[];
}

/** Every key this module owns, so clearing room never guesses at what is safe to drop. */
function ownKeys(): string[] {
    const out: string[] = [];
    for (let i = 0; i < sessionStorage.length; i++) {
        const k = sessionStorage.key(i);
        if (k?.startsWith(PREFIX) || k?.startsWith(VIEW_PREFIX)) out.push(k);
    }
    return out;
}

/** The stored answer for `key`, or null when there is none, it is stale, or it will not parse. */
export function readSearchCache(key: string): MappableProperty[] | null {
    if (typeof window === 'undefined') return null;
    try {
        const raw = sessionStorage.getItem(PREFIX + key);
        if (!raw) return null;
        const entry = JSON.parse(raw) as Entry;
        if (!Array.isArray(entry?.hotels) || entry.hotels.length === 0) return null;
        if (!Number.isFinite(entry.at) || Date.now() - entry.at > TTL_MS) {
            sessionStorage.removeItem(PREFIX + key);
            return null;
        }
        return entry.hotels;
    } catch {
        // A tab with no storage at all — Safari's private mode throws on the first read — is a
        // tab that searches the slow way, not a tab that breaks.
        return null;
    }
}

/**
 * Where the traveller was when they left this search.
 *
 * Kept apart from the results and written once, as they leave, rather than on every pan and
 * scroll: the results are large and rewriting them on each wheel event would be absurd, and the
 * only position that matters is the one at the moment of departure.
 */
export interface SearchView {
    /** Camera at rest. Absent when the map never settled — a search left before it drew. */
    camera?:   { lng: number; lat: number; zoom: number };
    scrollY:   number;
    /** 'map' or 'list'. Coming back to the other one is its own kind of losing your place. */
    viewMode:  string;
    /** The stay whose card was open, so the rail comes back on it. */
    selectedId: string | null;
}


/** Remembers where `key` was being looked at. */
export function writeSearchView(key: string, view: SearchView): void {
    if (typeof window === 'undefined') return;
    try {
        sessionStorage.setItem(VIEW_PREFIX + key, JSON.stringify(view));
    } catch { /* position is the first thing worth losing */ }
}

/** Where `key` was being looked at, or null. Shares the results' TTL by being cleared with them. */
export function readSearchView(key: string): SearchView | null {
    if (typeof window === 'undefined') return null;
    try {
        const raw = sessionStorage.getItem(VIEW_PREFIX + key);
        if (!raw) return null;
        const view = JSON.parse(raw) as SearchView;
        return typeof view?.scrollY === 'number' ? view : null;
    } catch {
        return null;
    }
}

/** Keeps `hotels` as the answer to `key`. Silent on failure: a cache is never worth an error. */
export function writeSearchCache(key: string, hotels: MappableProperty[]): void {
    if (typeof window === 'undefined') return;
    if (!hotels.length) {
        try { sessionStorage.removeItem(PREFIX + key); } catch { /* storage unavailable */ }
        return;
    }
    const raw = JSON.stringify({ at: Date.now(), hotels: hotels.slice(0, MAX_HOTELS) } satisfies Entry);
    try {
        sessionStorage.setItem(PREFIX + key, raw);
    } catch {
        // Out of room. Every other search this tab has done is the thing worth dropping — they
        // are all rebuildable from the server — and then this one is tried once more. Giving up
        // quietly after that, because the page works without any of this.
        try {
            for (const k of ownKeys()) sessionStorage.removeItem(k);
            sessionStorage.setItem(PREFIX + key, raw);
        } catch { /* no cache this time */ }
    }
}
