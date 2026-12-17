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

/** Rows an airport shows before "See all": enough to compare, not enough to push the page down. */
export const ROWS_PER_AIRPORT = 3;

const PARTNER = 'loungepair' as const;

/**
 * "Airport lounges": LoungePair's lounges at the airports the searched trip leaves from, under the
 * flight results and the "Recommended Referrals", and outside both: their sorting, filters and
 * "Show more" never reach it. Compact rows (photo, name, terminal and location, "from" price), at
 * most ROWS_PER_AIRPORT an airport, then "See all" for the airport's LoungePair page.
 *
 * Every link opens our "Taking you to LoungePair…" page in a new tab, which adds the brand's tag
 * LoungePair credits (partner-redirect.tsx). Nothing is drawn while api-v2 answers, when no
 * airport has lounges, or when it fails: the section sits below the fold, so it has no skeleton
 * to jump around, and it is never something the traveller came for.
 */
export function AirportLounges({ query, className }: { query: ReferralFlightsQuery | null; className?: string }) {
    const t = useTranslations('flights.lounges');
    const headingId = useId();
    const state = useLounges(loungeAirports(query));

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
            <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white dark:divide-white/5 dark:border-white/10 dark:bg-slate-900">
                {group.lounges.slice(0, ROWS_PER_AIRPORT).map((lounge, i) => {
                    const meta = [lounge.terminal, lounge.location].filter(Boolean).join(' · ');
                    const price = fromPrice(lounge);
                    return (
                        <li key={lounge.id}>
                            <a
                                href={partnerRedirectHref(PARTNER, lounge.url, locale)}
                                target="_blank"
                                rel="sponsored noopener"
                                onClick={reportClick(lounge, i + 1)}
                                className="flex items-center gap-3 p-3 transition-colors hover:bg-slate-50 md:p-4 dark:hover:bg-white/5"
                            >
                                <span className="relative flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-slate-100 dark:bg-white/10">
                                    {lounge.image
                                        ? <Image src={lounge.image} alt="" fill sizes="56px" className="object-cover" />
                                        : <Sofa aria-hidden className="size-6 text-slate-400 dark:text-white/40" />}
                                </span>
                                <span className="min-w-0 flex-1">
                                    <span className="block truncate text-[15px] font-semibold text-slate-900 dark:text-slate-50">{lounge.name}</span>
                                    {meta && <span className="mt-0.5 block truncate text-[12px] text-slate-500 dark:text-white/60">{meta}</span>}
                                </span>
                                {price && <span className="shrink-0 text-[13px] font-semibold text-slate-900 dark:text-slate-50">{price}</span>}
                                <ExternalLink aria-hidden className="size-4 shrink-0 text-slate-400 dark:text-white/40" />
                                {newTab}
                            </a>
                        </li>
                    );
                })}
            </ul>
            {group.lounges.length > ROWS_PER_AIRPORT && (
                <a
                    href={partnerRedirectHref(PARTNER, group.airportUrl, locale)}
                    target="_blank"
                    rel="sponsored noopener"
                    onClick={reportClick(null, null)}
                    className="mt-2 inline-flex items-center gap-1 text-sm font-medium text-blue-600 underline-offset-2 hover:underline dark:text-blue-400"
                >
                    {t('seeAll', { count: group.lounges.length, code: group.airport })}
                    <ExternalLink aria-hidden className="size-3.5" />
                    {newTab}
                </a>
            )}
        </div>
    );
}
