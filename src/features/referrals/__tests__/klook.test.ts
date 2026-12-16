import { describe, it, expect } from 'vitest';
import { KLOOK_CITIES, klookOffers, klookSearchFrom, placeKey, type KlookCity, type KlookSearch } from '../lib/klook';

/**
 * The Klook links the hotel search's menu and section open. Every one lands on a real Klook page:
 * the city's own when Klook's id for it is known, Klook's general page for that kind of thing
 * otherwise.
 */

const SEOUL: KlookSearch = { city: 'Seoul', countryCode: 'KR', checkIn: '2027-01-12', checkOut: '2027-01-15', adults: 2, rooms: 1 };
const urls = (search: KlookSearch, cities?: ReadonlyMap<string, KlookCity>) =>
    Object.fromEntries(klookOffers(search, cities).map(o => [o.category, o.url]));

describe('klookOffers', () => {
    it('lists hotels, things to do and transport, in that order', () => {
        expect(klookOffers(SEOUL).map(o => o.category)).toEqual(['hotels', 'things_to_do', 'transport']);
    });

    it("opens Klook's hotel search for a listed city, with the stay, the rooms and the adults", () => {
        const url = new URL(urls({ ...SEOUL, adults: 3, rooms: 2 }).hotels);
        expect(url.origin + url.pathname).toBe('https://www.klook.com/hotels/searchresult/');
        expect(Object.fromEntries(url.searchParams)).toEqual({
            city_id: '13', stype: 'city', svalue: '13',
            check_in: '2027-01-12', check_out: '2027-01-15',
            room_num: '2', adult_num: '3', child_num: '0',
        });
    });

    it('searches things to do by the city name', () => {
        expect(urls({ ...SEOUL, city: 'Kuala Lumpur', countryCode: 'MY' }).things_to_do)
            .toBe('https://www.klook.com/search/result/?query=Kuala+Lumpur');
    });

    it("opens a checked city's own transport page", () => {
        expect(urls(SEOUL).transport).toBe('https://www.klook.com/destination/c13-seoul/4-transport/');
    });

    it('sends a listed city whose transport page is unchecked to airport transfers', () => {
        const cities = new Map<string, KlookCity>([['SEOUL', { id: 13, country: 'KR' }]]);
        expect(urls(SEOUL, cities).transport).toBe('https://www.klook.com/airport-transfers/');
    });

    it('matches a listed city when the search names no country', () => {
        expect(new URL(urls({ ...SEOUL, countryCode: null }).hotels).searchParams.get('city_id')).toBe('13');
    });

    it('matches a city however it is written', () => {
        expect(new URL(urls({ ...SEOUL, city: 'hong kong', countryCode: 'hk' }).hotels).searchParams.get('city_id')).toBe('2');
    });

    it("sends a namesake in another country to Klook's general pages, and still searches its name", () => {
        expect(urls({ ...SEOUL, countryCode: 'US' })).toEqual({
            hotels: 'https://www.klook.com/hotels/',
            things_to_do: 'https://www.klook.com/search/result/?query=Seoul',
            transport: 'https://www.klook.com/airport-transfers/',
        });
    });

    it("sends an unlisted city to Klook's general pages, and still searches its name", () => {
        expect(urls({ ...SEOUL, city: 'Lisbon', countryCode: 'PT' })).toEqual({
            hotels: 'https://www.klook.com/hotels/',
            things_to_do: 'https://www.klook.com/search/result/?query=Lisbon',
            transport: 'https://www.klook.com/airport-transfers/',
        });
    });

    it("opens Klook's hotel home page when a date is missing", () => {
        expect(urls({ ...SEOUL, checkOut: null }).hotels).toBe('https://www.klook.com/hotels/');
    });

    it('opens home pages for a search that names no city', () => {
        expect(urls({ ...SEOUL, city: null, countryCode: null })).toEqual({
            hotels: 'https://www.klook.com/hotels/',
            things_to_do: 'https://www.klook.com/',
            transport: 'https://www.klook.com/airport-transfers/',
        });
    });
});

describe('KLOOK_CITIES', () => {
    it("holds the old list's cities, Cebu and Davao under two names each", () => {
        expect(KLOOK_CITIES.size).toBe(21);
        expect(KLOOK_CITIES.get('CEBU_CITY')).toEqual(KLOOK_CITIES.get('CEBU'));
        expect(KLOOK_CITIES.get('DAVAO_CITY')).toEqual(KLOOK_CITIES.get('DAVAO'));
    });
});

describe('placeKey', () => {
    it.each([
        ['Kuala Lumpur', 'KUALA_LUMPUR'],
        ['São Paulo', 'SAO_PAULO'],
        ['  cebu city ', 'CEBU_CITY'],
        ['Hong-Kong', 'HONG_KONG'],
    ])('%s → %s', (name, key) => {
        expect(placeKey(name)).toBe(key);
    });
});

describe('klookSearchFrom', () => {
    const PAGE = {
        destination: 'Seoul, South Korea', canonicalCity: '', countryCode: 'kr',
        checkIn: '2027-01-12', checkOut: '2027-01-15', adults: '2', rooms: '1',
    };

    it("takes the city from the destination's first part", () => {
        expect(klookSearchFrom(PAGE)).toEqual({
            city: 'Seoul', countryCode: 'KR', checkIn: '2027-01-12', checkOut: '2027-01-15', adults: 2, rooms: 1,
        });
    });

    it('prefers the canonical city', () => {
        expect(klookSearchFrom({ ...PAGE, destination: 'Myeongdong', canonicalCity: 'Seoul' }).city).toBe('Seoul');
    });

    it('has no city and no country for a map area', () => {
        expect(klookSearchFrom({ ...PAGE, destination: '', countryCode: '' })).toMatchObject({ city: null, countryCode: null });
    });

    it("reads counts that are not whole numbers above zero as the page's defaults", () => {
        expect(klookSearchFrom({ ...PAGE, adults: 'x', rooms: '0' })).toMatchObject({ adults: 2, rooms: 1 });
    });
});
