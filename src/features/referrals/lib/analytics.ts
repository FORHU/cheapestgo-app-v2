/**
 * The referral events, pushed to `window.dataLayer` for whatever tag manager the site loads (Google
 * Tag Manager reads it as is). With none loaded the array fills and is dropped with the page. The
 * flight search's own (Duffel) offers and our own hotels send none of these.
 *
 *   referral_section_shown  the flight "Recommended Referrals" section came into view with offers
 *                           in it, once per search
 *   referral_clicked        "Book on …" on one of its offers
 *   referral_menu_opened    the Klook menu on the hotel map's top bar was opened
 *   referral_link_clicked   one of Klook's links was clicked, in that menu or in the section under
 *                           the hotel list
 *   lounge_clicked          a lounge opened on LoungePair, from the flight results, the lounges page
 *                           (from a flight, or from the Lounges tab's search), the flight confirmation
 *                           or the booking's page. LoungePair reports one tag per brand, so this is
 *                           the only count of which placement sends people there
 */
export type ReferralEventName =
    | 'referral_section_shown' | 'referral_clicked' | 'referral_menu_opened' | 'referral_link_clicked' | 'lounge_clicked';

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

/** The Klook menu opened: the city it was opened for (none for a map area). */
export interface ReferralMenuOpened {
    partner: string;
    city: string | null;
}

/** A Klook link clicked: which kind of thing, where on the page, and the search it was for. */
export interface ReferralLinkClicked {
    partner: string;
    category: string;
    placement: string;
    city: string | null;
    checkIn: string | null;
    checkOut: string | null;
}

/** A lounge opened on LoungePair. */
export interface LoungeClicked {
    partner: string;
    /**
     * Inside a flight result's card (the lounges in its departure terminal), the lounges page opened
     * from a flight (`lounges_page`) or from the Lounges tab's own search (`lounge_search`, from
     * 2026-12-23), the flight confirmation, or the booking's own page under My Trips. Clicks before
     * 2026-12-22 also came from `flight_results`, a section under the results since removed.
     */
    placement: 'flight_card' | 'lounges_page' | 'lounge_search' | 'booking_confirmed' | 'trip_page';
    /** The airport's IATA code. */
    airport: string;
    /** `outbound`, `arrival` (landing at the destination) or `return`. */
    leg: string;
    /** `lounge`, `spa`, `sleep`, `dining` or `activity`. */
    kind: string;
    loungeId: string;
    /** Where the lounge stands at its airport, from 1, the cheapest. */
    position: number;
    /** The "from" price as LoungePair gave it, before any conversion. */
    price: number | null;
    currency: string | null;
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

export function trackReferralMenuOpened(e: ReferralMenuOpened): void {
    push('referral_menu_opened', { referral_partner: e.partner, city: e.city ?? undefined });
}

export function trackReferralLinkClicked(e: ReferralLinkClicked): void {
    push('referral_link_clicked', {
        referral_partner: e.partner,
        category: e.category,
        placement: e.placement,
        city: e.city ?? undefined,
        check_in: e.checkIn ?? undefined,
        check_out: e.checkOut ?? undefined,
    });
}

export function trackLoungeClicked(e: LoungeClicked): void {
    push('lounge_clicked', {
        referral_partner: e.partner,
        placement: e.placement,
        airport: e.airport,
        leg: e.leg,
        kind: e.kind,
        lounge_id: e.loungeId,
        position: e.position,
        price: e.price ?? undefined,
        currency: e.currency ?? undefined,
    });
}

function push(event: ReferralEventName, fields: Record<string, unknown>): void {
    if (typeof window === 'undefined') return;
    window.dataLayer ??= [];
    window.dataLayer.push({ event, ...Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== undefined)) });
}
