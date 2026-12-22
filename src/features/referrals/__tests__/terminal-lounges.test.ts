import { describe, it, expect } from 'vitest';
import { compareLoungesHref, departureAirports, securitySide, terminalLounges } from '../lib/terminal-lounges';
import { airport, loungeAt } from './lounge-fixtures';

describe('the airports a page of flight results leaves from', () => {
    it('is the one airport an airport search leaves from', () => {
        expect(departureAirports(['MNL', 'MNL', 'MNL'])).toEqual(['MNL']);
    });

    it('is each airport a city search leaves from, in alphabetical order, whatever the sort', () => {
        expect(departureAirports(['LHR', 'LGW', 'LHR', 'STN'])).toEqual(['LGW', 'LHR', 'STN']);
        expect(departureAirports(['STN', 'LHR', 'LGW', 'LHR'])).toEqual(['LGW', 'LHR', 'STN']);
    });

    it('keeps the four most of the flights leave from, as api-v2 takes four at most', () => {
        expect(departureAirports(['LHR', 'LHR', 'LGW', 'LGW', 'STN', 'STN', 'LTN', 'LTN', 'LCY', 'SEN'])).toEqual(['LGW', 'LHR', 'LTN', 'STN']);
    });

    it('skips a flight that names no airport, and is empty without flights', () => {
        expect(departureAirports([undefined, 'MNL', null, ''])).toEqual(['MNL']);
        expect(departureAirports([])).toEqual([]);
    });
});

describe('the lounges in the terminal a flight leaves from', () => {
    const mnl = {
        ...airport('MNL', 'Manila', 0),
        lounges: [
            loungeAt('MNL', 1, { terminal: 'Terminal 3' }),
            loungeAt('MNL', 2, { terminal: 'Terminal 1' }),
            loungeAt('MNL', 3, { terminal: 'Terminal 3', kind: 'spa' }),
            loungeAt('MNL', 4, { terminal: 'Terminal 3 - Concourse D' }),
            loungeAt('MNL', 5, { terminal: null }),
        ],
    };

    it('is the lounges there, cheapest first, each with its place among the airport\'s offers', () => {
        expect(terminalLounges([mnl], 'MNL', 'T3')).toEqual({
            airport: 'MNL',
            city: 'Manila',
            terminal: '3',
            lounges: [
                { lounge: mnl.lounges[0], position: 1 },
                { lounge: mnl.lounges[3], position: 4 },
            ],
        });
    });

    it('is lounges alone: no spa, sleep pod, meal or activity', () => {
        const spas = { ...mnl, lounges: [loungeAt('MNL', 1, { terminal: 'Terminal 3', kind: 'spa' })] };
        expect(terminalLounges([spas], 'MNL', '3')).toBeNull();
    });

    it('is none when the airline names no terminal, or one with no code', () => {
        expect(terminalLounges([mnl], 'MNL', undefined)).toBeNull();
        expect(terminalLounges([mnl], 'MNL', 'Main')).toBeNull();
    });

    it('is none in a terminal without lounges, or at an airport with none', () => {
        expect(terminalLounges([mnl], 'MNL', '2')).toBeNull();
        expect(terminalLounges([mnl], 'ICN', '1')).toBeNull();
        expect(terminalLounges([], 'MNL', '1')).toBeNull();
    });
});

describe('which side of security a lounge is on', () => {
    it("reads LoungePair's own words", () => {
        expect(securitySide('Airside (after security) · International Departures')).toBe('after');
        expect(securitySide('Landside (before security)')).toBe('before');
    });

    it('takes airside as after security, landside as before', () => {
        expect(securitySide('Airside, near gate 11')).toBe('after');
        expect(securitySide('Arrivals hall (landside)')).toBe('before');
    });

    it('is not known when the place does not say', () => {
        expect(securitySide('Near gate 7')).toBeNull();
        expect(securitySide(null)).toBeNull();
    });
});

describe('the link to the page that compares an airport\'s lounges', () => {
    const SEARCH = 'origin=MNL&destination=ICN&departure=2027-01-12&adults=2';
    const ROUTE = { origin: 'MNL', destination: 'ICN' };

    it('carries the search, and the airport the flight leaves from', () => {
        const url = new URL(compareLoungesHref(SEARCH, ROUTE, [airport('MNL', 'Manila', 2)], 'MNL')!, 'https://cheapestgo.com');
        expect(url.pathname).toBe('/flights/lounges');
        expect(Object.fromEntries(url.searchParams)).toEqual({
            origin: 'MNL', destination: 'ICN', departure: '2027-01-12', adults: '2', airport: 'MNL',
        });
    });

    it('is none for one offer: nothing to compare it with', () => {
        expect(compareLoungesHref(SEARCH, ROUTE, [airport('MNL', 'Manila', 1)], 'MNL')).toBeNull();
    });

    it('is none for an airport the search does not leave from, which the page would not open', () => {
        // A search for a city's code: the flight leaves from one of its airports.
        expect(compareLoungesHref(SEARCH, { origin: 'LON', destination: 'ICN' }, [airport('LHR', 'London', 4)], 'LHR')).toBeNull();
    });

    it('is none without the search, or the airport', () => {
        expect(compareLoungesHref('', ROUTE, [airport('MNL', 'Manila', 2)], 'MNL')).toBeNull();
        expect(compareLoungesHref(SEARCH, ROUTE, [airport('MNL', 'Manila', 2)], undefined)).toBeNull();
    });
});
