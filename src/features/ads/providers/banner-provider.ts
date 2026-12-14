import type { AdSize } from '../config/ad-sizes';

/**
 * A creative ready to show: its tracked link, its image as issued, and which creative it is for the
 * analytics events.
 */
export interface AdCreative {
    href: string;
    image: { src: string; width: number; height: number; alt: string };
    creativeId: string;
}

/**
 * Where one kind of campaign's creatives come from. Every campaign source has one (index.ts), and a
 * new source is a new implementation: the slot, rotation and fallback code asks only this.
 *
 * `getBanner` answers a creative of exactly `size` for `slot` on a page in `locale`, or null when
 * the campaign has none of that size. It may reject (a failed fetch); the caller moves on to the
 * next campaign either way. `avoid` holds the links already on the page, so a second slot of the
 * same size shows another creative while there is one.
 */
export interface BannerProvider {
    getBanner(slot: string, size: AdSize, locale: string, avoid?: ReadonlySet<string>): Promise<AdCreative | null>;
}

const https = (url: string) => {
    try {
        return new URL(url).protocol === 'https:';
    } catch {
        return false;
    }
};

/**
 * Whether a creative may be shown: an https link, and an image that is https or one of ours. A
 * creative is shown exactly as issued, with its own link, so nothing else is let through.
 */
export function showable(c: AdCreative, ownImages = '/images/partners/'): boolean {
    return https(c.href) && (https(c.image.src) || c.image.src.startsWith(ownImages));
}

/** The first creative not already on the page, else the first: a page with one creative shows it twice rather than not at all. */
export function firstNotShown(creatives: readonly AdCreative[], avoid?: ReadonlySet<string>): AdCreative | null {
    return creatives.find(c => !avoid?.has(c.href)) ?? creatives[0] ?? null;
}
