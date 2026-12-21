'use client';

import React, { useId } from 'react';
import Image from 'next/image';
import { useLocale, useTranslations } from 'next-intl';
import { ExternalLink, Sofa } from 'lucide-react';
import type { Locale } from '@/i18n/routing';
import { cn } from '@/shared/lib/cn';
import { convertForDisplay } from '@/shared/lib/currency';
import { useLiveRates } from '@/shared/lib/use-live-rates';
import { useUserCurrency } from '@/shared/stores/search.store';
import type { Lounge } from '../api/lounges.api';
import type { ReferralFlightsQuery } from '../api/referral-flights.api';
import { useLounges, type LoungeGroup } from '../hooks/useLounges';
import { trackLoungeClicked } from '../lib/analytics';
import { loungeAirports } from '../lib/loungepair';
import { REFERRAL_PARTNERS, partnerRedirectHref } from '../lib/partners';

/** Cards an airport shows before "See all": with its tile, one row of four on a wide screen. */
export const ROWS_PER_AIRPORT = 3;

const PARTNER = 'loungepair' as const;

/**
 * "Airport lounges": LoungePair's lounges at the airports the searched trip leaves from, under the
 * flight results and the "Recommended Referrals", and outside both: their sorting, filters and
 * "Show more" never reach it. Square photo cards, the "From" price and the terminal over the foot
 * of the photo, at most ROWS_PER_AIRPORT an airport, then a "See all" tile for the airport's
 * LoungePair page. The design leaves the lounge's name off the card: screen readers hear it first,
 * and a pointer that rests on the card shows it.
 *
 * Every link opens our "Taking you to LoungePair…" page in a new tab, which adds the brand's tag
 * LoungePair credits (partner-redirect.tsx). Nothing is drawn while api-v2 answers, when no
 * airport has lounges, or when it fails: the section sits below the fold, so it has no skeleton
 * to jump around, and it is never something the traveller came for.
 */
export function AirportLounges({ query, className }: { query: ReferralFlightsQuery | null; className?: string }) {
    const t = useTranslations('flights.lounges');
    const headingId = useId();
    const state = useLounges(loungeAirports(query), query && { origin: query.origin, destination: query.destination });

    if (state.status !== 'ready') return null;

    return (
        <section aria-labelledby={headingId} className={cn('w-full', className)}>
            {/* The referrals section's heading, at the same sizes. */}
            <div className="mb-4 md:mb-5">
                <h2 id={headingId} className="text-base font-bold text-slate-900 md:text-2xl dark:text-slate-50">{t('title')}</h2>
                <p className="mt-0.5 text-[11px] text-slate-500 md:text-sm dark:text-white/55">
                    {t('disclaimer', { partner: REFERRAL_PARTNERS[PARTNER].name })}
                </p>
            </div>
            <div className="space-y-6">
                {state.groups.map(group => <AirportGroup key={group.airport} group={group} />)}
            </div>
        </section>
    );
}

