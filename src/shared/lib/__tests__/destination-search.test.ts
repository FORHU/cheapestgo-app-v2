import { describe, it, expect } from 'vitest';
import { POPULAR_DESTINATIONS, destinationSearchBody, destinationSearchParams } from '../destinations';

const place = (id: string) => {
    const found = POPULAR_DESTINATIONS.find((p) => p.id === id);
    if (!found) throw new Error(`no destination ${id}`);
    return found;
};

/**
 * What a destination page asks the hotel search for. Three of the twenty pages found no stays at
 * all because they asked for a name the supplier does not file anything under; these pin the
 * questions that, asked of the live search on 2026-12-22, came back with stays.
 */
describe('destinationSearchBody', () => {
    it('gives every destination a country', () => {
        for (const p of POPULAR_DESTINATIONS) expect(p.countryCode).toMatch(/^[A-Z]{2}$/);
    });

    it('searches a city as a city, by its full name', () => {
        expect(destinationSearchBody(place('ho-chi-minh'))).toEqual({
            destination: 'Ho Chi Minh City', countryCode: 'VN', cityScope: 'city',
        });
    });

    it('searches an island or province as a province', () => {
        expect(destinationSearchBody(place('palawan'))).toEqual({ destination: 'Palawan', countryCode: 'PH', rung: 'province' });
        expect(destinationSearchBody(place('bali'))).toEqual({ destination: 'Bali', countryCode: 'ID', rung: 'province' });
    });

    it('searches the Maldives as a country', () => {
        expect(destinationSearchBody(place('maldives'))).toEqual({ destination: 'Maldives', countryCode: 'MV', rung: 'country' });
    });

    it('searches Siargao as a radius around the island', () => {
        expect(destinationSearchBody(place('siargao'))).toEqual({
            destination: 'Siargao', countryCode: 'PH', cityScope: 'nearby', lat: 9.85, lng: 126.05,
        });
    });
});

describe('destinationSearchParams', () => {
    it('spells a nearby search the way the search page reads it', () => {
        expect(destinationSearchParams(place('siargao'))).toEqual({
            destination: 'Siargao', countryCode: 'PH', nearby: '1', lat: '9.85', lng: '126.05',
        });
    });

    it('leaves a city search for the search page to work out', () => {
        expect(destinationSearchParams(place('tokyo'))).toEqual({ destination: 'Tokyo', countryCode: 'JP' });
    });
});

describe('LINKED_DESTINATIONS', () => {
    it('names ten different destination pages that exist', async () => {
        const { LINKED_DESTINATIONS, POPULAR_DESTINATIONS } = await import('../destinations');
        const ids = LINKED_DESTINATIONS.map((p) => p.id);
        expect(new Set(ids).size).toBe(10);
        for (const id of ids) expect(POPULAR_DESTINATIONS.some((p) => p.id === id)).toBe(true);
    });
});
