import { http } from '@/shared/lib/http';

/** What LoungePair sells at an airport, in the order our pages show them. */
export const LOUNGE_KINDS = ['lounge', 'spa', 'sleep', 'dining', 'activity'] as const;
export type LoungeKind = (typeof LOUNGE_KINDS)[number];

/** One offer as api-v2 answers it (POST /referrals/lounges): a lounge, or a spa, sleep pod, meal or activity. Links carry no tag yet. */
export interface Lounge {
    id: string;
    name: string;
    /** What it is. */
    kind: LoungeKind;
    terminal: string | null;
    location: string | null;
    /** https only. */
    image: string | null;
    /** The headline ("from") price, in LoungePair's currency. */
    price: { amount: number; currency: string } | null;
    /**
     * The only kind of flight whose travellers can reach it; null for either, or not known. Asked
     * with a trip, api-v2 has already left out the other kind's, so only a lounge search shows it.
     */
    serves?: 'international' | 'domestic' | null;
    /** The offer's LoungePair page. */
    url: string;
}

export interface AirportLounges {
    airport: string;
    city: string | null;
    /** Cheapest first, unpriced last, every kind together. */
    lounges: Lounge[];
}

export interface LoungesResponse {
    /** One per airport the trip leaves from, in the order asked: what serves departures. */
    airports: AirportLounges[];
    /** One per airport the trip lands at, in the order asked: what serves arrivals. Not sent by an api-v2 from before 2026-12-22. */
    arrivals?: AirportLounges[];
    partner: 'loungepair' | null;
    /** `live`: LoungePair's own; `mock`: made up, local only. */
    mode: 'live' | 'mock' | null;
}

/** The trip's two ends: with them api-v2 leaves out lounges only the other kind of flight can reach. */
export interface LoungeRoute {
    origin: string;
    destination: string;
}

export interface LoungesAsked {
    /** Where the trip leaves from. */
    airports: string[];
    /** Where it lands, when the page shows that; [] otherwise. */
    arrivals: string[];
    route: LoungeRoute | null;
}

/** The offers at a trip's airports. LoungePair's credentials stay on the server. */
export function fetchLounges({ airports, arrivals, route }: LoungesAsked, signal?: AbortSignal): Promise<LoungesResponse> {
    return http.post<LoungesResponse>('/referrals/lounges', {
        airports,
        ...(arrivals.length > 0 ? { arrivals } : {}),
        ...(route ? { route } : {}),
    }, { signal });
}
