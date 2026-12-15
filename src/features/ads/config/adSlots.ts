import type { AdSizeMap } from './ad-sizes';

/**
 * Every ad slot on the site, in one place.
 *
 * A slot is one place on one page an ad can go: its id (what `<AdBanner slot>` names, and what the
 * analytics events carry), the page, the size it takes at each breakpoint, what shows when no
 * campaign has a creative for it, and whether it is on at all. Turning a slot off is `enabled:
 * false` here, or naming it in NEXT_PUBLIC_ADS_DISABLED_SLOTS at build time (`*` turns them all
 * off) without editing this file.
 *
 * The rules every placement keeps:
 *   - At most MAX_ADS_PER_PAGE banners on a page. The in-feed slots stop at `maxPerPage`, and
 *     the page itself refuses any banner past the fifth (lib/ad-page.ts).
 *   - Never two banners next to each other: an in-feed banner goes between results, never after
 *     the last one, and no slot is placed beside another.
 *   - Never inside a form or beside a primary action: none is offered on checkout, payment or
 *     the booking form, and a slot near a button keeps a clear gap from it.
 *
 * `alternate`: a size the slot shows instead at a breakpoint when no campaign has a creative of its
 * own size there. Every desktop slot that is not already a medium rectangle names one: every
 * Traveloka campaign issues 300×250 creatives, and few issue the desktop sizes (on 2026-12-15 only
 * the Korean campaign had a 728×90, and none a 970×250 or 300×600). Phones and tablets keep their
 * own size alone.
 *
 * `fallback`, when neither size has a creative: `collapse` takes the slot away; `promo` shows our
 * own deals there instead, at the slot's own size (components/in-house-promo.tsx). A slot that
 * collapses is lazy and below the fold, so taking it away moves nothing the reader is looking at.
 */
export type AdPage =
    | 'landing'
    | 'flight_results'
    | 'hotel_results'
    | 'property'
    | 'booking_confirmation'
    | 'account'
    | 'trips';

export type AdFallback = 'collapse' | 'promo';

export interface AdSlotConfig {
    page: AdPage;
    /** Where on the page, in words, for whoever edits this list. */
    placement: string;
    sizes: AdSizeMap;
    /** The size to show where no campaign has one of `sizes`' (see above). */
    alternate?: AdSizeMap;
    fallback: AdFallback;
    enabled: boolean;
    /** The word over it: "Ad" ("광고"), or "Sponsored" for one among results. */
    label: 'ad' | 'sponsored';
    /** In-feed slots: after every `every`th result, and no more than `maxPerPage` of them. */
    every?: number;
    maxPerPage?: number;
}

export const MAX_ADS_PER_PAGE = 5;

/** A desktop slot's stand-in: the medium rectangle, the size every campaign has. */
const RECTANGLE_ON_DESKTOP = { desktop: '300x250' } as const satisfies AdSizeMap;

export const AD_SLOTS = {
    landing_billboard: {
        page: 'landing',
        placement: 'Below the hero and its search, above the footer. Never inside the hero.',
        sizes: { mobile: '320x100', desktop: '970x250' },
        alternate: RECTANGLE_ON_DESKTOP,
        fallback: 'promo',
        enabled: true,
        label: 'ad',
    },
    landing_between_sections: {
        page: 'landing',
        placement: 'Between the stacked landing page\'s sections (phones, short screens, less motion); at most 2.',
        sizes: { mobile: '300x250', desktop: '728x90' },
        alternate: RECTANGLE_ON_DESKTOP,
        fallback: 'collapse',
        enabled: true,
        label: 'ad',
        maxPerPage: 2,
    },
    flight_results_infeed: {
        page: 'flight_results',
        placement: 'Among the flight results, after every 5th, never after the last.',
        sizes: { mobile: '300x250', desktop: '728x90' },
        alternate: RECTANGLE_ON_DESKTOP,
        fallback: 'collapse',
        enabled: true,
        label: 'sponsored',
        every: 5,
        // The sidebar takes the fifth place on this page.
        maxPerPage: 4,
    },
    flight_results_sidebar: {
        page: 'flight_results',
        placement: 'Sticky right column beside the results; only where the results keep their full width (1360px and wider).',
        sizes: { desktop: '300x600' },
        alternate: RECTANGLE_ON_DESKTOP,
        fallback: 'collapse',
        enabled: true,
        label: 'ad',
    },
    hotel_results_infeed: {
        page: 'hotel_results',
        placement: 'Among the hotel list, after every 5th, never after the last. Never on the map.',
        sizes: { mobile: '300x250', desktop: '728x90' },
        alternate: RECTANGLE_ON_DESKTOP,
        fallback: 'collapse',
        enabled: true,
        label: 'sponsored',
        every: 5,
        maxPerPage: 5,
    },
    property_below_info: {
        page: 'property',
        placement: 'Hotel page: below the description, rooms and questions and the "Picked for your trip" strip, above the guest reviews.',
        sizes: { mobile: '320x100', desktop: '728x90' },
        alternate: RECTANGLE_ON_DESKTOP,
        fallback: 'collapse',
        enabled: true,
        label: 'ad',
    },
    booking_confirmation: {
        page: 'booking_confirmation',
        placement: 'Under the booking summary on the hotel and flight confirmation, for cross-sells. The summary column is 300–370px wide, so a medium rectangle at every width.',
        sizes: { mobile: '300x250', desktop: '300x250' },
        fallback: 'collapse',
        enabled: true,
        label: 'ad',
    },
    account_bottom: {
        page: 'account',
        placement: 'Foot of the account page, on its Saved and Price alerts tabs (the other tabs are forms).',
        sizes: { mobile: '320x50', desktop: '728x90' },
        alternate: RECTANGLE_ON_DESKTOP,
        fallback: 'promo',
        enabled: true,
        label: 'ad',
    },
    trips_bottom: {
        page: 'trips',
        placement: 'Foot of My trips, under the list.',
        sizes: { mobile: '320x50', desktop: '728x90' },
        alternate: RECTANGLE_ON_DESKTOP,
        fallback: 'promo',
        enabled: true,
        label: 'ad',
    },
} as const satisfies Record<string, AdSlotConfig>;

export type AdSlotId = keyof typeof AD_SLOTS;

/** Slot ids NEXT_PUBLIC_ADS_DISABLED_SLOTS turns off, comma-separated; `*` is all of them. */
export function disabledSlots(raw: string | undefined): ReadonlySet<string> {
    return new Set((raw ?? '').split(',').map(s => s.trim()).filter(Boolean));
}

// Read literally, so Next inlines it at build time like every NEXT_PUBLIC_* value.
const DISABLED = disabledSlots(process.env.NEXT_PUBLIC_ADS_DISABLED_SLOTS);

/** A slot's settings, or null while it is off. */
export function adSlot(id: AdSlotId, disabled: ReadonlySet<string> = DISABLED): AdSlotConfig | null {
    const slot: AdSlotConfig | undefined = AD_SLOTS[id];
    if (!slot || !slot.enabled || disabled.has('*') || disabled.has(id)) return null;
    return slot;
}

/**
 * Whether an in-feed slot goes after the result at `index` (0-based) of `total`: after every
 * `every`th, never after the last (a banner would then sit against whatever follows the list), and
 * no more than `max`.
 */
export function inFeedAfter(index: number, total: number, every: number, max: number): boolean {
    const n = index + 1;
    return n % every === 0 && n < total && n / every <= max;
}
