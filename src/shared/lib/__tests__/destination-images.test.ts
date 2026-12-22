import { describe, it, expect } from 'vitest';
import { destinationPhoto } from '../destination-images';

describe('destinationPhoto', () => {
    it("finds a city's photo by its airport code", () => {
        expect(destinationPhoto({ iata: 'ICN' })).toBe('/images/destinations/seoul.jpg');
    });

    it('finds it by the city code a fare feed gives, which names no single airport', () => {
        expect(destinationPhoto({ iata: 'SEL' })).toBe('/images/destinations/seoul.jpg');
        expect(destinationPhoto({ iata: 'TYO' })).toBe('/images/destinations/tokyo.jpg');
        expect(destinationPhoto({ iata: 'OSA' })).toBe('/images/destinations/osaka.jpg');
    });

    it("finds a resort's photo by its airport, whose own city name has none", () => {
        expect(destinationPhoto({ iata: 'MLE', name: 'Male' })).toBe('/images/destinations/maldives.jpg');
        expect(destinationPhoto({ iata: 'DPS', name: 'Denpasar' })).toBe('/images/destinations/bali.jpg');
        expect(destinationPhoto({ iata: 'CJU', name: 'Jeju City' })).toBe('/images/destinations/jeju-island.jpg');
    });

    it('falls back to the city name when the code has no photo', () => {
        expect(destinationPhoto({ iata: 'XXX', name: 'Phuket' })).toBe('/images/destinations/phuket.jpg');
        expect(destinationPhoto({ name: 'Cebu' })).toBe('/images/destinations/cebu.jpg');
    });

    it('gives null when neither has a photo, so the card shows its placeholder', () => {
        expect(destinationPhoto({ iata: 'XXX', name: 'Nowhere-on-Sea' })).toBeNull();
        expect(destinationPhoto({})).toBeNull();
    });
});
