import { getPathname } from '@/i18n/navigation';
import type { Locale } from '@/i18n/routing';

/**
 * The partners a referral offer can send someone to, and where each may send them. The redirect
 * page (`/go/[partner]`) opens only an https link on its partner's own hosts, so the page cannot be
 * used to send anyone to an address of someone else's choosing.
 */
export const REFERRAL_PARTNERS = {
    aviasales: { name: 'Aviasales', hosts: ['www.aviasales.com', 'aviasales.com'], paths: /^\/search\// },
} as const;

export type ReferralPartnerId = keyof typeof REFERRAL_PARTNERS;

export const isReferralPartner = (value: string): value is ReferralPartnerId =>
    Object.prototype.hasOwnProperty.call(REFERRAL_PARTNERS, value);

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

/** Our "Taking you to …" page for a partner's link, in the page's language. */
export function partnerRedirectHref(partner: ReferralPartnerId, deepLink: string, locale: Locale): string {
    const path = getPathname({ href: `/go/${partner}`, locale });
    return `${path}?${new URLSearchParams({ to: deepLink }).toString()}`;
}
