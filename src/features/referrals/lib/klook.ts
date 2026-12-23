/**
 * Klook's offers for a hotel search: its hotels, its tours and things to do, and its transport, for
 * the city being searched (CONTEXT.md, "Recommended Referrals"). Klook gives no prices, so each
 * offer is a link to a Klook page. The map bar's Klook menu and the list view's section both draw
 * from `klookOffers`, so they never disagree.
 *
 * These are Klook's plain links. A click opens our `/go/klook` page, which has api-v2 turn the link
 * into a Travelpayouts one: a plain Klook link carries nothing of ours, and a booking made through
 * it is not credited.
 *
 * No language in any path: Klook sends each visitor to their own country's site.
 */

const KLOOK = 'https://www.klook.com';

export type KlookCategory = 'hotels' | 'things_to_do' | 'transport';

/** The search, as the hotel search page holds it. */
export interface KlookSearch {
    /** The city searched, as the page names it; null for a map area. */
    city: string | null;
    countryCode: string | null;
    /** YYYY-MM-DD. */
    checkIn: string | null;
    checkOut: string | null;
    adults: number;
    rooms: number;
}

export interface KlookOffer {
    category: KlookCategory;
    /** The plain Klook link. */
    url: string;
}

export interface KlookCity {
    /** Klook's own id for the city. */
    id: number;
    /** The country it is in, so a namesake elsewhere is not sent to it. */
    country: string;
    /**
     * Klook's path for the city's own pages (`c13-seoul`). Set only once
     * https://www.klook.com/destination/<this>/4-transport/ has been opened and seen to be that
     * city's transport page; without it, transport opens Klook's airport transfers.
     */
    destination?: string;
}

/**
 * Klook's city ids, by `placeKey` of the city's name. Klook names a place by its own id and
 * publishes no list. To add a city, search "<city> hotels klook" and take the number from the
 * page's address: klook.com/hotels/city/13-seoul-hotels/ and klook.com/destination/c13-seoul/ both
 * say 13. The same for every visitor, and no secret. Ported from api-v2's
 * src/lib/recommendations/klookCities.ts (removed in 2026-12; in git at b1bf341).
 */
export const KLOOK_CITIES: ReadonlyMap<string, KlookCity> = new Map(Object.entries({
    MANILA:          { id: 96,     country: 'PH' },
    MAKATI:          { id: 10908,  country: 'PH' },
    CEBU:            { id: 97,     country: 'PH' },
    CEBU_CITY:       { id: 97,     country: 'PH' },
    BORACAY:         { id: 701053, country: 'PH' },
    DAVAO:           { id: 331,    country: 'PH' },
    DAVAO_CITY:      { id: 331,    country: 'PH' },
    PUERTO_PRINCESA: { id: 88695,  country: 'PH' },
    BAGUIO:          { id: 365498, country: 'PH' },
    SEOUL:           { id: 13,     country: 'KR', destination: 'c13-seoul' },
    BUSAN:           { id: 46,     country: 'KR' },
    JEJU:            { id: 20544,  country: 'KR' },
    TOKYO:           { id: 28,     country: 'JP' },
    OSAKA:           { id: 29,     country: 'JP' },
    BANGKOK:         { id: 4,      country: 'TH' },
    SINGAPORE:       { id: 6,      country: 'SG' },
    HONG_KONG:       { id: 2,      country: 'HK' },
    TAIPEI:          { id: 19,     country: 'TW' },
    KUALA_LUMPUR:    { id: 49,     country: 'MY' },
    BALI:            { id: 8,      country: 'ID' },
    DUBAI:           { id: 78,     country: 'AE' },
}));

/** 'Kuala Lumpur' → 'KUALA_LUMPUR', 'São Paulo' → 'SAO_PAULO': a city as the list keys it. */
export function placeKey(name: string): string {
    return name.normalize('NFD').replace(/\p{M}/gu, '')   // the accents NFD splits off
        .toUpperCase()
        .replace(/[^A-Z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '');
}

function cityOf(search: KlookSearch, cities: ReadonlyMap<string, KlookCity>): KlookCity | null {
    if (!search.city) return null;
    const known = cities.get(placeKey(search.city));
    if (!known) return null;
    if (search.countryCode && search.countryCode.toUpperCase() !== known.country) return null;
    return known;
}

function hotelsUrl(city: KlookCity | null, search: KlookSearch): string {
    if (!city || !search.checkIn || !search.checkOut) return `${KLOOK}/hotels/`;
    const url = new URL(`${KLOOK}/hotels/searchresult/`);
    url.searchParams.set('city_id', String(city.id));
    url.searchParams.set('stype', 'city');
    url.searchParams.set('svalue', String(city.id));
    url.searchParams.set('check_in', search.checkIn);
    url.searchParams.set('check_out', search.checkOut);
    url.searchParams.set('room_num', String(search.rooms));
    url.searchParams.set('adult_num', String(search.adults));
    // Klook asks for each child's age, which the search does not carry.
    url.searchParams.set('child_num', '0');
    return url.toString();
}

/** Klook's own search, by the city's name: it works for any city, listed or not (checked 2026-12-11). */
function thingsToDoUrl(search: KlookSearch): string {
    if (!search.city) return `${KLOOK}/`;
    const url = new URL(`${KLOOK}/search/result/`);
    url.searchParams.set('query', search.city);
    return url.toString();
}

/** A city's transport page carries its airport transfers, rail and car rentals (Seoul's, checked 2026-12-16). */
function transportUrl(city: KlookCity | null): string {
    return city?.destination ? `${KLOOK}/destination/${city.destination}/4-transport/` : `${KLOOK}/airport-transfers/`;
}

/** Klook's three offers for the search: hotels, then things to do, then transport. */
export function klookOffers(search: KlookSearch, cities: ReadonlyMap<string, KlookCity> = KLOOK_CITIES): KlookOffer[] {
    const city = cityOf(search, cities);
    return [
        { category: 'hotels',       url: hotelsUrl(city, search) },
        { category: 'things_to_do', url: thingsToDoUrl(search) },
        { category: 'transport',    url: transportUrl(city) },
    ];
}

/**
 * The hotel search page's own values (its URL's, with the stay it resolved) as a Klook search. The
 * city is the canonical city when the picker gave one, else the destination up to its first comma.
 * Counts that are not whole numbers above zero are the page's own defaults: 2 adults, 1 room.
 */
export function klookSearchFrom(page: {
    destination: string;
    canonicalCity: string;
    countryCode: string;
    checkIn: string | null;
    checkOut: string | null;
    adults: string;
    rooms: string;
}): KlookSearch {
    const city = page.canonicalCity.trim() || page.destination.split(',')[0].trim();
    const count = (raw: string, fallback: number) => {
        const n = Number.parseInt(raw, 10);
        return Number.isFinite(n) && n >= 1 ? n : fallback;
    };
    return {
        city:        city || null,
        countryCode: page.countryCode.trim().toUpperCase() || null,
        checkIn:     page.checkIn || null,
        checkOut:    page.checkOut || null,
        adults:      count(page.adults, 2),
        rooms:       count(page.rooms, 1),
    };
}
