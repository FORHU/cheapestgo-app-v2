/**
 * How a destination page asks the hotel search for this place, when a plain city search is not
 * the right question. Every popular destination is searched the way the search page searches a
 * place picked from its box: by name, held to its country, and scoped to that place's inventory.
 *
 * - `province`: an island or province, not a city (Palawan, Bali). Searched as a city it found 2
 *   stays in Palawan; as a province, 51. Bali as a city also matched Bali in Crete and
 *   Mahabalipuram in India.
 * - `country`: a country with no city of that name (Maldives). As a city it found none.
 * - `nearby`: a place the supplier files under no name of its own (Siargao, whose stays sit under
 *   its towns). Searched as a radius around the point instead. As a city it found none.
 */
export interface DestinationSearch {
    scope: 'province' | 'country' | 'nearby';
    lat?: number;
    lng?: number;
}

export interface PopularDestination {
    id: string;
    city: string;
    country: string;
    /** ISO 3166-1 alpha-2. Keeps the search in the right country: there is more than one Bali. */
    countryCode: string;
    imagePath: string;
    /** Absent for a city, which is searched as one. */
    search?: DestinationSearch;
}

export const POPULAR_DESTINATIONS: PopularDestination[] = [
    // ── Philippines ────────────────────────────────────────────────────────────
    { id: 'boracay',      city: 'Boracay',         country: 'Philippines', countryCode: 'PH', imagePath: '/images/destinations/boracay.webp' },
    { id: 'palawan',      city: 'Palawan',          country: 'Philippines', countryCode: 'PH', imagePath: '/images/destinations/palawan.webp', search: { scope: 'province' } },
    { id: 'siargao',      city: 'Siargao',          country: 'Philippines', countryCode: 'PH', imagePath: '/images/destinations/siargao.webp', search: { scope: 'nearby', lat: 9.85, lng: 126.05 } },
    { id: 'cebu',         city: 'Cebu',             country: 'Philippines', countryCode: 'PH', imagePath: '/images/destinations/cebu.webp' },
    { id: 'manila',       city: 'Manila',           country: 'Philippines', countryCode: 'PH', imagePath: '/images/destinations/manila.webp' },
    // ── Southeast Asia ─────────────────────────────────────────────────────────
    { id: 'bali',         city: 'Bali',             country: 'Indonesia',   countryCode: 'ID', imagePath: '/images/destinations/bali.webp', search: { scope: 'province' } },
    { id: 'bangkok',      city: 'Bangkok',          country: 'Thailand',    countryCode: 'TH', imagePath: '/images/destinations/bangkok.webp' },
    { id: 'phuket',       city: 'Phuket',           country: 'Thailand',    countryCode: 'TH', imagePath: '/images/destinations/phuket.webp' },
    { id: 'singapore',    city: 'Singapore',        country: 'Singapore',   countryCode: 'SG', imagePath: '/images/destinations/singapore.webp' },
    { id: 'kuala-lumpur', city: 'Kuala Lumpur',     country: 'Malaysia',    countryCode: 'MY', imagePath: '/images/destinations/kuala-lumpur.webp' },
    { id: 'ho-chi-minh',  city: 'Ho Chi Minh City', country: 'Vietnam',     countryCode: 'VN', imagePath: '/images/destinations/ho-chi-minh.webp' },
    { id: 'da-nang',      city: 'Da Nang',          country: 'Vietnam',     countryCode: 'VN', imagePath: '/images/destinations/da-nang.webp' },
    // ── East Asia ──────────────────────────────────────────────────────────────
    { id: 'tokyo',        city: 'Tokyo',            country: 'Japan',       countryCode: 'JP', imagePath: '/images/destinations/tokyo.webp' },
    { id: 'osaka',        city: 'Osaka',            country: 'Japan',       countryCode: 'JP', imagePath: '/images/destinations/osaka.webp' },
    { id: 'seoul',        city: 'Seoul',            country: 'South Korea', countryCode: 'KR', imagePath: '/images/destinations/seoul.webp' },
    { id: 'hong-kong',    city: 'Hong Kong',        country: 'Hong Kong',   countryCode: 'HK', imagePath: '/images/destinations/hong-kong.webp' },
    { id: 'taipei',       city: 'Taipei',           country: 'Taiwan',      countryCode: 'TW', imagePath: '/images/destinations/taipei.webp' },
    // ── South Asia & Oceania ───────────────────────────────────────────────────
    { id: 'maldives',     city: 'Maldives',         country: 'Maldives',    countryCode: 'MV', imagePath: '/images/destinations/maldives.webp', search: { scope: 'country' } },
    { id: 'sydney',       city: 'Sydney',           country: 'Australia',   countryCode: 'AU', imagePath: '/images/destinations/sydney.webp' },
    { id: 'melbourne',    city: 'Melbourne',        country: 'Australia',   countryCode: 'AU', imagePath: '/images/destinations/melbourne.webp' },
];