/** One airport: which way the traveller leaves it, its cheapest lounges, and "See all". */
function AirportGroup({ group }: { group: LoungeGroup }) {
    const t = useTranslations('flights.lounges');
    const tAll = useTranslations();
    const locale = useLocale() as Locale;
    // Prices in the currency the page prints, once the rates are live; LoungePair's until then.
    const userCurrency = useUserCurrency();
    useLiveRates();

    const where = group.city ? `${group.city} (${group.airport})` : group.airport;
    const newTab = <span className="sr-only">{' '}{tAll('flights.referrals.opensNewTab')}</span>;

    const fromPrice = (lounge: Lounge): string | null => {
        if (!lounge.price) return null;
        const shown = convertForDisplay(lounge.price.amount, lounge.price.currency, userCurrency);
        const figure = new Intl.NumberFormat(locale, {
            style: 'currency', currency: shown.currency, minimumFractionDigits: 0, maximumFractionDigits: 0,
        }).format(shown.amount);
        return t('fromPrice', { price: figure });
    };

    const reportClick = (lounge: Lounge | null, position: number | null) => () => trackLoungeClicked({
        partner: PARTNER,
        airport: group.airport,
        leg: group.leg,
        kind: lounge ? 'lounge' : 'airport',
        loungeId: lounge?.id ?? null,
        position,
        price: lounge?.price?.amount ?? null,
        currency: lounge?.price?.currency ?? null,
    });

    return (
        <div>
            <h3 className="mb-2 text-[13px] font-semibold text-slate-700 md:text-sm dark:text-white/80">
                {t(group.leg === 'outbound' ? 'flyingOut' : 'flyingHome', { airport: where })}
            </h3>
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {group.lounges.slice(0, ROWS_PER_AIRPORT).map((lounge, i) => {
                    const price = fromPrice(lounge);
                    // The design's two lines: the price over where the lounge is. Without a price
                    // the name takes the first line, so the card still says something.
                    const spot = lounge.terminal ?? lounge.location;
                    return (
                        <li key={lounge.id}>
                            <a
                                href={partnerRedirectHref(PARTNER, lounge.url, locale)}
                                target="_blank"
                                rel="sponsored noopener"
                                title={lounge.name}
                                onClick={reportClick(lounge, i + 1)}
                                className="group relative block aspect-square overflow-hidden rounded-xl bg-slate-200 outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-50 dark:bg-slate-800 dark:focus-visible:ring-offset-[#020617]"
                            >
                                {lounge.image ? (
                                    <Image
                                        src={lounge.image}
                                        alt=""
                                        fill
                                        sizes="(min-width: 1024px) 280px, (min-width: 640px) 25vw, 50vw"
                                        className="object-cover transition-transform duration-300 ease-out motion-safe:group-hover:scale-105"
                                    />
                                ) : (
                                    // No photo: a quiet tile with a sofa where the photo would be.
                                    <span aria-hidden className="absolute inset-0 flex items-start justify-center bg-linear-to-br from-slate-400 to-slate-600 pt-[22%] dark:from-slate-700 dark:to-slate-900">
                                        <Sofa className="size-10 text-white/45" />
                                    </span>
                                )}
                                {/* Keeps the white words legible on any photo. */}
                                <span aria-hidden className="absolute inset-x-0 bottom-0 h-3/5 bg-linear-to-t from-black/70 via-black/25 to-transparent" />
                                <span className="absolute inset-x-0 bottom-0 p-3 text-white">
                                    {price && <span className="sr-only">{lounge.name}, </span>}
                                    <span className="block truncate text-[15px] leading-tight font-bold md:text-base">{price ?? lounge.name}</span>
                                    {spot && <span className="mt-0.5 block truncate text-xs text-white/85">{spot}</span>}
                                </span>
                                {newTab}
                            </a>
                        </li>
                    );
                })}
                {group.lounges.length > ROWS_PER_AIRPORT && (
                    <li>
                        <a
                            href={partnerRedirectHref(PARTNER, group.airportUrl, locale)}
                            target="_blank"
                            rel="sponsored noopener"
                            onClick={reportClick(null, null)}
                            className="flex aspect-square flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-slate-300 p-3 text-center text-[13px] font-semibold text-blue-600 transition-colors outline-none hover:border-blue-400 hover:bg-blue-50/60 focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-white/15 dark:text-blue-400 dark:hover:border-blue-400/60 dark:hover:bg-white/5"
                        >
                            <span aria-hidden className="text-2xl leading-none font-bold">+{group.lounges.length - ROWS_PER_AIRPORT}</span>
                            {/* Korean breaks between words, not inside them; balanced over two lines. */}
                            <span className="inline-flex items-center gap-1 break-keep text-balance">
                                {t('seeAll', { count: group.lounges.length, code: group.airport })}
                                <ExternalLink aria-hidden className="size-3.5 shrink-0" />
                            </span>
                            {newTab}
                        </a>
                    </li>
                )}
            </ul>
        </div>
    );
}
