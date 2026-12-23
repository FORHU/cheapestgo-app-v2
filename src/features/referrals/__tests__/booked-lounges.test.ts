import { describe, it, expect } from 'vitest';
import type { NormalizedSegment } from '@/shared/types';
import { bookedDepartures, isInTerminal, isStillAhead, terminalCode } from '../lib/booked-lounges';

const leg = (origin: string, destination: string, slice = 0, terminal?: string): NormalizedSegment => ({
    segmentIndex: slice, airline: 'ZZ', origin, destination, duration: 60, stops: 0,
    departure: { airport: origin, terminal, time: '2027-01-07T10:00:00' },
    arrival: { airport: destination, time: '2027-01-07T12:00:00' },
});

describe('the airports a booked trip leaves from', () => {
    it('is the one on a one-way, with the terminal the airline gives', () => {
        expect(bookedDepartures([[leg('MNL', 'SIN', 0, '3')]])).toEqual([
            { airport: { code: 'MNL', leg: 'outbound' }, route: { origin: 'MNL', destination: 'SIN' }, terminal: '3', leavesAt: '2027-01-07T10:00:00' },
        ]);
    });

    it('is both ends of a round trip, each with its own flight', () => {
        expect(bookedDepartures([[leg('MNL', 'SIN', 0, '3')], [leg('SIN', 'MNL', 1)]])).toEqual([
            { airport: { code: 'MNL', leg: 'outbound' }, route: { origin: 'MNL', destination: 'SIN' }, terminal: '3', leavesAt: '2027-01-07T10:00:00' },
            { airport: { code: 'SIN', leg: 'return' }, route: { origin: 'SIN', destination: 'MNL' }, terminal: null, leavesAt: '2027-01-07T10:00:00' },
        ]);
    });

    it('goes by the first flight, not the trip: a domestic hop before a flight abroad leaves from the domestic side', () => {
        expect(bookedDepartures([[leg('CEB', 'MNL', 0, '1'), leg('MNL', 'SIN', 0, '3')]])).toEqual([
            { airport: { code: 'CEB', leg: 'outbound' }, route: { origin: 'CEB', destination: 'MNL' }, terminal: '1', leavesAt: '2027-01-07T10:00:00' },
        ]);
    });

    it('is every stop of a trip of several cities, none of them called the way home', () => {
        const trip = bookedDepartures([[leg('MNL', 'SIN')], [leg('SIN', 'BKK', 1)], [leg('BKK', 'MNL', 2)]]);
        expect(trip.map(d => [d.airport.code, d.airport.leg])).toEqual([['MNL', 'outbound'], ['SIN', 'outbound'], ['BKK', 'outbound']]);
    });

    it('is none without flights', () => {
        expect(bookedDepartures([])).toEqual([]);
        expect(bookedDepartures([[]])).toEqual([]);
    });
});

describe('a departure still ahead', () => {
    const [departure] = bookedDepartures([[{ ...leg('LAX', 'MNL'), departure: { airport: 'LAX', time: '2027-01-07T10:00:00.000Z' } }]]);

    it.each([
        ['before it', '2027-01-01T00:00:00Z', true],
        // The airport's own clock, stored as if it were UTC: at LAX, 10:00 is 18:00 UTC.
        ['in the hours a clock west of Greenwich is behind', '2027-01-07T17:00:00Z', true],
        ['once no airport in the world has it ahead', '2027-01-07T22:01:00Z', false],
    ])('%s', (_when, now, ahead) => {
        expect(isStillAhead(departure, Date.parse(now))).toBe(ahead);
    });

    it('is not one whose time cannot be read', () => {
        expect(isStillAhead({ ...departure, leavesAt: '' }, 0)).toBe(false);
    });
});

describe("an airline's terminal", () => {
    it.each([['1', '1'], ['2E', '2E'], ['2e', '2E'], ['T3', '3'], ['Terminal 4', '4'], [' 2 ', '2'], ['I', 'I']])('%s is %s', (given, code) => {
        expect(terminalCode(given)).toBe(code);
    });

    it.each([undefined, null, '', 'Main', 'Concourse A'])('%s is not one it can match', given => {
        expect(terminalCode(given)).toBeNull();
    });
});

describe('a lounge in that terminal', () => {
    it.each(['Terminal 1', 'Terminal 1 - Concourse D', 'terminal 1', 'T1'])('is at "%s"', name => {
        expect(isInTerminal(name, '1')).toBe(true);
    });

    it.each(['Terminal 2', 'Terminal 10', 'Terminal 1E', 'International - Concourse A', 'Jewel', null])('is not at "%s"', name => {
        expect(isInTerminal(name, '1')).toBe(false);
    });
});
