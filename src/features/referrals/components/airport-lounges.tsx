'use client';

import React, { useId } from 'react';
import Image from 'next/image';
import { useLocale, useTranslations } from 'next-intl';
import { ChevronRight, Sofa } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import type { Locale } from '@/i18n/routing';
import { cn } from '@/shared/lib/cn';
import type { Lounge } from '../api/lounges.api';
import type { ReferralFlightsQuery } from '../api/referral-flights.api';
import { useLoungePrices } from '../hooks/useLoungePrices';
import { useLounges, type LoungeGroup } from '../hooks/useLounges';
import { trackLoungeClicked, type LoungeClicked } from '../lib/analytics';
import { isInTerminal } from '../lib/booked-lounges';
import { loungeAirports } from '../lib/loungepair';
import { loungesPageHref } from '../lib/lounges-page';
import { REFERRAL_PARTNERS, partnerRedirectHref } from '../lib/partners';

const PARTNER = 'loungepair' as const;

/**
 * "Airport lounges": LoungePair's lounges at the airports the searched trip leaves from, under the
 * flight results and the "Recommended Referrals", and outside both: their sorting, filters and
 * "Show more" never reach it. Every lounge api-v2 answers with is there, cheapest first: square
 * photo cards, the "From" price and the terminal over the foot of the photo. The design leaves the
 * lounge's name off the card: screen readers hear it first, and a pointer that rests on the card
 * shows it. An airport with more than one has a page to compare them on, by name, terminal and price
 * (lounges-view.tsx), which `search`, the flight search's own query, opens and comes back from.
 *
 * Every link opens our "Taking you to LoungePair…" page in a new tab, which adds the brand's tag
 * LoungePair credits (partner-redirect.tsx). Nothing is drawn while api-v2 answers, when no
 * airport has lounges, or when it fails: the section sits below the fold, so it has no skeleton
 * to jump around, and it is never something the traveller came for.
 */
export function AirportLounges({ query, search, className }: {
    query: ReferralFlightsQuery | null;
    search?: string;
    className?: string;
}) {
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
                {state.groups.map(group => <AirportGroup key={group.airport} group={group} search={search} placement="flight_results" />)}
            </div>
        </section>
    );
}

/**
 * One airport: which way the traveller leaves it, and its lounges, cheapest first. On a booked trip
 * `terminal` is where the flight leaves from: it is said, and the lounges there come before the rest.
 */
export function AirportGroup({ group, search, terminal, placement }: {
    group: LoungeGroup;
    search?: string;
    terminal?: string | null;
    placement: LoungeClicked['placement'];
}) {
    const t = useTranslations('flights.lounges');
    const tAll = useTranslations();
    const locale = useLocale() as Locale;
    const { shown, format } = useLoungePrices();

    const where = group.city ? `${group.city} (${group.airport})` : group.airport;
    const newTab = <span className="sr-only">{' '}{tAll('flights.referrals.opensNewTab')}</span>;

    const fromPrice = (lounge: Lounge): string | null => {
        const price = shown(lounge);
        return price && t('fromPrice', { price: format(price.amount, price.currency) });
    };

    const reportClick = (lounge: Lounge, position: number) => () => trackLoungeClicked({
        partner: PARTNER,
        placement,
        airport: group.airport,
        leg: group.leg,
        kind: lounge.kind,
        loungeId: lounge.id,
        position,
        price: lounge.price?.amount ?? null,
        currency: lounge.price?.currency ?? null,
    });

    // Each with its place among the airport's lounges by price, which the click reports.
    const ranked = group.lounges.map((lounge, i) => ({ lounge, position: i + 1 }));
    const near = terminal ? ranked.filter(({ lounge }) => isInTerminal(lounge.terminal, terminal)) : [];
    const cards = [...near, ...ranked.filter(r => !near.includes(r))];
    const nearFirst = near.length > 0 && near.length < cards.length;

    return (
        // The cards go by the column's width, not the window's: the flight confirmation's is narrower.
        <div className="@container">
            <div className="mb-2 flex items-center justify-between gap-4">
                <h3 className="text-[13px] font-semibold text-slate-700 md:text-sm dark:text-white/80">
                    {t(group.leg === 'outbound' ? 'flyingOut' : 'flyingHome', { airport: where })}
                </h3>
                {search && group.lounges.length > 1 && (
                    <Link
                        href={loungesPageHref(search, group.airport)}
                        aria-label={t('compareAt', { airport: where })}
                        className="-my-3 flex min-h-11 shrink-0 items-center gap-0.5 rounded-lg text-[13px] font-semibold text-blue-600 underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-blue-500 md:text-sm dark:text-blue-400"
                    >
                        {t('compare')}
                        <ChevronRight aria-hidden className="size-4" />
                    </Link>
                )}
            </div>
            {terminal && (
                <p className="-mt-1 mb-2.5 text-[13px] text-slate-500 dark:text-slate-400">
                    {t(nearFirst ? 'leavesFromFirst' : 'leavesFrom', { terminal: tAll('flights.itinerary.terminal', { terminal }) })}
                </p>
            )}
            <ul className="grid grid-cols-2 gap-3 @md:grid-cols-3 @xl:grid-cols-4">
                {cards.map(({ lounge, position }) => {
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
                                onClick={reportClick(lounge, position)}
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
                                    {/* A name may be cut short, a price never is: it is set smaller in a narrow column, and wraps. */}
                                    <span className={cn('block text-[13px] leading-tight font-bold @2xs:text-[15px] @xl:text-base', !price && 'truncate')}>
                                        {price ?? lounge.name}
                                    </span>
                                    {spot && <span className="mt-0.5 block truncate text-xs text-white/85">{spot}</span>}
                                </span>
                                {newTab}
                            </a>
                        </li>
                    );
                })}
            </ul>
        </div>
    );
}
