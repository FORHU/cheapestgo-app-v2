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
    /** The first flight's departure, on the airport's own clock. */
    leavesAt: string;
}

/**
 * The airports a booked trip leaves from, in order: the way out, and the way home when there are
 * just those two. A trip of several cities has no way home to name, so all its stops are ways out.
 */
export function bookedDepartures(slices: NormalizedSegment[][]): BookedDeparture[] {
    return slices.flatMap((slice, i): BookedDeparture[] => {
        const first = slice[0];
        return first ? [{
            airport: { code: first.origin, leg: slices.length === 2 && i === 1 ? 'return' : 'outbound' },
            route: { origin: first.origin, destination: first.destination },
            terminal: terminalCode(first.departure.terminal),
            leavesAt: first.departure.time,
        }] : [];
    });
}

/** How far behind UTC the westernmost clocks run. */
const FURTHEST_BEHIND_UTC_MS = 12 * 60 * 60_000;

/**
 * Whether a saved booking's flight has yet to leave. Its time is the airport's own clock, which
 * api-v2 (on UTC) stores as if it were UTC, so the moment itself is not known: this errs towards
 * "yes", and never says a flight has gone while it is still to come.
 */
export function isStillAhead(departure: BookedDeparture, now: number): boolean {
    return Date.parse(departure.leavesAt) + FURTHEST_BEHIND_UTC_MS > now;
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
