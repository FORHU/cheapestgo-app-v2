'use client';

import React from 'react';
import Image from 'next/image';
import { useLocale, useTranslations } from 'next-intl';
import { ChevronRight } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import type { Locale } from '@/i18n/routing';
import { cn } from '@/shared/lib/cn';
import type { Lounge } from '../api/lounges.api';
import { useLoungePrices } from '../hooks/useLoungePrices';
import type { LoungeGroup } from '../hooks/useLounges';
import { trackLoungeClicked, type LoungeClicked } from '../lib/analytics';
import { isInTerminal } from '../lib/booked-lounges';
import { KIND_ICONS, byKind, hasOtherKinds } from '../lib/lounge-kinds';
import type { LoungeLeg } from '../lib/loungepair';
import { loungesPageHref } from '../lib/lounges-page';
import { partnerRedirectHref } from '../lib/partners';

const PARTNER = 'loungepair' as const;

/** Each part of the trip's heading. */
const HEADING: Record<LoungeLeg, 'flyingOut' | 'landingIn' | 'flyingHome'> = {
    outbound: 'flyingOut',
    arrival: 'landingIn',
    return: 'flyingHome',
};

/** The section's title, wherever it is drawn: "and more" once anything in it is not a lounge. */
export const loungesTitleKey = (groups: LoungeGroup[]): 'title' | 'titleMore' =>
    (groups.some(g => hasOtherKinds(g.lounges)) ? 'titleMore' : 'title');

/**
 * One airport, for one part of the trip, on the flight confirmation and the booking's page under My
 * Trips: its offers, a row per kind (lounges, spas, sleep pods, dining, activities), headed only when
 * there is more than one, cheapest first in each. Square photo cards, the name, the "From" price and
 * the terminal over the foot of the photo. On a booked trip `terminal` is where the flight leaves
 * from: it is said, and the offers there come before the rest in each row. Given `search`, the
 * flight search's own query, an airport the trip leaves from with more than one offer links to the
 * page that compares them (lounges-view.tsx).
 *
 * Every card opens our "Taking you to LoungePair…" page in a new tab, which adds the brand's tag
 * LoungePair credits (partner-redirect.tsx). The flight results show the lounges in each flight's
 * own terminal instead (flight-card-lounges.tsx).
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

    // Each with its place among the airport's offers by price, which the click reports.
    const ranked = group.lounges.map((lounge, i) => ({ lounge, position: i + 1 }));
    const near = terminal ? ranked.filter(({ lounge }) => isInTerminal(lounge.terminal, terminal)) : [];
    const cards = [...near, ...ranked.filter(r => !near.includes(r))];
    const nearFirst = near.length > 0 && near.length < cards.length;
    const rows = byKind(cards, card => card.lounge.kind);
    const titled = rows.length > 1;
    // Lounges for arrivals are few, and the compare page is for an airport the trip leaves from.
    const comparable = Boolean(search) && group.leg !== 'arrival' && group.lounges.length > 1;

    return (
        // The cards go by the column's width, not the window's: the flight confirmation's is narrower.
        <div className="@container">
            <div className="mb-2 flex items-center justify-between gap-4">
                <h3 className="text-[13px] font-semibold text-slate-700 md:text-sm dark:text-white/80">
                    {t(HEADING[group.leg], { airport: where })}
                </h3>
                {comparable && (
                    <Link
                        href={loungesPageHref(search!, group.airport)}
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
            <div className={cn(titled && 'space-y-4')}>
                {rows.map(row => (
                    <div key={row.kind}>
                        {titled && (
                            <h4 className="mb-1.5 text-[11px] font-semibold tracking-wide text-slate-500 uppercase md:text-xs dark:text-white/55">
                                {t(`kinds.${row.kind}`)}
                            </h4>
                        )}
                        <ul className="grid grid-cols-2 gap-3 @md:grid-cols-3 @xl:grid-cols-4">
                            {row.items.map(({ lounge, position }) => {
                                const price = fromPrice(lounge);
                                // Three lines: the name, the price, where it is. Without a price, two.
                                const spot = lounge.terminal ?? lounge.location;
                                const Icon = KIND_ICONS[lounge.kind];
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
                                                // No photo: a quiet tile with the kind's icon where the photo would be.
                                                <span aria-hidden className="absolute inset-0 flex items-start justify-center bg-linear-to-br from-slate-400 to-slate-600 pt-[22%] dark:from-slate-700 dark:to-slate-900">
                                                    <Icon className="size-10 text-white/45" />
                                                </span>
                                            )}
                                            {/* Keeps the white words legible on any photo. */}
                                            <span aria-hidden className="absolute inset-x-0 bottom-0 h-3/5 bg-linear-to-t from-black/70 via-black/25 to-transparent" />
                                            <span className="absolute inset-x-0 bottom-0 p-3 text-white">
                                                {/* A name may be cut short (the card's title has it whole), a price never is: it is set smaller in a narrow column, and wraps. */}
                                                <span className="block truncate text-[13px] leading-tight font-semibold text-white/90">{lounge.name}</span>
                                                {price && (
                                                    <span className="mt-0.5 block text-[13px] leading-tight font-bold @2xs:text-[15px] @xl:text-base">
                                                        <span className="sr-only">, </span>
                                                        {price}
                                                    </span>
                                                )}
                                                {spot && (
                                                    <span className="mt-0.5 block truncate text-xs text-white/85">
                                                        <span className="sr-only">, </span>
                                                        {spot}
                                                    </span>
                                                )}
                                            </span>
                                            {newTab}
                                        </a>
                                    </li>
                                );
                            })}
                        </ul>
                    </div>
                ))}
            </div>
        </div>
    );
}
