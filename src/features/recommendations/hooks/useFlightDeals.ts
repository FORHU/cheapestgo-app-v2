'use client';

import { useQuery } from '@tanstack/react-query';
import { fetchFlightDeals, type FlightDealsQuery, type FlightDealsResponse } from '../api/flight-deals.api';

/** api-v2 lets the browser keep an answer ten minutes, and the offers change about once a day. */
const STALE_MS = 10 * 60 * 1000;

const EMPTY: FlightDealsResponse = { origin: null, deals: [] };

/**
 * The airlines' special offers api-v2 has for this query: empty until it answers, and for good
 * when it has none or the call fails. Deals are an extra on the landing page, so nothing here shows
 * an error or retries, and an answer without a deals list (an older api-v2, a proxy's error page)
 * reads as empty.
 */
export function useFlightDeals(query: FlightDealsQuery): FlightDealsResponse {
    const { data } = useQuery({
        queryKey: ['flight-deals', query],
        queryFn: () => fetchFlightDeals(query),
        staleTime: STALE_MS,
        retry: false,
    });
    if (!data || !Array.isArray(data.deals)) return EMPTY;
    return { origin: data.origin ?? null, deals: data.deals };
}
