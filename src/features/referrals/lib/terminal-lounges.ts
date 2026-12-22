import type { AirportLounges, Lounge, LoungeRoute } from '../api/lounges.api';
import { isInTerminal, terminalCode } from './booked-lounges';
import { loungesPageHref } from './lounges-page';

/** The most airports api-v2 answers for at once (LoungeSearch in its lounges/types.ts). */
const MOST_AIRPORTS = 4;

/**
 * The airports a page of flight results leaves from, given each flight's first airport: the four
 * that most of them leave from, in alphabetical order, so a new sort or filter that leaves the same
 * airports asks api-v2 nothing new. A search for an airport leaves from that one; a search for a
 * city ("LON") from several.
 */
export function departureAirports(origins: Array<string | null | undefined>): string[] {
    const counts = new Map<string, number>();
    for (const code of origins) if (code) counts.set(code, (counts.get(code) ?? 0) + 1);
    return [...counts.entries()]
        .sort(([a, x], [b, y]) => y - x || a.localeCompare(b))
        .slice(0, MOST_AIRPORTS)
        .map(([code]) => code)
        .sort();
}

/** A lounge, with its place among its airport's offers (from 1, the cheapest), which a click reports. */
export interface RankedLounge {
    lounge: Lounge;
    position: number;
}

/** The lounges a flight's travellers can use before it leaves. */
export interface TerminalLounges {
    airport: string;
    /** The airport's city, as api-v2 names it; null for an airport not on its list. */
    city: string | null;
    /** The airline's terminal code: "1", "2E". */
    terminal: string;
    /** Cheapest first, unpriced last. */
    lounges: RankedLounge[];
}

/**
 * The lounges in the terminal a flight leaves from, as `airports` (api-v2's answer for where the
 * results leave from) has them: lounges only, not LoungePair's spas, sleep pods, meals or
 * activities, cheapest first. None when the airline names no terminal, or names one without a code
 * ("Main"), or there are no lounges in it: a flight's lounges are never guessed at.
 */
export function terminalLounges(
    airports: AirportLounges[],
    airport: string,
    terminal: string | null | undefined,
): TerminalLounges | null {
    const code = terminalCode(terminal);
    if (!code) return null;
    const found = airports.find(a => a.airport === airport);
    const lounges = (found?.lounges ?? [])
        .map((lounge, i) => ({ lounge, position: i + 1 }))
        .filter(({ lounge }) => lounge.kind === 'lounge' && isInTerminal(lounge.terminal, code));
    return found && lounges.length > 0 ? { airport, city: found.city, terminal: code, lounges } : null;
}

/**
 * The page that compares everything LoungePair sells at the airport a flight leaves from, every
 * terminal and kind (lounges-view.tsx), carrying `search`, the flight search's own query, so its
 * "Back to flights" returns to it. None where there is nothing more to see: an airport with one
 * offer. None either for an airport the search does not leave from, a city search's other airports,
 * which the page does not open (`loungesTrip`).
 */
export function compareLoungesHref(
    search: string,
    route: LoungeRoute,
    airports: AirportLounges[],
    airport: string | null | undefined,
): string | null {
    if (!search || !airport || airport !== route.origin) return null;
    const offers = airports.find(a => a.airport === airport)?.lounges.length ?? 0;
    return offers > 1 ? loungesPageHref(search, airport) : null;
}

export type SecuritySide = 'after' | 'before';

/**
 * Which side of security a lounge is on, from LoungePair's words for where it is: "Airside (after
 * security) · International Departures", "Landside (before security)". Null when they do not say.
 */
export function securitySide(location: string | null): SecuritySide | null {
    const place = location ?? '';
    if (/\bafter security\b/i.test(place)) return 'after';
    if (/\bbefore security\b/i.test(place)) return 'before';
    if (/\bairside\b/i.test(place)) return 'after';
    if (/\blandside\b/i.test(place)) return 'before';
    return null;
}
