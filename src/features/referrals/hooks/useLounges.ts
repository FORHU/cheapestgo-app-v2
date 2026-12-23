'use client';

import { useQuery } from '@tanstack/react-query';
import { loungesVisible } from '@/shared/lib/features';
import { fetchLounges, type AirportLounges, type LoungeRoute } from '../api/lounges.api';
import type { LoungeAirport, LoungeLeg } from '../lib/loungepair';

/** Past this the lounges give up: api-v2 gives LoungePair 5 seconds, and the rest is the trip. */
export const CLIENT_TIMEOUT_MS = 10_000;

/**
 * How long an answer is shown before it is asked for again. LoungePair lets its prices and photos be
 * kept 15 minutes in all, and api-v2 may already have had them for ten (CACHE_TTL_SECONDS,
 * lounges.service.ts): change both together.
 */
export const KEEP_MS = 4 * 60_000;

/** An airport with offers, and which part of the trip they are for. */
export interface LoungeGroup extends AirportLounges {
    leg: LoungeLeg;
}

export type LoungesState =
    | { status: 'loading' }
    | { status: 'ready'; groups: LoungeGroup[] }
    /** Nothing to show: not shown here, no airports, none with lounges, or the call failed. */
    | { status: 'hidden' };

/**
 * The offers at the trip's airports, for the lounges on the flight cards, the compare page and a
 * booked trip, on the trip `route` describes: `airports` in the order the page shows them, an
 * `arrival` leg asked about as where the trip lands, the others as where it leaves from. Asked
 * once per trip and again every KEEP_MS while
 * the page is looked at (on return, when it was not), so no price on it is older than LoungePair
 * allows. A failure is logged and hides the lounges, prices already shown too; it is not retried,
 * and it is never an error the traveller sees. Where lounges are not shown (`loungesVisible`)
 * nothing is asked.
 */
export function useLounges(airports: LoungeAirport[], route: LoungeRoute | null): LoungesState {
    const departing = airports.filter(a => a.leg !== 'arrival').map(a => a.code);
    const landing = airports.filter(a => a.leg === 'arrival').map(a => a.code);
    // api-v2 answers where a trip lands only beside where it leaves from. A page that asks only where
    // someone lands (the Lounges tab's "after landing at") asks about the same airports as both: api-v2
    // fetches an airport once for the two lists, and only the landing answer is read.
    const asked = departing.length > 0 ? departing : landing;
    const enabled = asked.length > 0 && loungesVisible();
    const answer = useQuery({
        queryKey: ['lounges', departing, landing, route?.origin, route?.destination],
        queryFn: async () => {
            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), CLIENT_TIMEOUT_MS);
            try {
                return await fetchLounges({ airports: asked, arrivals: landing, route }, controller.signal);
            } catch (err) {
                console.warn('[lounges] airport lounges unavailable', err);
                throw err;
            } finally {
                clearTimeout(timer);
            }
        },
        enabled,
        staleTime: KEEP_MS,
        gcTime: KEEP_MS,
        refetchInterval: KEEP_MS,
        refetchOnWindowFocus: true,
        refetchOnReconnect: false,
        retry: false,
    });

    if (!enabled || answer.isError) return { status: 'hidden' };
    if (answer.isPending) return { status: 'loading' };
    const groups = airports.flatMap((a): LoungeGroup[] => {
        const list = (a.leg === 'arrival' ? answer.data.arrivals : answer.data.airports) ?? [];
        const found = list.find(g => g.airport === a.code);
        return found && found.lounges.length > 0 ? [{ ...found, leg: a.leg }] : [];
    });
    return groups.length > 0 ? { status: 'ready', groups } : { status: 'hidden' };
}
