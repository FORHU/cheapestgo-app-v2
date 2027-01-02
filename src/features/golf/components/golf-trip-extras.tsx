'use client';

import { useEffect, useState } from 'react';
import { ArrowRight, BedDouble, PlaneTakeoff, type LucideIcon } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { useSearchStore } from '@/shared/stores/search.store';
import { autocompleteDestinations, type DestinationSuggestion } from '@/features/search/api/destinations.api';
import { POPULAR_AIRPORTS, homeAirport } from '@/features/search/lib/popular-airports';
import { env } from '@/shared/lib/env';
import { countryCodeOf, useHotelStay, type HotelStay } from '@/features/golf/lib/hotel-stay';
import { airportTitle, tripPlace } from '@/features/golf/lib/trip-place';
import { PhotoCredit } from '@/shared/components/photos/photo-credit';
import { buttonVariants } from '@/shared/components/ui/button';
import { cn } from '@/shared/lib/cn';

/** A plane's wing over the clouds: true of any flight, so it stands in where the airport has no photo. */
export const FLIGHT_FALLBACK_PHOTO = '/images/hero/wing-bg-960.webp';

/**
 * A real photo of a named place, found by api-v2 through Google Places (Wikipedia where Google has
 * none) and served from our own host. A miss answers 404, so the card moves to its next photo rather
 * than show a grey placeholder as if it were the place.
 */
export function placePhotoUrl(query: string): string {
    return `${env.NEXT_PUBLIC_API_URL}/photos/destination?q=${encodeURIComponent(query)}&fallback=404`;
}

/** The hotel card's photos, best first: a hotel in the course's own city, then the course itself. */
export function hotelPhotos(city: string, country: string, coursePhoto?: string | null): string[] {
    return [placePhotoUrl(`hotel in ${[city, country].filter(Boolean).join(', ')}`), coursePhoto]
        .filter((p): p is string => !!p);
}

/** The flight card's photos: the arrival airport itself, by its name where we know it, then a wing. */
export function flightPhotos(airportName: string | undefined, city: string, country: string): string[] {
    const place = airportName || `${city} airport`;
    return [placePhotoUrl([place, country].filter(Boolean).join(', ')), FLIGHT_FALLBACK_PHOTO];
}

/** "Clark International Airport · Philippines" → "Clark International Airport". */
const airportNameOf = (a: { subtitle?: string }) => a.subtitle?.split(' · ')[0]?.trim() || undefined;

/**
 * The first of the photos that loads, else none. Plain <img>: these come from api-v2 and fail by
 * design when a place has no photo, which next/image's optimiser would turn into a broken frame.
 */
function PhotoChain({ photos }: { photos: string[] }) {
    const [at, setAt] = useState(0);
    useEffect(() => setAt(0), [photos.join('|')]); // eslint-disable-line react-hooks/exhaustive-deps
    const src = photos[at];
    if (!src) return null;
    return (
        <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
                src={src}
                alt=""
                loading="lazy"
                onError={() => setAt((i) => i + 1)}
                className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
            />
            {/* Who took it, as Google's terms ask for a Places photo; nothing for our own. */}
            <PhotoCredit src={src} className="top-2 right-2 bottom-auto" />
        </>
    );
}

