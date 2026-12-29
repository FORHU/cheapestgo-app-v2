import { Flag, Plane, Sofa, Ticket } from 'lucide-react';
import { getPathname } from '@/i18n/navigation';
import type { Locale } from '@/i18n/routing';

/**
 * The partners a referral offer can send someone to, where each may send them, and how each
 * credits the visit to us. The redirect page (`/go/[partner]`) opens only an https link on its
 * partner's own hosts and pages, so the page cannot be used to send anyone to an address of
 * someone else's choosing.
 *
 * `tracking`:
 * - `travelpayouts` (Aviasales, Klook): the redirect page asks api-v2 to make the link into a
 *   Travelpayouts one (POST /referrals/link), the only kind that counts. api-v2 holds the same
 *   hosts and pages for these (src/lib/referrals/links.ts) and converts nothing else.
 * - `ref` (LoungePair): the redirect page adds our brand's tag to the link itself
 *   (loungepair.ts). api-v2's lounge links keep to the same hosts and pages
 *   (src/lib/lounges/normalize.ts).
 * - `utm` (Deemples): the redirect page adds our utm tags to the link itself (deemples.ts). The
 *   link is a golf course's page there, as api-v2 builds it (src/lib/golf/partner/normalize.ts,
 *   `bookUrl`): `/my/course/<slug>` for Malaysia, `/<code>-en/course/<slug>` elsewhere, or the
 *   country's home page when the course's slug is not known.
 *
 * Klook's pages are the ones the hotel search's Klook menu and section open (klook.ts): its hotel
 * search, its site search, a city's own pages, its airport transfers, and its home page for a
 * search that names no city. LoungePair's: its home page, and anything under an airport's page
 * (`/at/ICN/`, `/at/ICN/<lounge>/`).
 */
export const REFERRAL_PARTNERS = {
    aviasales: {
        name: 'Aviasales',
        icon: Plane,
        hosts: ['www.aviasales.com', 'aviasales.com'],
        paths: /^\/search\//,
        tracking: 'travelpayouts',
    },
    klook: {
        name: 'Klook',
        icon: Ticket,
        hosts: ['www.klook.com', 'klook.com'],
        paths: /^\/(?:$|hotels\/|search\/result\/|destination\/|airport-transfers\/)/,
        tracking: 'travelpayouts',
    },
    loungepair: {
        name: 'LoungePair',
        icon: Sofa,
        hosts: ['www.loungepair.com', 'loungepair.com'],
        paths: /^\/(?:$|at\/)/,
        tracking: 'ref',
    },
    deemples: {
        name: 'Deemples',
        icon: Flag,
        // The sandbox site's host is allowed only until Deemples' live keys arrive (spec §12): remove it then.
        hosts: ['deemples.com', 'www.deemples.com', 'stunning-sunrise-8159mdcnvhkf.vapor-farm-a1.com'],
        paths: /^\/(?:my|[a-z]{2,3}-en)(?:\/course\/[a-z0-9-]+)?\/?$/,
        tracking: 'utm',
    },
} as const;

export type ReferralPartnerId = keyof typeof REFERRAL_PARTNERS;

export const isReferralPartner = (value: string): value is ReferralPartnerId =>
    Object.prototype.hasOwnProperty.call(REFERRAL_PARTNERS, value);

/** Where on our pages a referral link was clicked: api-v2 files the click under a sub id for it. */
export const REFERRAL_PLACEMENTS = ['map_menu', 'list_section', 'course_page', 'golf_search'] as const;
export type ReferralPlacement = (typeof REFERRAL_PLACEMENTS)[number];

export const isReferralPlacement = (value: unknown): value is ReferralPlacement =>
    typeof value === 'string' && (REFERRAL_PLACEMENTS as readonly string[]).includes(value);

/** The link, if it is one the partner's redirect may open; otherwise null. */
export function partnerLink(partner: ReferralPartnerId, raw: string | null | undefined): string | null {
    if (!raw) return null;
    let url: URL;
    try {
        url = new URL(raw);
    } catch {
        return null;
    }
    const rules = REFERRAL_PARTNERS[partner];
    if (url.protocol !== 'https:' || url.username || url.password) return null;
    if (!(rules.hosts as readonly string[]).includes(url.hostname) || !rules.paths.test(url.pathname)) return null;
    return url.toString();
}

const redirectQuery = (deepLink: string, placement?: ReferralPlacement): string => {
    const query = new URLSearchParams({ to: deepLink });
    if (placement) query.set('from', placement);
    return query.toString();
};

/**
 * Our "Taking you to …" page for a partner's link, in the page's language, with where on our pages
 * it was clicked when that is said.
 */
export function partnerRedirectHref(
    partner: ReferralPartnerId, deepLink: string, locale: Locale, placement?: ReferralPlacement,
): string {
    return `${getPathname({ href: `/go/${partner}`, locale })}?${redirectQuery(deepLink, placement)}`;
}

/** The same page for the app's own router (`useRouter` from `@/i18n/navigation`), which adds the locale itself. */
export function partnerRedirectPath(partner: ReferralPartnerId, deepLink: string, placement?: ReferralPlacement): string {
    return `/go/${partner}?${redirectQuery(deepLink, placement)}`;
}
