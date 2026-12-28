'use client';

import { useEffect, useState } from 'react';
import { ArrowRight, BedDouble, PlaneTakeoff, type LucideIcon } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { useSearchStore } from '@/shared/stores/search.store';
import { autocompleteDestinations, type DestinationSuggestion } from '@/features/search/api/destinations.api';
import { POPULAR_AIRPORTS, homeAirport } from '@/features/search/lib/popular-airports';

/** `YYYY-MM-DD` plus whole days, counted in UTC so neither end moves with the browser's zone. */
export function plusDays(day: string, days: number): string {
    const d = new Date(`${day}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
}

/** "Phuket (HKT)" → "HKT". */
const codeOf = (title: string) => /\(([A-Z]{3})\)$/.exec(title)?.[1];

/**
 * The hotel search for a round: in the course's city, from the night before the tee time to the day
 * after it, for the party in one room. Without a day the results page picks the dates, as it does for
 * a landing search without them.
 */
export function golfHotelHref(city: string, date: string | undefined, players: number): string {
    const params = new URLSearchParams({ destination: city });
    if (date) {
        params.set('checkIn', plusDays(date, -1));
        params.set('checkOut', plusDays(date, 1));
    }
    params.set('adults', String(Math.max(1, players)));
    params.set('children', '0');
    params.set('rooms', '1');
    return `/search?${params.toString()}`;
}

/** The round-trip flight search from the visitor's airport to the course's, arriving the day before. */
export function golfFlightHref(origin: string, destination: string, date: string | undefined, players: number): string {
    const params = new URLSearchParams({ origin, destination });
    if (date) {
        params.set('depart', plusDays(date, -1));
        params.set('return', plusDays(date, 1));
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

function TripCard({ href, icon: Icon, title, line }: { href: string; icon: LucideIcon; title: string; line: string }) {
    return (
        <Link
            href={href}
            className="flex items-center gap-3.5 rounded-2xl border border-slate-200 bg-white px-4 py-3.5 transition-colors hover:border-blue-400 dark:border-white/10 dark:bg-slate-900 dark:hover:border-blue-400"
        >
            <span aria-hidden className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-300">
                <Icon size={17} />
            </span>
            <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-slate-900 dark:text-slate-50">{title}</span>
                <span className="mt-0.5 block text-xs text-slate-500 dark:text-slate-400">{line}</span>
            </span>
            <ArrowRight size={16} aria-hidden className="shrink-0 text-slate-400" />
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
 */
export function GolfTripExtras({ city, country, date, players }: {
    city:    string;
    country: string;
    /** The tee time's day, on the course's clock, when one is chosen. */
    date?:   string;
    players: number;
}) {
    const t = useTranslations('golf.trip');
    const locale = useLocale();
    const lastOrigin = useSearchStore((s) => s.flightState.flights[0]?.origin ?? null);
    const origin: { title: string; subtitle?: string; countryCode?: string } = lastOrigin?.title ? lastOrigin : homeAirport(locale);
    const [airport, setAirport] = useState<DestinationSuggestion | null>(null);

    useEffect(() => {
        if (!city) return;
        const ctl = new AbortController();
        autocompleteDestinations(city, 'flights', undefined, ctl.signal).then((found) => {
            setAirport(found?.find((a) => a.type === 'airport' && (codeOf(a.title) || a.code)) ?? null);
        });
        return () => ctl.abort();
    }, [city]);

    // Airport suggestions name their country only in their subtitle ("… · Thailand"), and a remembered
    // origin may name it nowhere; a popular airport's own entry does. Where the origin's country cannot
    // be told, the flight is offered.
    const originCode = codeOf(origin.title);
    const originCountry = countryOf(origin) ?? countryOf(POPULAR_AIRPORTS.find((a) => a.code === originCode));
    const sameCountry = !!originCountry && [country, airport ? countryOf(airport) : null]
        .some((c) => !!c && c.trim().toLowerCase() === originCountry.toLowerCase());
    const sameAirport = !!airport && (codeOf(airport.title) ?? airport.code) === originCode;
    const flight = airport && !sameCountry && !sameAirport ? airport : null;

    const dates = date
        ? new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric', timeZone: 'UTC' })
            .formatRange(new Date(`${plusDays(date, -1)}T00:00:00Z`), new Date(`${plusDays(date, 1)}T00:00:00Z`))
        : null;
    const originCity = origin.title.replace(/\s*\([A-Z]{3}\)$/, '');

    if (!city) return null;
    return (
        <section aria-labelledby="golf-trip-title">
            <h2 id="golf-trip-title" className="mb-3 text-base font-semibold text-slate-900 dark:text-slate-50">{t('title')}</h2>
            <div className="grid gap-3 sm:grid-cols-2">
                <TripCard
                    href={golfHotelHref(city, date, players)}
                    icon={BedDouble}
                    title={t('hotel', { city })}
                    line={dates ? t('hotelDates', { dates }) : t('hotelLine')}
                />
                {flight && (
                    <TripCard
                        href={golfFlightHref(origin.title, flight.title, date, players)}
                        icon={PlaneTakeoff}
                        title={t('flight', { airport: flight.title })}
                        line={dates ? t('flightDates', { origin: originCity, dates }) : t('flightLine', { origin: originCity })}
                    />
                )}
            </div>
        </section>
    );
}
