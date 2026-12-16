import { http } from '@/shared/lib/http';
import type { ReferralFlightOffer } from '@/shared/types';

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
 * The link a "Book on Aviasales" click goes to (POST /referrals/link): the offer's Aviasales link,
 * made into one of Travelpayouts' own by api-v2, which is what counts the click on the
 * Travelpayouts dashboard. Asked by the "Taking you to Aviasales…" page as it opens.
 */
export function fetchReferralLink(partner: 'aviasales', url: string, signal?: AbortSignal): Promise<ReferralLinkResponse> {
    return http.post<ReferralLinkResponse>('/referrals/link', { partner, url }, { signal });
}
