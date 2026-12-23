import { resolveIATA } from '@/features/flights/lib/resolve-iata';
import { resolveDepartureDate } from '@/features/landing/lib/links';
import type { LoungeRoute } from '../api/lounges.api';
import { loungeAirports, type LoungeAirport } from './loungepair';

/**
 * The lounges page's address: the flight search it was opened from, exactly as its own address had
 * it, and the airport whose lounges it shows. Carrying the search whole is what lets "Back to
 * flights" return to the same one.
 */
export const LOUNGES_PATH = '/flights/lounges';
const AIRPORT_PARAM = 'airport';

export function loungesPageHref(search: string, airport: string): string {
    const query = new URLSearchParams(search);
    query.set(AIRPORT_PARAM, airport);
    return `${LOUNGES_PATH}?${query.toString()}`;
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
