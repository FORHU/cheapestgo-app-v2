import type { NormalizedSegment } from '@/shared/types';
import type { LoungeRoute } from '../api/lounges.api';
import type { LoungeAirport } from './loungepair';

/**
 * What a booked flight says about lounges that a search cannot: which flight leaves each airport,
 * and from which terminal.
 */
export interface BookedDeparture {
    airport: LoungeAirport;
    /**
     * The first flight out of it, not the trip's two ends. A domestic hop before a flight abroad
     * leaves from the domestic side, where an international lounge cannot be reached.
     */
    route: LoungeRoute;
    /** The airline's terminal code ("3", "2E"); null when it gives none, or a name instead of one. */
    terminal: string | null;
}

/** The airports a booked trip leaves from: on the way out, and on the way home when there is one. */
export function bookedDepartures(slices: NormalizedSegment[][]): BookedDeparture[] {
    return slices.slice(0, 2).flatMap((slice, i): BookedDeparture[] => {
        const first = slice[0];
        return first ? [{
            airport: { code: first.origin, leg: i === 0 ? 'outbound' : 'return' },
            route: { origin: first.origin, destination: first.destination },
            terminal: terminalCode(first.departure.terminal),
        }] : [];
    });
}

/** "3" from "3", "T3" or "Terminal 3". A name ("Main", "Concourse A") is no code, so null. */
export function terminalCode(given: string | null | undefined): string | null {
    return /^(?:terminal\s+|t)?(\d+[a-z]?|[a-z])$/i.exec(given?.trim() ?? '')?.[1].toUpperCase() ?? null;
}

/**
 * Whether LoungePair's name for where a lounge is ("Terminal 1", "Terminal 1 - Concourse D") puts it
 * in that terminal.
 */
export function isInTerminal(name: string | null, code: string): boolean {
    return /^(?:terminal\s+|t)([0-9a-z]+)\b/i.exec(name ?? '')?.[1].toUpperCase() === code;
}
