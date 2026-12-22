import { describe, it, expect } from 'vitest';
import { loungeAirports, loungePairRef, searchLoungeAirports, withLoungePairRef } from '../lib/loungepair';

/**
 * LoungePair credits a pass to the brand whose tag the visit carried: `airango` for AirangGo,
 * `cheapestgo` for CheapestGo. A link without it earns nothing.
 */

describe('loungePairRef', () => {
    it('is airango on AirangGo, under its old name too', () => {
        expect(loungePairRef('AirangGo')).toBe('airango');
        expect(loungePairRef('GeomeeGo')).toBe('airango');
    });

    it('is cheapestgo on CheapestGo, and on a build that names no brand', () => {
        expect(loungePairRef('CheapestGo')).toBe('cheapestgo');
        expect(loungePairRef(undefined)).toBe('cheapestgo');
    });
});

describe('withLoungePairRef', () => {
    it('adds the brand tag to a LoungePair page', () => {
        expect(withLoungePairRef('https://www.loungepair.com/at/ICN/', 'CheapestGo'))
            .toBe('https://www.loungepair.com/at/ICN/?ref=cheapestgo');
        expect(withLoungePairRef('https://www.loungepair.com/at/ADL/some-lounge/', 'AirangGo'))
            .toBe('https://www.loungepair.com/at/ADL/some-lounge/?ref=airango');
    });

    it("replaces a tag that is not ours, and keeps the page's other parameters", () => {
        expect(withLoungePairRef('https://www.loungepair.com/at/ICN/?date=2027-01-12&ref=other', 'CheapestGo'))
            .toBe('https://www.loungepair.com/at/ICN/?date=2027-01-12&ref=cheapestgo');
    });
});

describe('loungeAirports', () => {
    const ONE_WAY = { origin: 'MNL', destination: 'ICN', returnDate: null };

    it('is the origin on a one-way trip', () => {
        expect(loungeAirports(ONE_WAY)).toEqual([{ code: 'MNL', leg: 'outbound' }]);
    });

    it('adds the destination, which the return leaves from, on a round trip', () => {
        expect(loungeAirports({ ...ONE_WAY, returnDate: '2027-01-20' })).toEqual([
            { code: 'MNL', leg: 'outbound' },
            { code: 'ICN', leg: 'return' },
        ]);
    });

    it('is none without a search', () => {
        expect(loungeAirports(null)).toEqual([]);
    });
});

describe('searchLoungeAirports', () => {
    const ONE_WAY = { origin: 'MNL', destination: 'ICN', returnDate: null };

    it('is the origin, then the destination as the trip lands there, on a one-way trip', () => {
        expect(searchLoungeAirports(ONE_WAY)).toEqual([
            { code: 'MNL', leg: 'outbound' },
            { code: 'ICN', leg: 'arrival' },
        ]);
    });

    it('adds the destination again, which the return leaves from, on a round trip', () => {
        expect(searchLoungeAirports({ ...ONE_WAY, returnDate: '2027-01-20' })).toEqual([
            { code: 'MNL', leg: 'outbound' },
            { code: 'ICN', leg: 'arrival' },
            { code: 'ICN', leg: 'return' },
        ]);
    });

    it('is the origin alone when the trip goes nowhere, and none without a search', () => {
        expect(searchLoungeAirports({ ...ONE_WAY, destination: 'MNL' })).toEqual([{ code: 'MNL', leg: 'outbound' }]);
        expect(searchLoungeAirports(null)).toEqual([]);
    });
});
