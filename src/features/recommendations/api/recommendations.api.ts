import { http } from '@/shared/lib/http';

/**
 * POST /api/v2/recommendations — the "Picked for your trip" strip. These types mirror api-v2
 * `src/lib/recommendations/types.ts`; keep the two in step. The price comparison's
 * (compare.api.ts) and the landing's flight deals are built on them.
 * Spec: docs/superpowers/specs/2026-12-04-grokbot-recommender-design.md (Grok since removed: the
 * picks come in a fixed order).
 */

export type PickKind = 'hotel' | 'flight' | 'activity' | 'esim' | 'insurance' | 'transfer' | 'airport_service';
/**
 * Where the asking page is. api-v2 turns it into the sub id of every partner link
 * (`grok_<surface>`: the Travelpayouts `sub_id`, the Partnerize `pubref`).
 */
export type Surface = 'hotel_search' | 'flight_search' | 'property' | 'confirmation' | 'chat';
export type RecLocale = 'en' | 'ko' | 'ja' | 'zh';

export interface OwnHotel {
    id: string;
    name: string;
    /** In `trip.currency`. */
    nightlyRate: number;
    stars?: number;
    rating?: number;
    refundable?: boolean;
    area?: string;
}

export interface OwnFlight {
    offerId: string;
    carrier: string;
    /** In `trip.currency`. */
    total: number;
    stops: number;
    durationMinutes: number;
    departAt: string;
    /** What the flight's card also shows; api-v2 hands them back with the offer. */
    arriveAt?: string;
    airlineCode?: string;
    flightNumber?: string;
}

export interface RecommendationsRequest {
    surface: Surface;
    trip: {
        destination: { city: string; countryCode?: string; iata?: string };
        origin?: { city?: string; iata?: string };
        checkIn?: string;
        checkOut?: string;
        departDate?: string;
        returnDate?: string;
        adults: number;
        children?: number;
        /** The Display Currency: every price in the answer is in it, or is left out. */
        currency: string;
        locale: RecLocale;
    };
    ownResults?: { hotels?: OwnHotel[]; flights?: OwnFlight[] };
    want?: PickKind[];
    limit?: number;
}

export type PickTarget =
    | { type: 'hotel'; hotelId: string }
    | { type: 'flight_offer'; offerId: string }
    | { type: 'external'; url: string };

/**
 * A deal set in api-v2's env (a RECOMMENDATION_DEAL_* variable): what its card shows besides its
 * title. `endsOn` is the deal's last day, YYYY-MM-DD. All three are null on a plain tracking link.
 */
export interface PickDeal {
    endsOn: string | null;
    code: string | null;
    terms: string | null;
}

/**
 * What a flight's card shows, of the outbound flight. The times are local airport times as the
 * source gave them (read with formatTime, never through a Date). The optional ones are absent from
 * an api-v2 that predates them.
 */
export interface FlightDetails {
    departAt: string;
    arriveAt?: string | null;
    stops: number;
    durationMinutes: number | null;
    airline?: { code: string | null; name: string };
    /** With its airline's code, e.g. 5J188. */
    flightNumber?: string | null;
}

export interface RecommendedPick {
    kind: PickKind;
    source: 'cheapestgo' | 'partner';
    /** For a deal, the deal's own headline. */
    title: string;
    /** Partner brand; null for CheapestGo's own picks. */
    brand: string | null;
    price: { amount: number; currency: string; basis: 'nightly' | 'total' | 'from' } | null;
    target: PickTarget;
    /** True for every partner pick: show the disclosure, mark the link sponsored. */
    sponsored: boolean;
    /** Null unless the pick is a deal. Absent from an api-v2 that predates deals. */
    deal?: PickDeal | null;
    /** A flight's details; null otherwise. Absent from an api-v2 that predates them. */
    flight?: FlightDetails | null;
}

export interface RecommendationsResponse {
    requestId: string;
    /** Empty while api-v2 has no partner program or deal configured. */
    picks: RecommendedPick[];
}

export function fetchRecommendations(body: RecommendationsRequest): Promise<RecommendationsResponse> {
    return http.post<RecommendationsResponse>('/recommendations', body);
}
