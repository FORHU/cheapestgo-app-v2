import { http } from '@/shared/lib/http';
import type { RecLocale } from './recommendations.api';

/**
 * GET /api/v2/recommendations/flight-deals — the airlines' special offers from a city, found on
 * Aviasales, for the landing page. These types mirror api-v2 `src/lib/recommendations/flightDeals.ts`
 * and `src/services/flightDeals.service.ts`; keep the two in step.
 *
 * Without `origin`, api-v2 picks the city by the visitor's country (Cloudflare's CF-IPCountry).
 * Each `url` is already the Travelpayouts referral link.
 */

export interface FlightDeal {
    destination: { iata: string; name: string };
    airline: { code: string; name: string };
    flightNumber: string;
    /** Local time at the departure airport, as the feed gave it. */
    departAt: string;
    durationMinutes: number | null;
    /** What one adult paid lately: an indicative one-way fare, in the currency asked for. */
    price: { amount: number; currency: string; basis: 'from' };
    url: string;
}

export interface FlightDealsResponse {
    origin: { iata: string; name: string | null } | null;
    deals: FlightDeal[];
}

export interface FlightDealsQuery {
    currency: string;
    locale: RecLocale;
    origin?: string;
}

export function fetchFlightDeals({ currency, locale, origin }: FlightDealsQuery): Promise<FlightDealsResponse> {
    const params = new URLSearchParams({ currency, locale });
    if (origin) params.set('origin', origin);
    return http.get<FlightDealsResponse>(`/recommendations/flight-deals?${params}`);
}
