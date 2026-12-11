'use client';

import React, { useId } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Plane } from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import { formatCurrency } from '@/shared/lib/format';
import { useSearchStore, useUserCurrency } from '@/shared/stores/search.store';
import { destinationPhoto } from '@/shared/lib/destination-images';
import { formatDuration, formatOfferDate } from '@/features/flights/lib/flight-utils';
import type { FlightDeal, FlightDealsResponse } from '../api/flight-deals.api';
import type { RecLocale } from '../api/recommendations.api';
import { useFlightDeals } from '../hooks/useFlightDeals';
import { PartnerCardLink, ReferralCard } from './referral-card';

/** The site the fares were found on. Named in words only: its logo needs a "powered by" line. */
const BRAND = 'Aviasales';
const LOCALES: readonly RecLocale[] = ['en', 'ko', 'ja', 'zh'];
const IATA = /^[A-Z]{3}$/;
const isHttps = (url: string) => /^https:\/\//i.test(url);

/** A place as "Manila (MNL)", or its code alone when the feed gave no name of its own. */
const placeLabel = ({ iata, name }: { iata: string; name: string | null }) =>
    name && name !== iata ? `${name} (${iata})` : iata;

/**
 * One deal as a card: the destination's photo, its price, the site, the route, and the flight's
 * day, airline and length. Its button opens the fare on the site in a new tab, marked sponsored.
 * White whatever the theme, on the landing page's dark canvas.
 */
function DealCard({ deal, origin }: { deal: FlightDeal; origin: NonNullable<FlightDealsResponse['origin']> }) {
    const t = useTranslations();
    const duration = formatDuration(deal.durationMinutes ?? undefined, {
        hoursMinutes: (hours, minutes) => t('flights.durationParts.hoursMinutes', { hours, minutes }),
        minutesOnly: minutes => t('flights.durationParts.minutesOnly', { minutes }),
    });
    return (
        <ReferralCard
            tone="light"
            className="w-[228px] shrink-0 snap-start"
            imageSrc={destinationPhoto({ iata: deal.destination.iata, name: deal.destination.name })}
            sponsored
            cheapest={false}
            price={t('recommendations.compare.perTraveller', { price: formatCurrency(deal.price.amount, deal.price.currency) })}
            brand={BRAND}
            route={{ from: placeLabel(origin), to: placeLabel(deal.destination) }}
            detail={[formatOfferDate(deal.departAt), deal.airline.name, duration].filter(Boolean).join(' · ')}
            action={<PartnerCardLink url={deal.url} sponsored>{t('recommendations.cta.partner', { brand: BRAND })}</PartnerCardLink>}
        />
    );
}

/**
 * The airlines' special offers from a city, as a row of white cards on the landing page's dark
 * canvas (it is dark whatever the theme, so the heading's styles are too). Each card opens the fare
 * on Aviasales through its referral link. The prices are cached, so the row says once, under its
 * heading, that they are indicative, and once below that partner links are sponsored. Renders
 * nothing without a deal it can link to.
 */
export function FlightDealsView({ origin, deals, className }: FlightDealsResponse & { className?: string }) {
    const t = useTranslations('recommendations');
    const headingId = useId();
    const shown = deals.filter(d => isHttps(d.url));
    if (!origin || shown.length === 0) return null;

    return (
        <section aria-labelledby={headingId} className={cn('w-full', className)}>
            <div className="mb-4 flex items-start gap-2">
                <Plane aria-hidden className="mt-1 h-4 w-4 shrink-0 text-emerald-400" />
                <div>
                    <h2 id={headingId} className="text-lg font-semibold text-white">
                        {t('flightDeals.title', { city: origin.name || origin.iata })}
                    </h2>
                    <p className="text-xs text-white/60">{t('flightDeals.subtitle', { brand: BRAND })}</p>
                    {/* Said once for the row, not on each card: the fares are cached. */}
                    <p className="mt-0.5 text-[11px] text-white/45">{t('fromHint')}</p>
                </div>
            </div>
            {/* contain-inline-size: the row scrolls sideways; its cards must not widen the page. */}
            <ul className="no-scrollbar -mx-1 flex snap-x gap-3 overflow-x-auto px-1 pb-4 contain-inline-size">
                {shown.map(deal => (
                    <DealCard key={`${deal.destination.iata}-${deal.flightNumber}-${deal.departAt}`} deal={deal} origin={origin} />
                ))}
            </ul>
            <p className="mt-2 text-[11px] leading-snug text-white/45">{t('disclosure')}</p>
        </section>
    );
}

/**
 * The landing page's flight deals: in the visitor's currency and language, from where their last
 * flight search left, or else from their country's main city (api-v2 picks it). The page itself is
 * cached and the same for everyone, so the deals are asked for from the browser, after load.
 */
export function LandingFlightDeals({ className }: { className?: string }) {
    const currency = useUserCurrency();
    const locale = useLocale();
    const searched = useSearchStore(s => s.flightState.flights[0]?.origin?.code?.trim().toUpperCase());
    const answer = useFlightDeals({
        currency,
        locale: (LOCALES as readonly string[]).includes(locale) ? (locale as RecLocale) : 'en',
        ...(searched && IATA.test(searched) ? { origin: searched } : {}),
    });
    return <FlightDealsView {...answer} className={className} />;
}
