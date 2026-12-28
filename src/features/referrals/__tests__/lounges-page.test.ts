import { describe, it, expect } from 'vitest';
import { loungeSearchHref, loungesPage, loungesPageHref, loungesTrip } from '../lib/lounges-page';

/**
 * The lounges page's address, which has two ways in. From a flight card: the flight search it was
 * opened from, word for word, and the airport whose lounges it shows; the search is what "Back to
 * flights" returns to, so it has to survive the trip there and back. From the Lounges tab: an
 * airport, which way the traveller is going through it, and how many of them there are.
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
        expect(url.pathname).toBe('/lounges');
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

describe('loungeSearchHref', () => {
    it('names the airport, which way through it, and how many', () => {
        expect(loungeSearchHref({ airport: 'MNL', way: 'out', people: 1 })).toBe('/lounges?airport=MNL&way=out&people=1');
        expect(loungeSearchHref({ airport: 'ICN', way: 'in', people: 3 })).toBe('/lounges?airport=ICN&way=in&people=3');
    });
});

describe('loungesPage', () => {
    const page = (query: string) => loungesPage(query);

    it("is a flight's when the address carries a flight search that leaves from the airport", () => {
        const q = new URLSearchParams(SEARCH);
        q.set('airport', 'ICN');
        q.set('way', 'in');
        q.set('people', '5');
        expect(page(q.toString())).toEqual({ door: 'flight', trip: loungesTrip(q.toString()) });
    });

    it('is a lounge search otherwise: the airport, the way and the people', () => {
        expect(page('airport=MNL&way=in&people=2')).toEqual({ door: 'search', airport: 'MNL', way: 'in', people: 2 });
    });

    it('reads a lower-case airport as its code', () => {
        expect(page('airport=icn')).toMatchObject({ airport: 'ICN' });
    });

    it('is flying out, for one, when the address does not say', () => {
        expect(page('airport=MNL')).toEqual({ door: 'search', airport: 'MNL', way: 'out', people: 1 });
        expect(page('airport=MNL&way=sideways')).toMatchObject({ way: 'out' });
    });

    it.each([
        ['none', '', 1],
        ['nought', '0', 1],
        ['too many', '12', 9],
        ['a word', 'two', 1],
        ['fewer than none', '-3', 1],
    ])('holds the people to one to nine: %s', (_what, people, read) => {
        expect(page(`airport=MNL&people=${people}`)).toMatchObject({ people: read });
    });

    it.each([
        ['no airport', ''],
        ['a city name', 'airport=Manila'],
        ['a code with a digit', 'airport=M1L'],
        ['two letters', 'airport=MN'],
    ])('has no airport for %s', (_what, query) => {
        expect(page(query)).toEqual({ door: 'search', airport: null, way: 'out', people: 1 });
    });

    it('reads a flight search the airport is not on as a lounge search, its own travellers ignored', () => {
        const q = new URLSearchParams(SEARCH);
        q.set('airport', 'SIN');
        expect(page(q.toString())).toEqual({ door: 'search', airport: 'SIN', way: 'out', people: 1 });
    });
});
