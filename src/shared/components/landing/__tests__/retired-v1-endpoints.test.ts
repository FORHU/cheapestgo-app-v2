import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

/**
 * Nothing may point a browser at a v1 API path.
 *
 * `DealsSection` and `RecentlyViewed` built their fallback image URLs as
 * `/api/hotel-photo?q=...` and `/api/destination-photo?iata=...`. Those are v1 routes. They are
 * browser-relative, so they resolved against the apex — which has served v2 since 2026-11-19 —
 * and returned 404 for three weeks. Verified against production on 2026-12-09: both 404,
 * `/api/v2/photos/destination` answers either parameter with an image.
 *
 * It went unseen because both paths are *fallbacks*, used only when a deal has no real image,
 * and a broken `<img>` on a landing card looks like a card without a picture.
 *
 * The class of bug matters more than these two cases: a path handed to `http` from `shared/lib`
 * is rewritten onto `NEXT_PUBLIC_API_URL` and is fine, but a path used directly as an image
 * `src` is not rewritten by anything. Only `/api/og` and `/api/v2/...` exist on this origin.
 */

/** Every v1-only route the frontend has ever reached for. Add to this, never remove. */
const RETIRED = [
    '/api/hotel-photo',
    '/api/destination-photo',
    '/api/place-photo',
    '/api/poi-photo',
    '/api/stays',
    '/api/mobile/',
    '/api/cron/',
];

function sources(dir: string, found: string[] = []): string[] {
    for (const entry of readdirSync(dir)) {
        const path = join(dir, entry);
        if (statSync(path).isDirectory()) { sources(path, found); continue; }
        if (/\.tsx?$/.test(entry)) found.push(path);
    }
    return found;
}

describe('no frontend code reaches a retired v1 endpoint', () => {
    const root = resolve(__dirname, '../../../..');          // src/
    const files = sources(root);

    it('scans the source tree at all — a false pass here would hide everything below', () => {
        expect(files.length).toBeGreaterThan(50);
    });

    for (const path of RETIRED) {
        it(`has no reference to ${path}`, () => {
            const offenders = files
                .filter(f => !f.includes('retired-v1-endpoints'))
                .filter(f => readFileSync(f, 'utf8').includes(path))
                .map(f => f.slice(root.length + 1));
            expect(offenders).toEqual([]);
        });
    }

    /**
     * Built from `env.NEXT_PUBLIC_API_URL`, not written out as `/api/v2/...`.
     *
     * A relative path would be a second bug wearing the first one's clothes: it resolves against
     * whichever host serves the page, and `shared/lib/env.ts` says plainly that the brand hosts
     * keep the absolute URL because "nothing in front of those necessarily proxies /api/v2".
     * It would work on cheapestgo.com, where nginx happens to co-host the API, and 404 on
     * airanggo.com. The variable is configured per environment precisely so this is not guessed:
     * `https://cheapestgo.com/api/v2` in production, `https://dev.cheapestgo.com/api/v2` in
     * staging. That function also rewrites the base to a bare path on the staff host, which a
     * hardcoded URL would defeat.
     */
    it('builds the landing card photo URLs from the configured API base', () => {
        const landing = resolve(root, 'shared/components/landing');
        // Not itself: this file names the retired paths in order to forbid them.
        const text = sources(landing)
            .filter(f => !f.includes('retired-v1-endpoints'))
            .map(f => readFileSync(f, 'utf8'))
            .join('\n');
        expect(text).toContain('${env.NEXT_PUBLIC_API_URL}/photos/destination?q=');
        expect(text).toContain('${env.NEXT_PUBLIC_API_URL}/photos/destination?iata=');
        // The host must never be written into the path by hand.
        expect(text).not.toMatch(/['"`]\/api\/v2\/photos/);
    });
});
