/**
 * The referral events, pushed to `window.dataLayer` for whatever tag manager the site loads (Google
 * Tag Manager reads it as is). With none loaded the array fills and is dropped with the page. The
 * flight search's own (Duffel) offers send none of these.
 *
 *   referral_section_shown  the "Recommended Referrals" section came into view with offers in it,
 *                           once per search
 *   referral_clicked        "Book on …" on one of its offers
 */
export type ReferralEventName = 'referral_section_shown' | 'referral_clicked';

/** Every event says which search it was about. */
export interface ReferralSearchContext {
    partner: string;
    /** `data` (recently found prices), `search` (live) or `mock`. */
    mode: string | null;
    /** MNL-ICN. */
    route: string;
    departDate: string;
    returnDate: string | null;
}

export interface ReferralSectionShown extends ReferralSearchContext {
    offerCount: number;
    /** The cheapest offer's price as the card printed it, and its currency. */
    cheapestPrice: number;
    currency: string;
}

export interface ReferralClicked extends ReferralSearchContext {
    offerId: string;
    /** The price per person the card printed, and its currency. */
    price: number;
    currency: string;
    /** Where the card stood in the section: 1 is the cheapest. */
    position: number;
    airline: string;
    stops: number;
}

declare global {
    interface Window {
        dataLayer?: unknown[];
    }
}

const context = (e: ReferralSearchContext) => ({
    referral_partner: e.partner,
    referral_mode: e.mode ?? undefined,
    route: e.route,
    depart_date: e.departDate,
    return_date: e.returnDate ?? undefined,
});

export function trackReferralSectionShown(e: ReferralSectionShown): void {
    push('referral_section_shown', {
        ...context(e),
        offer_count: e.offerCount,
        cheapest_price: e.cheapestPrice,
        currency: e.currency,
    });
}

export function trackReferralClicked(e: ReferralClicked): void {
    push('referral_clicked', {
        ...context(e),
        offer_id: e.offerId,
        price: e.price,
        currency: e.currency,
        position: e.position,
        airline: e.airline,
        stops: e.stops,
    });
}

function push(event: ReferralEventName, fields: Record<string, unknown>): void {
    if (typeof window === 'undefined') return;
    window.dataLayer ??= [];
    window.dataLayer.push({ event, ...Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== undefined)) });
}
