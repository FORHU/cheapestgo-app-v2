/**
 * The links the landing page's own header and footer point at.
 *
 * The design names the labels; these are the routes that actually exist. Each link carries a
 * translation key rather than a label, because the footer is on every page in four languages.
 */

import { TRIPS_PATH } from '@/features/trips/lib/bookings-href';

export interface ChromeLink {
    /** A key into the locale file, resolved by whichever chrome renders the link. */
    key:  string;
    href: string;
}

/** The header carries no links — only the locale, currency and sign-in controls. */
export const FOOTER_LINKS: ChromeLink[] = [
    { key: 'footer.flights',       href: '/flights' },
    { key: 'footer.hotels',        href: '/search' },
    // The Help Centre is the questions people ask most, so the footer names it for that.
    { key: 'footer.faq',           href: '/help' },
    // A signed-out visitor is sent to sign in first: see `useBookingsHref`.
    { key: 'footer.manageBooking', href: TRIPS_PATH },
    { key: 'footer.terms',         href: '/terms' },
    { key: 'footer.privacy',       href: '/privacy' },
    { key: 'seo.legalTitle',       href: '/legal' },
];

/** Muted slate that lifts to near-white on hover, per the design's `a` rule. */
export const CHROME_LINK =
    'text-[#94a3b8] hover:text-[#f8fafc] transition-colors duration-150';
