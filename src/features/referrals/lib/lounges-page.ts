import { resolveIATA } from '@/features/flights/lib/resolve-iata';
import { resolveDepartureDate } from '@/features/landing/lib/links';
import type { LoungeRoute } from '../api/lounges.api';
import { loungeAirports, type LoungeAirport } from './loungepair';

/**
 * The lounges page, `/lounges`, has two ways in, and its address says which.
 *
 * From a flight card's "Compare lounges": the flight search it was opened from, exactly as its own
 * address had it, and the airport whose lounges it shows. Carrying the search whole is what lets
 * "Back to flights" return to the same one.
 *
 * From the Lounges tab on the home page: an airport, which way the traveller is going through it,
 * and how many of them there are (`loungeSearchHref`).
 *
 * It was `/flights/lounges` until lounges became a service of their own (2026-12-23); that address
 * now forwards here.
 */
export const LOUNGES_PATH = '/lounges';
const AIRPORT_PARAM = 'airport';

export function loungesPageHref(search: string, airport: string): string {
    const query = new URLSearchParams(search);
    query.set(AIRPORT_PARAM, airport);
    return `${LOUNGES_PATH}?${query.toString()}`;
}

/** Through the airport on the way out, or having just landed there. */
export type LoungeWay = 'out' | 'in';

/** How many people a lounge search can be for. */
export const MAX_LOUNGE_PEOPLE = 9;

/** A lounge search, as the Lounges tab and the page's own bar make one. */
export interface LoungeSearch {
    /** An IATA code; null when the address names none. */
    airport: string | null;
    way: LoungeWay;
    /** 1 to MAX_LOUNGE_PEOPLE, each counted at the adult price. */
    people: number;
}

export function loungeSearchHref({ airport, way, people }: LoungeSearch & { airport: string }): string {
    const query = new URLSearchParams({ [AIRPORT_PARAM]: airport, way, people: String(people) });
    return `${LOUNGES_PATH}?${query.toString()}`;
}

/** What the page is for: a flight's airport, or a lounge search of its own. */
export type LoungesPage =
    | { door: 'flight'; trip: LoungesTrip }
    | ({ door: 'search' } & LoungeSearch);

/**
 * Which way in an address is. A flight's when it carries a flight search that leaves from its
 * `airport` (`loungesTrip`); otherwise a lounge search, read from `airport`, `way` and `people`, and
 * a flight search it also carries is ignored.
 */
export function loungesPage(search: string): LoungesPage {
    const trip = loungesTrip(search);
    if (trip) return { door: 'flight', trip };

    const query = new URLSearchParams(search);
    const code = (query.get(AIRPORT_PARAM) ?? '').trim().toUpperCase();
    return {
        door: 'search',
        airport: /^[A-Z]{3}$/.test(code) ? code : null,
        way: query.get('way') === 'in' ? 'in' : 'out',
        people: Math.min(MAX_LOUNGE_PEOPLE, count(query.get('people'), 1)),
    };
}

/** What the page needs to know of the trip. */
export interface LoungesTrip {
    airport: LoungeAirport;
    route: LoungeRoute;
    /** The day the traveller leaves the airport; null when the address gives none still ahead. */
    date: string | null;
    adults: number;
    /** Everyone on the trip, children and infants too. */
    travellers: number;
    /** The flight search it was opened from. */
    backHref: string;
}

/**
 * The trip an address describes, read by the flight search's own rules. Null when it names no
 * route, or an airport that trip does not leave from: LoungePair's lounges are shown for a trip,
 * not for any airport someone types in.
 */
export function loungesTrip(search: string): LoungesTrip | null {
    const query = new URLSearchParams(search);
    const code = query.get(AIRPORT_PARAM);
    query.delete(AIRPORT_PARAM);

    const origin = resolveIATA(query.get('origin') ?? '');
    const destination = resolveIATA(query.get('destination') ?? '');
    if (!origin || !destination || origin === destination) return null;

    const returnDate = query.get('return') || null;
    const airport = loungeAirports({ origin, destination, returnDate }).find(a => a.code === code);
    if (!airport) return null;

    const departure = resolveDepartureDate(query.get('depart') ?? query.get('departure'));
    const adults = count(query.get('adults'), 1);
    return {
        airport,
        route: { origin, destination },
        date: airport.leg === 'return' ? day(returnDate) : departure.chosen ? departure.departure : null,
        adults,
        travellers: adults + count(query.get('children'), 0) + count(query.get('infants'), 0),
        backHref: `/flights/search?${query.toString()}`,
    };
}

const day = (raw: string | null): string | null => (raw && /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : null);

function count(raw: string | null, least: number): number {
    const n = Number.parseInt(raw ?? '', 10);
    return Number.isNaN(n) ? least : Math.max(least, n);
}
