import { describe, it, expect } from 'vitest';
import { loungesPageHref, loungesTrip } from '../lib/lounges-page';

/**
 * The lounges page's address: the flight search it was opened from, word for word, and the airport
 * whose lounges it shows. The search is what "Back to flights" returns to, so it has to survive the
 * trip there and back.
 */

const ahead = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
const DEPART = ahead(60);
const RETURN = ahead(67);

const SEARCH = new URLSearchParams({
    origin: 'Manila (MNL)', destination: 'Seoul (ICN)', depart: DEPART, return: RETURN,
    adults: '2', children: '1', infants: '1', cabin: 'business',
}).toString();

describe('loungesPageHref', () => {
    it('keeps the search it was opened from, and names the airport', () => {
        const url = new URL(loungesPageHref(SEARCH, 'ICN'), 'https://cheapestgo.com');
        expect(url.pathname).toBe('/flights/lounges');
        expect(url.searchParams.get('airport')).toBe('ICN');
        url.searchParams.delete('airport');
        expect(url.searchParams.toString()).toBe(SEARCH);
    });
});

describe('loungesTrip', () => {
    const at = (airport: string, search = SEARCH) => {
        const q = new URLSearchParams(search);
        q.set('airport', airport);
        return loungesTrip(q.toString());
    };

    it('reads the airport the trip leaves from first, and when', () => {
        expect(at('MNL')).toEqual({
            airport: { code: 'MNL', leg: 'outbound' },
            route: { origin: 'MNL', destination: 'ICN' },
            date: DEPART,
            adults: 2,
            travellers: 4,
            backHref: `/flights/search?${SEARCH}`,
        });
    });

    it('reads the airport the return leaves from, on the day it does', () => {
        expect(at('ICN')).toMatchObject({ airport: { code: 'ICN', leg: 'return' }, date: RETURN });
    });

    it('reads a city name as the flight search does', () => {
        expect(at('NRT', `origin=Tokyo&destination=MNL&depart=${DEPART}`)).toMatchObject({
            airport: { code: 'NRT', leg: 'outbound' }, route: { origin: 'NRT', destination: 'MNL' },
        });
    });

    it('takes one adult and no date when the address gives none it can use', () => {
        expect(at('MNL', 'origin=MNL&destination=ICN&depart=2020-01-01&adults=lots')).toMatchObject({
            date: null, adults: 1, travellers: 1,
        });
    });

    it.each([
        ['an airport the trip does not leave from', 'SIN', SEARCH],
        ['the destination of a one-way trip', 'ICN', `origin=MNL&destination=ICN&depart=${DEPART}`],
        ['no route', 'MNL', `depart=${DEPART}`],
        ['a route to where it starts', 'MNL', `origin=MNL&destination=MNL&depart=${DEPART}`],
    ])('is no page for %s', (_what, airport, search) => {
        expect(at(airport, search)).toBeNull();
    });
});
