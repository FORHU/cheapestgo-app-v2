/**
 * Asks the supplier's CDN for the size a surface actually shows.
 *
 * None of these pictures is ours. The content sync downloads ETG's static dump — rooms,
 * descriptions, amenities and photo **addresses** — and stores the addresses; the files stay
 * on `cdn.worldota.net`. The dump gives each URL with a `{size}` placeholder and the sync
 * bakes in `1024x768` for every surface, which is right for a full-bleed hero and absurd for a
 * 64px thumbnail strip: the same 150KB file either way.
 *
 * Most images on this site go through `next/image`, which resizes them before the browser
 * sees them — those need nothing from this. It is for the places that render a plain `<img>`,
 * where whatever the URL names is what the browser downloads.
 *
 * The variants the CDN actually serves, measured rather than taken from documentation:
 *
 * | asked for  | delivered | bytes  |
 * |------------|-----------|--------|
 * | `120x120`  | 120×120   | 6.4 KB |
 * | `240x240`  | 240×240   | 19 KB  |
 * | `x220`     | 330×220   | 25 KB  |
 * | `640x400`  | 640×400   | 69 KB  |
 * | `x500`     | 750×500   | 97 KB  |
 * | `1024x768` | 1000×667  | 150 KB |
 *
 * Anything else — `320x240`, `400x400`, `800x600` — answers 400, so the set is fixed and
 * `HotelImageSize` holds all of it. `1920x1080` returns the same bytes as `1024x768`: the
 * source is 1000×667 and nothing larger exists.
 */

/** A size the CDN will actually serve. See the table above. */
export const HOTEL_IMAGE_SIZE = {
    /** 120×120. A map pin, or a thumbnail under about 40px. */
    pin:   '120x120',
    /** 240×240. A small square thumbnail. */
    thumb: '240x240',
    /** 640×400. A card within a list rather than the whole screen. */
    card:  '640x400',
    /** 1000×667, the largest the source holds. Anything full-bleed. */
    full:  '1024x768',
} as const;

export type HotelImageSize = (typeof HOTEL_IMAGE_SIZE)[keyof typeof HOTEL_IMAGE_SIZE];

/**
 * The same photograph at `size`, when it is one of the supplier's and we can tell.
 *
 * Returns the URL untouched when it is not a worldota address or carries no size segment.
 * Hotels reach this site from more than one supplier, and a URL whose shape we do not know is
 * one we must not take apart: a wrong guess turns a working photograph into a 404, which is
 * worse than a large one.
 */
export function hotelImage(url: string, size: HotelImageSize): string {
    if (!url || !url.includes('cdn.worldota.net')) return url;
    // `/t/<something>/` — the segment ETG's own `{size}` placeholder fills.
    return url.replace(/\/t\/[^/]+\//, `/t/${size}/`);
}
