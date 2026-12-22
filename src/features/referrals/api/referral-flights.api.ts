import { http } from '@/shared/lib/http';
import type { ReferralFlightOffer } from '@/shared/types';
import type { ReferralPartnerId, ReferralPlacement } from '../lib/partners';

/**
 * The flight search the page sends Duffel (POST /flights/search), and the currency its cards
 * print in: api-v2 asks the referral partner the same question (POST /referrals/flights). The
 * partner's token stays on the server.
 */
export interface ReferralFlightsQuery {
    origin: string;
    destination: string;
    departureDate: string;
    returnDate: string | null;
    adults: number;
    children: number;
    infants: number;
    cabinClass: string;
    currency: string;
}

export interface ReferralFlightsResponse {
    /** Cheapest first. Empty when the partner has none, is not configured, or failed. */
    offers: ReferralFlightOffer[];
    partner: 'aviasales' | null;
    /** `data`: recently found (cached) prices; `search`: live ones; `mock`: made up, local only. */
    mode: 'data' | 'search' | 'mock' | null;
}

export function fetchReferralFlights(query: ReferralFlightsQuery, signal?: AbortSignal): Promise<ReferralFlightsResponse> {
    return http.post<ReferralFlightsResponse>('/referrals/flights', query, { signal });
}

export interface ReferralLinkResponse {
    url: string;
    /** True when `url` is Travelpayouts' own link, which counts the click on its dashboard. */
    tracked: boolean;
}

/**
 * The link a referral click goes to (POST /referrals/link): the partner's own link, made into one
 * of Travelpayouts' by api-v2, which is what counts the click on the Travelpayouts dashboard and
 * credits the booking. Asked by the "Taking you to …" page as it opens. `placement` says where on
 * our pages the link was clicked; it is left out of the body when unknown.
 */
export function fetchReferralLink(
    partner: ReferralPartnerId,
    url: string,
    { placement, signal }: { placement?: ReferralPlacement; signal?: AbortSignal } = {},
): Promise<ReferralLinkResponse> {
    const body = placement ? { partner, url, placement } : { partner, url };
    return http.post<ReferralLinkResponse>('/referrals/link', body, { signal });
}
