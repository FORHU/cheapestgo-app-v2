/**
 * Partner banners kept in the app: a creative an affiliate programme issued, and the tracked link
 * it came with (a Travelpayouts programme's, or a programme's own such as Trip.com's).
 *
 * Traveloka's banners are not here. They depend on the visitor's country, so api-v2 serves them
 * (api/banner.api.ts), and a slot shows the visitor's Traveloka banner first. One from this list
 * shows when api-v2 has none for them.
 *
 * Empty until a programme issues one. To add a banner:
 *   1. Put the image in `public/images/partners/` exactly as issued. Do not resize, crop or
 *      re-encode it: programmes forbid altering their creatives.
 *   2. Add an entry with the link from the programme's dashboard, unchanged, and the image's
 *      own width and height (they reserve its space, so the page does not jump when it loads).
 *
 * A slot shows the first entry that names it. The slots are the only pages a banner can go on:
 * none is offered on checkout, payment, booking, account or /admin pages, and adding one there
 * means adding it to `BANNER_SLOTS` on purpose. Script-based widgets are not banners and are not
 * taken here.
 */
export const BANNER_SLOTS = ['landing', 'hotel_search', 'flight_search'] as const;
export type BannerSlot = (typeof BANNER_SLOTS)[number];

export interface PartnerBannerEntry {
    /** Ours, for finding the entry: e.g. `tripcom-flights-728x90`. */
    id: string;
    brand: string;
    /** The tracked link, as the programme issued it. */
    href: string;
    image: { src: string; width: number; height: number; alt: string };
    slots: BannerSlot[];
}

export const PARTNER_BANNERS: PartnerBannerEntry[] = [];

/** Where the creatives this list names are kept. */
export const PARTNER_IMAGES = '/images/partners/';

/** The banner a slot shows from the list, or null. Skips an entry with a non-https link or an image from elsewhere. */
export function bannerFor(
    slot: BannerSlot,
    banners: readonly PartnerBannerEntry[] = PARTNER_BANNERS,
): PartnerBannerEntry | null {
    return banners.find(b =>
        b.slots.includes(slot)
        && /^https:\/\//i.test(b.href)
        && b.image.src.startsWith(PARTNER_IMAGES),
    ) ?? null;
}