/** `YYYY-MM-DD` plus whole days, counted in UTC so neither end moves with the browser's zone. */
export function plusDays(day: string, days: number): string {
    const d = new Date(`${day}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
}

/** Today as `YYYY-MM-DD`, in the visitor's own zone. */
export function todayIso(now: Date = new Date()): string {
    return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

/**
 * The trip around a round: arrive the day before and leave the day after. A round today or tomorrow
 * starts the trip today instead, since a search for a day already gone finds nothing to book.
 */
export function tripDates(date: string, today: string = todayIso()): { from: string; to: string } {
    const before = plusDays(date, -1);
    return { from: before < today ? (date < today ? today : date) : before, to: plusDays(date, 1) };
}

/** "Phuket (HKT)" → "HKT". */
const codeOf = (title: string) => /\(([A-Z]{3})\)$/.exec(title)?.[1];

/**
 * The hotel search for a round: in the course's city, from the night before the tee time to the day
 * after it, for the party in one room. Without a day the results page picks the dates, as it does for
 * a landing search without them.
 */
export function golfHotelHref(city: string, date: string | undefined, players: number, countryCode?: string | null, today?: string): string {
    const params = new URLSearchParams({ destination: city });
    if (countryCode) params.set('countryCode', countryCode);
    if (date) {
        const { from, to } = tripDates(date, today);
        params.set('checkIn', from);
        params.set('checkOut', to);
    }
    params.set('adults', String(Math.max(1, players)));
    params.set('children', '0');
    params.set('rooms', '1');
    return `/search?${params.toString()}`;
}

/** The round-trip flight search from the visitor's airport to the course's, arriving the day before. */
export function golfFlightHref(origin: string, destination: string, date: string | undefined, players: number, today?: string): string {
    const params = new URLSearchParams({ origin, destination });
    if (date) {
        const { from, to } = tripDates(date, today);
        params.set('depart', from);
        params.set('return', to);
    }
    params.set('tripType', 'round-trip');
    params.set('cabin', 'economy');
    params.set('adults', String(Math.max(1, players)));
    params.set('children', '0');
    params.set('infants', '0');
    return `/flights/search?${params.toString()}`;
}

/** A place's country by name: from its code where it has one, else the last part of its subtitle. */
function countryOf(p: { countryCode?: string; subtitle?: string } | undefined): string | null {
    if (!p) return null;
    if (p.countryCode) {
        try { return new Intl.DisplayNames(['en'], { type: 'region' }).of(p.countryCode) ?? null; } catch { /* fall through */ }
    }
    const last = p.subtitle?.split(' · ').pop()?.trim();
    return last || null;
}

function TripCard({ href, icon: Icon, photos, title, line, cta }: {
    href: string; icon: LucideIcon; photos: string[]; title: string; line: string; cta: string;
}) {
    return (
        <Link
            href={href}
            className="group flex flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-md transition hover:-translate-y-0.5 hover:border-blue-400 hover:shadow-xl dark:border-white/10 dark:bg-slate-900 dark:hover:border-blue-400"
        >
            <span className="relative block h-48 w-full overflow-hidden bg-gradient-to-br from-blue-600 to-cyan-500 sm:h-56">
                <PhotoChain photos={photos} />
                <span aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
                <span aria-hidden className="absolute left-4 top-4 flex h-10 w-10 items-center justify-center rounded-full bg-white/95 text-blue-600 shadow-md">
                    <Icon size={20} />
                </span>
                <span className="absolute inset-x-5 bottom-4 block text-xl font-extrabold leading-tight text-white drop-shadow-md sm:text-2xl">{title}</span>
            </span>
            <span className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:gap-4">
                <span className="min-w-0 flex-1 text-base font-medium text-slate-800 dark:text-slate-100">{line}</span>
                {/* The site's own button, drawn as a span: the whole card is the link. */}
                <span className={cn(buttonVariants({ variant: 'brand' }), 'w-full shrink-0 group-hover:brightness-110 sm:w-auto')}>
                    {cta}
                    <ArrowRight size={16} aria-hidden />
                </span>
            </span>
        </Link>
    );
}

/**
 * The rest of a golf trip, beside the tee time: a hotel near the course for the night before and after
 * the round, and, for a golfer who would fly there, flights to the course's airport. The flight's other
 * end is the airport the visitor last searched from, else the one for the page's language (as the
 * landing search starts from it); its card shows only when the course's city has an airport we can
 * search, in another country, so nobody is offered a flight across town. The other way round of the
 * flight receipt's "next steps", which offer a hotel and a tee time where a flight lands.
 *
 * Where the course's town or address names an area we know (`trip-place.ts`), the flight goes to that
 * area's airport (Singapore and the ferry for Bintan) and the hotel search tries its main town last,
 * and searches that town even where our catalogue holds nothing near the course; this is how a partner's course with a
 * small town, a province or no town at all still gets both. A partner's course in no area we know is
 * offered no flight, rather than whatever airport its town's name happens to find.
 */
export function GolfTripExtras({ city, country, address, date, players, photo, partner = false }: {
    city:    string;
    country: string;
    /** A partner's course (Deemples): its airport comes only from an area we know. */
    partner?: boolean;
    /** The course's address: its later parts are where to look for hotels when its own town has none. */
    address?: string | null;
    /** The course's cover photo, for the hotel card where the city has none of its own. */
    photo?:  string | null;
    /** The tee time's day, on the course's clock, when one is chosen. */
    date?:   string;
    players: number;
}) {
    const t = useTranslations('golf.trip');
    const locale = useLocale();
    const lastOrigin = useSearchStore((s) => s.flightState.flights[0]?.origin ?? null);
    const origin: { title: string; subtitle?: string; countryCode?: string } = lastOrigin?.title ? lastOrigin : homeAirport(locale);
    const place = tripPlace({ city, country, address });
    // The country the course is really in: Deemples files Batam's courses under Malaysia.
    const where = place?.country ?? country;
    const known = place?.airport ?? null;
    const [found, setFound] = useState<DestinationSuggestion | null>(null);
    const airport: DestinationSuggestion | null = known
        ? { type: 'airport', title: airportTitle(known), subtitle: known.name, code: known.code, countryCode: known.countryCode }
        : found;
    // Where we hold hotels near the course. Where we hold none (the test sites' small catalogue), the
    // card still searches the area's main town, so the trip always offers a place to stay.
    const looked = useHotelStay(city, where, address, place?.stay);
    const fallbackCity = (place?.stay ?? city).trim();
    const stay: HotelStay | null | undefined = looked === null && fallbackCity
        ? { city: fallbackCity, countryCode: place?.countryCode ?? countryCodeOf(where), nearby: fallbackCity.toLowerCase() !== city.trim().toLowerCase() }
        : looked;

    // Only where no known area settles it, and never for a partner's course: its town's name alone
    // can find the wrong airport.
    const lookUp = !place && !partner && !!city;
    useEffect(() => {
        if (!lookUp) return;
        const ctl = new AbortController();
        autocompleteDestinations(city, 'flights', undefined, ctl.signal).then((hits) => {
            setFound(hits?.find((a) => a.type === 'airport' && (codeOf(a.title) || a.code)) ?? null);
        });
        return () => ctl.abort();
    }, [city, lookUp]);

    // Airport suggestions name their country only in their subtitle ("… · Thailand"), and a remembered
    // origin may name it nowhere; a popular airport's own entry does. Where the origin's country cannot
    // be told, the flight is offered.
    const originCode = codeOf(origin.title);
    const originCountry = countryOf(origin) ?? countryOf(POPULAR_AIRPORTS.find((a) => a.code === originCode));
    const sameCountry = !!originCountry && [where, airport ? countryOf(airport) : null]
        .some((c) => !!c && c.trim().toLowerCase() === originCountry.toLowerCase());
    const sameAirport = !!airport && (codeOf(airport.title) ?? airport.code) === originCode;
    const flight = airport && !sameCountry && !sameAirport ? airport : null;

    const trip = date ? tripDates(date) : null;
    const dates = trip
        ? new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric', timeZone: 'UTC' })
            .formatRange(new Date(`${trip.from}T00:00:00Z`), new Date(`${trip.to}T00:00:00Z`))
        : null;
    const originCity = origin.title.replace(/\s*\([A-Z]{3}\)$/, '');

    // Nothing to offer at all: no heading over an empty row. While the hotel is being looked up, its
    // card holds its place, so the flight card does not jump when it arrives.
    if (stay === null && !flight) return null;
    if (stay === undefined && !flight && !fallbackCity) return null;
    return (
        <section aria-labelledby="golf-trip-title">
            <h2 id="golf-trip-title" className="text-xl font-bold text-slate-900 dark:text-slate-50 sm:text-2xl">{t('title')}</h2>
            <p className="mb-4 mt-1 text-base text-slate-600 dark:text-slate-300">{t('lead')}</p>
            <div className="grid gap-4 sm:grid-cols-2">
                {stay === undefined && (
                    <span aria-hidden data-testid="golf-trip-hotel-loading" className="block h-[19.5rem] animate-pulse rounded-3xl bg-slate-200/70 dark:bg-white/5 sm:h-[18.75rem]" />
                )}
                {stay && (
                    <TripCard
                        href={golfHotelHref(stay.city, date, players, stay.countryCode)}
                        icon={BedDouble}
                        photos={hotelPhotos(stay.city, where, stay.nearby ? null : photo)}
                        cta={t('hotelCta')}
                        title={stay.nearby ? t('hotelNearby', { city: stay.city }) : t('hotel', { city: stay.city })}
                        line={dates ? t('hotelDates', { dates }) : t('hotelLine')}
                    />
                )}
                {flight && (
                    <TripCard
                        href={golfFlightHref(origin.title, flight.title, date, players)}
                        icon={PlaneTakeoff}
                        photos={flightPhotos(airportNameOf(flight), city, countryOf(flight) ?? where)}
                        cta={t('flightCta')}
                        title={t('flight', { airport: flight.title })}
                        line={place?.ferry
                            ? (dates ? t('flightFerryDates', { origin: originCity, dates, town: place.town }) : t('flightFerryLine', { origin: originCity, town: place.town }))
                            : (dates ? t('flightDates', { origin: originCity, dates }) : t('flightLine', { origin: originCity }))}
                    />
                )}
            </div>
        </section>
    );
}
