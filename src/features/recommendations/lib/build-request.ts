import type { FlightOffer } from '@/shared/types';
import { groupSegmentsBySlice } from '@/features/flights/lib/flight-utils';
import type {
    OwnFlight, OwnHotel, PickKind, RecLocale, RecommendationsRequest,
} from '../api/recommendations.api';
import type { CompareRequest } from '../api/compare.api';

/**
 * The bodies the pages send. The two search pages send theirs to POST
 * /api/v2/recommendations/compare (the price comparison) and, through searchStripRequest, to POST
 * /api/v2/recommendations (the "Picked for your trip" strip); the property page's goes to the
 * strip alone.
 *
 * api-v2 checks every field (`src/lib/recommendations/types.ts`) and answers 422 to the whole
 * request if one is off, so these keep to its limits instead of hoping: names cut to 60
 * characters, at most ten own results, only well-formed dates and codes. A field that cannot be
 * made valid is left out. A page that cannot name a destination gets `null`, and asks nothing.
 */

const DAY      = /^\d{4}-\d{2}-\d{2}$/;
const IATA     = /^[A-Z]{3}$/;
const COUNTRY  = /^[A-Z]{2}$/;
const CURRENCY = /^[A-Z]{3}$/;
const LOCALES: readonly RecLocale[] = ['en', 'ko', 'ja', 'zh'];
const MAX_OWN  = 10;

/**
 * On a hotel's own page: what else the trip needs, a flight to get there included. Never another
 * hotel (spec decision 2).
 */
const PROPERTY_WANTS: PickKind[] = ['flight', 'activity', 'esim', 'insurance', 'transfer', 'airport_service'];

/**
 * How many picks a strip asks for (the API allows six). A search page shows its own cheapest, a
 * partner's hotel and flight searches beside it, and the extras. The property page has no own
 * picks and no hotels to show.
 */
const SEARCH_LIMIT = 6;
const PROPERTY_LIMIT = 4;

const short = (s: string | null | undefined): string | undefined => {
    const v = (s ?? '').trim().slice(0, 60).trim();
    return v || undefined;
};
const day = (s: string | null | undefined) => (s && DAY.test(s) ? s : undefined);
const code = (s: string | null | undefined, re: RegExp) => {
    const v = (s ?? '').trim().toUpperCase();
    return re.test(v) ? v : undefined;
};
const int = (n: number, min: number, max: number) =>
    Math.min(max, Math.max(min, Number.isFinite(n) ? Math.round(n) : min));
const toLocale = (l: string): RecLocale =>
    (LOCALES as readonly string[]).includes(l) ? (l as RecLocale) : 'en';

/** A stay's dates, only as a pair the API accepts: both valid, check-out after check-in. */
function stay(checkIn?: string | null, checkOut?: string | null) {
    const a = day(checkIn);
    const b = day(checkOut);
    return a && b && b > a ? { checkIn: a, checkOut: b } : {};
}

interface Party {
    adults: number;
    children: number;
    /** The Display Currency. Every own price sent must already be in it. */
    currency: string;
    locale: string;
}

function party(p: Party) {
    const currency = code(p.currency, CURRENCY);
    if (!currency) return null;
    return {
        adults:   int(p.adults, 1, 9),
        children: int(p.children, 0, 8),
        currency,
        locale:   toLocale(p.locale),
    };
}

// ── Hotel search ─────────────────────────────────────────────────────────────

/** A hotel as the search page lists it, its price already converted to the display currency. */
export interface ListedHotel {
    id: string;
    name: string;
    price: number;
    currency: string;
    starRating?: number;
    reviewScore?: number;
    refundableTag?: string;
    location?: string;
    priceLoading?: boolean;
}

function ownHotel(h: ListedHotel): OwnHotel {
    const area = short(h.location);
    return {
        id: h.id,
        name: h.name.trim().slice(0, 120),
        nightlyRate: h.price,
        ...(h.starRating !== undefined && h.starRating >= 0 && h.starRating <= 5 ? { stars: h.starRating } : {}),
        ...(h.reviewScore !== undefined && h.reviewScore >= 0 && h.reviewScore <= 10 ? { rating: h.reviewScore } : {}),
        ...(h.refundableTag ? { refundable: h.refundableTag === 'RFN' } : {}),
        ...(area ? { area } : {}),
    };
}

/**
 * The hotel search page's price comparison request: the trip, and the cheapest ten priced hotels,
 * by price then id. Not the order on screen: re-sorting the list then builds an equal body, and the
 * query (keyed on it) asks nothing new.
 */
