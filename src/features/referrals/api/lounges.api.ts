import { http } from '@/shared/lib/http';

/** One lounge as api-v2 answers it (POST /referrals/lounges). Links carry no tag yet. */
export interface Lounge {
    id: string;
    name: string;
    terminal: string | null;
    location: string | null;
    /** https only. */
    image: string | null;
    /** The headline ("from") price, in LoungePair's currency. */
    price: { amount: number; currency: string } | null;
    /** The lounge's LoungePair page. */
    url: string;
}

export interface AirportLounges {
    airport: string;
    city: string | null;
    /** The airport's LoungePair page, for "See all". */
    airportUrl: string;
    /** Cheapest first, unpriced last. */
    lounges: Lounge[];
}

export interface LoungesResponse {
    /** One per airport asked, in the order asked. */
    airports: AirportLounges[];
    partner: 'loungepair' | null;
    /** `live`: LoungePair's own; `mock`: made up, local only. */
    mode: 'live' | 'mock' | null;
}

/** The lounges at the airports a trip leaves from. LoungePair's credentials stay on the server. */
export function fetchLounges(airports: string[], signal?: AbortSignal): Promise<LoungesResponse> {
    return http.post<LoungesResponse>('/referrals/lounges', { airports }, { signal });
}
