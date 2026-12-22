'use client';

import { useQuery } from '@tanstack/react-query';
import { fetchReferralFlights, type ReferralFlightsQuery } from '../api/referral-flights.api';
import type { ReferralFlightOffer } from '@/shared/types';

/** Past this the section gives up: api-v2 gives its partner 8 seconds, and the rest is the trip. */
export const CLIENT_TIMEOUT_MS = 12_000;

export type ReferralFlightsState =
    | { status: 'loading' }
    | { status: 'ready'; offers: ReferralFlightOffer[]; mode: 'data' | 'search' | 'mock' | null }
    /** Nothing to show: no search yet, no offers, or the call failed or timed out. */
    | { status: 'hidden' };

/**
 * The "Recommended Referrals" offers for one flight search. Asked once per search — when the page
 * runs it, beside Duffel's and never waiting for it — and kept for five minutes, so going back to
 * the results does not ask again. `query` null (no route to ask about) asks nothing.
 *
 * A failure is logged and hides the section; it is never an error the traveller sees, and it is not
 * retried: the flight offers above are what they came for.
 *
 * The call is not tied to React Query's abort signal on purpose: the page moves the section when
 * the flight search fails (from under the results to under the error), and an abort tied to the
 * old place would cancel the call and send it again from the new one.
 */
export function useReferralFlights(query: ReferralFlightsQuery | null): ReferralFlightsState {
    const answer = useQuery({
        queryKey: ['referral-flights', query],
        queryFn: async () => {
            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), CLIENT_TIMEOUT_MS);
            try {
                return await fetchReferralFlights(query!, controller.signal);
            } catch (err) {
                console.warn('[referrals] flight offers unavailable', err);
                throw err;
            } finally {
                clearTimeout(timer);
            }
        },
        enabled: query !== null,
        staleTime: 5 * 60_000,
        gcTime: 10 * 60_000,
        retry: false,
        refetchOnWindowFocus: false,
        refetchOnReconnect: false,
    });

    if (query === null || answer.isError) return { status: 'hidden' };
    if (answer.isPending) return { status: 'loading' };
    const offers = answer.data.offers ?? [];
    return offers.length > 0 ? { status: 'ready', offers, mode: answer.data.mode } : { status: 'hidden' };
}