/**
 * The destination pages the site links to from its text: the ten with the most bookable stays.
 *
 * Every page in `POPULAR_DESTINATIONS` stays up and in the sitemap; these are the ones a crawler
 * is pointed at from every page, so they should be the places a visitor can book the most in.
 * Chosen from the stays the supplier priced for a Friday-to-Sunday stay (Dec 25–27), counted on
 * the live search page on 2026-12-23: Bali and Bangkok 300 (the cap), Hong Kong 286, Melbourne
 * 275, Sydney 266, Kuala Lumpur 257, Seoul 255, Da Nang 242, Osaka 209, Tokyo 179. Below them
 * were the Maldives 166, Ho Chi Minh City 131, Cebu 82, Manila 63, Taipei 51, Palawan 40,
 * Siargao 4, and none at all in Boracay or Phuket.
 */
export const LINKED_DESTINATION_IDS = [
    'bali', 'bangkok', 'hong-kong', 'melbourne', 'sydney',
    'kuala-lumpur', 'seoul', 'da-nang', 'osaka', 'tokyo',
] as const;

/** `LINKED_DESTINATION_IDS` as places, in that order. */
export const LINKED_DESTINATIONS: PopularDestination[] = LINKED_DESTINATION_IDS.map((id) => {
    const place = POPULAR_DESTINATIONS.find((p) => p.id === id);
    if (!place) throw new Error(`No popular destination "${id}"`);
    return place;
});

/**
 * The body the hotel search stream is sent for a destination page, built the way the search page
 * builds it for the same place picked from its box (`hotel-results-client.tsx`): a city goes as
 * `cityScope: 'city'`, which searches that city's own inventory, and every place carries its
 * country.
 *
 * Before this the page sent the name from the URL and nothing else, so `ho-chi-minh` asked for
 * "Ho Chi Minh" (the city is "Ho Chi Minh City") and found no stays at all, and so did Siargao and
 * the Maldives.
 */
export function destinationSearchBody(place: PopularDestination): Record<string, string | number> {
    const body: Record<string, string | number> = { destination: place.city, countryCode: place.countryCode };
    switch (place.search?.scope) {
        case 'province': body.rung = 'province'; break;
        case 'country':  body.rung = 'country'; break;
        case 'nearby':
            body.cityScope = 'nearby';
            if (place.search.lat != null) body.lat = place.search.lat;
            if (place.search.lng != null) body.lng = place.search.lng;
            break;
        default: body.cityScope = 'city';
    }
    return body;
}

/** The same place as search-page URL parameters, so a stay opened from it keeps the place. */
export function destinationSearchParams(place: PopularDestination): Record<string, string> {
    const body = destinationSearchBody(place);
    const params: Record<string, string> = {};
    for (const [key, value] of Object.entries(body)) {
        // The search page reads `nearby=1`, not `cityScope`, and works out a city search itself.
        if (key === 'cityScope') { if (value === 'nearby') params.nearby = '1'; continue; }
        params[key] = String(value);
    }
    return params;
}

/**
 * What a destination is called in the language being shown — 보라카이, ボラカイ, 长滩岛 — from
 * `destinationNames` in the locale files, or `fallback` for a page that is not one of
 * `POPULAR_DESTINATIONS` and so has no entry there.
 *
 * The pages printed the English name in every language, so AirangGo's Boracay page was titled
 * "Boracay 호텔 최저가" while Korean travellers search for 보라카이 호텔. The English name stays
 * what the hotel search is asked for: this is for what a reader and a crawler see.
 *
 * Takes the translator rather than calling one, so a server page (`getTranslations`) and a client
 * component (`useTranslations`) read the names the same way. Every locale names every popular
 * destination (`src/locales/__tests__/destination-names-keys.test.ts`).
 */
export function destinationName(t: (key: string) => string, id: string, fallback: string): string {
    return POPULAR_DESTINATIONS.some((place) => place.id === id) ? t(`destinationNames.${id}`) : fallback;
}