export function hotelSearchRequest(input: Party & {
    destination: string;
    countryCode?: string | null;
    checkIn: string;
    checkOut: string;
    hotels: ListedHotel[];
}): CompareRequest | null {
    const city = short(input.destination);
    const who = party(input);
    if (!city || !who) return null;
    const countryCode = code(input.countryCode, COUNTRY);

    const hotels = input.hotels
        .filter(h => h.price > 0 && !h.priceLoading && h.currency.toUpperCase() === who.currency
            && short(h.id) === h.id && h.name.trim() !== '')
        .sort((a, b) => a.price - b.price || a.id.localeCompare(b.id))
        .slice(0, MAX_OWN)
        .map(ownHotel);

    return {
        surface: 'hotel_search',
        trip: {
            destination: { city, ...(countryCode ? { countryCode } : {}) },
            ...stay(input.checkIn, input.checkOut),
            ...who,
        },
        ...(hotels.length ? { ownResults: { hotels } } : {}),
    };
}

// ── Flight search ────────────────────────────────────────────────────────────

/**
 * The flight search page's price comparison request: the route, and the cheapest ten fares the
 * page can price in the display currency. `priceOf` answers a fare's total in that currency, or
 * null while the page cannot show it in that currency.
 */
export function flightSearchRequest(input: Party & {
    destinationCity: string;
    destinationIata: string | null;
    originIata: string | null;
    departDate: string;
    returnDate?: string;
    offers: FlightOffer[];
    priceOf: (offer: FlightOffer) => number | null;
}): CompareRequest | null {
    const city = short(input.destinationCity);
    const who = party(input);
    if (!city || !who) return null;

    const destinationIata = code(input.destinationIata, IATA);
    const originIata = code(input.originIata, IATA);
    const departDate = day(input.departDate);
    const asked = day(input.returnDate);
    const returnDate = departDate && asked && asked >= departDate ? asked : undefined;

    const flights = input.offers
        .map(o => ({ o, total: input.priceOf(o) }))
        .filter((x): x is { o: FlightOffer; total: number } =>
            x.total !== null && x.total > 0 && short(x.o.offerId) === x.o.offerId
            && x.o.totalDuration > 0 && x.o.segments.length > 0)
        .sort((a, b) => a.total - b.total || a.o.offerId.localeCompare(b.o.offerId))
        .slice(0, MAX_OWN)
        .flatMap(({ o, total }): OwnFlight[] => {
            // The outbound flight, as the page's own card describes a round trip.
            const [{ index, segments: outbound }] = groupSegmentsBySlice(o.segments);
            const first = outbound[0];
            const carrier = short(first.airlineName) ?? short(first.airline);
            const departAt = short(first.departure.time);
            if (!carrier || !departAt) return [];
            const arriveAt = short(outbound[outbound.length - 1].arrival?.time);
            const airlineCode = short(first.airline);
            const flightNumber = short(first.flightNumber);
            return [{
                offerId: o.offerId,
                carrier,
                total,
                stops: int(outbound.length - 1, 0, 5),
                durationMinutes: Math.max(1, Math.round(o.sliceDurations?.[index] || o.totalDuration)),
                departAt,
                ...(arriveAt ? { arriveAt } : {}),
                ...(airlineCode ? { airlineCode } : {}),
                ...(flightNumber ? { flightNumber } : {}),
            }];
        });

    return {
        surface: 'flight_search',
        trip: {
            destination: { city, ...(destinationIata ? { iata: destinationIata } : {}) },
            ...(originIata ? { origin: { iata: originIata } } : {}),
            ...(departDate ? { departDate } : {}),
            ...(returnDate ? { returnDate } : {}),
            // A round trip is also a stay: its dates let a partner hotel search open on them.
            ...(returnDate ? stay(departDate, returnDate) : {}),
            ...who,
        },
        ...(flights.length ? { ownResults: { flights } } : {}),
    };
}

// ── The strip on the search pages ────────────────────────────────────────────

/**
 * A search page's strip request: its price comparison request, every kind wanted, six picks. The
 * same trip and own results otherwise, so the two sections always describe the same search.
 */
export function searchStripRequest(compare: CompareRequest | null): RecommendationsRequest | null {
    return compare && { ...compare, limit: SEARCH_LIMIT };
}

// ── Property ─────────────────────────────────────────────────────────────────

/**
 * `countryCode` is the hotel's country when the page has it as a two-letter code (a country name
 * is left out): partners such as Traveloka's eSIM search look products up by country.
 */
export function propertyRequest(input: Party & {
    city: string | null | undefined;
    countryCode?: string | null;
    checkIn: string;
    checkOut: string;
}): RecommendationsRequest | null {
    const city = short(input.city);
    const who = party(input);
    if (!city || !who) return null;
    const countryCode = code(input.countryCode, COUNTRY);
    return {
        surface: 'property',
        trip: {
            destination: { city, ...(countryCode ? { countryCode } : {}) },
            ...stay(input.checkIn, input.checkOut),
            ...who,
        },
        want: PROPERTY_WANTS,
        limit: PROPERTY_LIMIT,
    };
}

