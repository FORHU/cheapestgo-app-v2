'use client';

import { useQuery } from '@tanstack/react-query';
import { loungesVisible } from '@/shared/lib/features';
import { fetchLounges, type AirportLounges } from '../api/lounges.api';
import type { LoungeAirport, LoungeLeg } from '../lib/loungepair';

/** Past this the section gives up: api-v2 gives LoungePair 5 seconds, and the rest is the trip. */
export const CLIENT_TIMEOUT_MS = 10_000;

/** An airport with lounges, and which way the traveller leaves it. */
export interface LoungeGroup extends AirportLounges {
    leg: LoungeLeg;
}

export type LoungesState =
    | { status: 'loading' }
    | { status: 'ready'; groups: LoungeGroup[] }
    /** Nothing to show: not shown here, no airports, none with lounges, or the call failed. */
    | { status: 'hidden' };

/**
 * The lounges at the airports a trip leaves from (`loungeAirports`), for the "Airport lounges"
 * section. Asked once per set of airports and kept half an hour: lounges do not change between
 * searches. A failure is logged and hides the section; it is not retried, and it is never an error
 * the traveller sees. Where lounges are not shown (`loungesVisible`) nothing is asked.
 */
export function useLounges(airports: LoungeAirport[]): LoungesState {
    const codes = airports.map(a => a.code);
    const enabled = codes.length > 0 && loungesVisible();
    const answer = useQuery({
        queryKey: ['lounges', codes],
        queryFn: async () => {
            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), CLIENT_TIMEOUT_MS);
            try {
                return await fetchLounges(codes, controller.signal);
            } catch (err) {
                console.warn('[lounges] airport lounges unavailable', err);
                throw err;
            } finally {
                clearTimeout(timer);
            }
        },
        enabled,
        staleTime: 30 * 60_000,
        gcTime: 60 * 60_000,
        retry: false,
        refetchOnWindowFocus: false,
        refetchOnReconnect: false,
    });

    if (!enabled || answer.isError) return { status: 'hidden' };
    if (answer.isPending) return { status: 'loading' };
    const groups = airports.flatMap((a): LoungeGroup[] => {
        const found = answer.data.airports?.find(g => g.airport === a.code);
        return found && found.lounges.length > 0 ? [{ ...found, leg: a.leg }] : [];
    });
    return groups.length > 0 ? { status: 'ready', groups } : { status: 'hidden' };
}
