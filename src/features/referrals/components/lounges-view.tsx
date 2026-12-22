'use client';

import React, { useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { useQueryClient } from '@tanstack/react-query';
import { ChevronLeft, Sofa } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { LandingHeader } from '@/features/landing/components/landing-header';
import { FlatGround } from '@/shared/components/common/FlatGround';
import { StateScreen, stateActionClass, stateSecondaryClass } from '@/shared/components/StateScreen';
import { Skeleton } from '@/shared/components/ui/skeleton';
import { cn } from '@/shared/lib/cn';
import type { LoungeKind } from '../api/lounges.api';
import { useLoungePrices } from '../hooks/useLoungePrices';
import { useLounges, type LoungeGroup } from '../hooks/useLounges';
import { arrangeLounges, loungeKinds, loungePriceScale, loungeTerminals, type LoungeSort, type ShownLounge } from '../lib/lounge-filters';
import { hasOtherKinds } from '../lib/lounge-kinds';
import type { LoungesTrip } from '../lib/lounges-page';
import { REFERRAL_PARTNERS } from '../lib/partners';
import { LeadLoungeCard, LoungeCard, PickedLoungeBar } from './lounge-page-cards';
import { LoungeFilterChips, LoungeFilterSidebar, type LoungePageFiltersProps } from './lounge-page-filters';

/** Two cards across on a phone; from `md`, as many 280px ones as fit. */
const GRID = 'grid grid-cols-2 gap-3 md:grid-cols-[repeat(auto-fill,minmax(280px,1fr))] md:gap-5';

/**
 * `/flights/lounges`: one airport's lounges, and its spas, sleep pods, dining and activities, to sort,
 * filter and pick from, opened from "Airport lounges" under the flight results. Drawn from "A · Photo
 * grid" on the lounge offers canvas.
 *
 * It says only what is known. LoungePair gives no amenities and no opening hours, so a card says how
 * to get to the lounge instead; and a search does not know which terminal the flight leaves from, so
 * the page asks the traveller to check rather than telling them. Prices are "from", for one adult,
 * and nothing is bought here: picking a lounge puts it in the bar at the foot, and Continue opens it
 * on LoungePair.
 *
 * On My Bookings' and Golf's ground, bar and measure.
 */
export function LoungesView({ trip }: { trip: LoungesTrip }) {
    const t = useTranslations('flights.lounges.page');
    const tAll = useTranslations();
    const locale = useLocale();
    const queryClient = useQueryClient();
    const state = useLounges([trip.airport], trip.route);
    const group = state.status === 'ready' ? state.groups[0] : null;
    const more = group !== null && hasOtherKinds(group.lounges);

    const airport = group?.city ? `${group.city} (${group.airport})` : trip.airport.code;
    const date = trip.date && new Intl.DateTimeFormat(locale, {
        weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC',
    }).format(new Date(trip.date));
    const when = [
        date && t(trip.airport.leg === 'return' ? 'homeOn' : 'outOn', { date }),
        t('travellers', { count: trip.travellers }),
    ].filter(Boolean).join(' · ');

    return (
        <div className="flex min-h-screen flex-col">
            <FlatGround />
            <LandingHeader tone="default" />
            <main className="mx-auto flex w-full max-w-[1240px] flex-1 flex-col gap-5 px-4 pt-2 pb-5 sm:px-6 md:gap-6 md:pt-4 md:pb-10">
                <div className="flex items-center gap-3 md:gap-4">
                    <Link
                        href={trip.backHref}
                        aria-label={t('backToFlights')}
                        className="flex size-11 shrink-0 items-center justify-center rounded-full bg-white text-slate-700 shadow-sm transition-colors outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-blue-500 dark:bg-slate-800 dark:text-white dark:hover:bg-slate-700"
                    >
                        <ChevronLeft size={20} aria-hidden />
                    </Link>
                    <div className="min-w-0 flex-1">
                        <h1 className="text-xl leading-tight font-bold text-slate-900 md:text-2xl dark:text-slate-50">
                            <span className="max-md:hidden">{t(more ? 'titleInMore' : 'titleIn', { airport })}</span>
                            <span className="md:hidden">{t(more ? 'titleInShortMore' : 'titleInShort', { airport })}</span>
                        </h1>
                        <p className="mt-0.5 text-[13px] text-slate-500 md:mt-1 md:text-sm dark:text-slate-400">{when}</p>
                    </div>
                </div>

                {group && <Lounges group={group} adults={trip.adults} />}
                {state.status === 'loading' && <LoungesSkeleton />}
                {state.status === 'hidden' && (
                    <StateScreen
                        icon={Sofa}
                        title={t('noneTitle')}
                        lines={[t('noneBody')]}
                        className="rounded-[20px]"
                        actions={
                            <>
                                <button
                                    type="button"
                                    className={stateActionClass}
                                    onClick={() => void queryClient.resetQueries({ queryKey: ['lounges'] })}
                                >
                                    {tAll('flights.results.tryAgain')}
                                </button>
                                <Link href={trip.backHref} className={stateSecondaryClass}>{t('backToFlights')}</Link>
                            </>
                        }
                    />
                )}
            </main>
        </div>
    );
}

/** The filters, the cards they leave, and the bar with the one picked. */
function Lounges({ group, adults }: { group: LoungeGroup; adults: number }) {
    const t = useTranslations('flights.lounges.page');
    const tAll = useTranslations();
    const { shown, format } = useLoungePrices();
    const [sort, setSort] = useState<LoungeSort>('price');
    const [kinds, setKinds] = useState<LoungeKind[]>([]);
    const [terminals, setTerminals] = useState<string[]>([]);
    // With its currency: a limit set in dollars means nothing once the page prints pesos.
    const [limit, setLimit] = useState<{ amount: number; currency: string } | null>(null);
    const [pickedId, setPickedId] = useState<string | null>(null);

    // An airport's lounges come in one currency (api-v2 asks LoungePair for USD), so they are shown in one.
    const currency = group.lounges.map(shown).find(Boolean)?.currency ?? 'USD';
    const lounges = group.lounges.map((lounge): ShownLounge => ({ lounge, amount: shown(lounge)?.amount ?? null }));
    const scale = loungePriceScale(lounges);
    const upTo = limit?.currency === currency ? limit.amount : null;

    const found = arrangeLounges(lounges, { sort, kinds, terminals, upTo });
    // The cheapest of those left, whatever order they are shown in: `lounges` come cheapest first.
    const lead = lounges.find(l => l.amount !== null && found.includes(l)) ?? null;
    const rest = found.filter(l => l !== lead);
    // What was picked stays picked behind a filter; until something is, it is the airport's cheapest.
    const picked = lounges.find(l => l.lounge.id === pickedId) ?? lounges[0];

    const cardFor = (l: ShownLounge) => ({
        lounge: l.lounge,
        price: l.amount === null ? null : format(l.amount, currency),
        picked: l === picked,
        onPick: () => setPickedId(l.lounge.id),
    });
    const filters: LoungePageFiltersProps = {
        sort,
        onSort: setSort,
        kindOptions: loungeKinds(lounges),
        kinds,
        onKind: kind => setKinds(now => (now.includes(kind) ? now.filter(x => x !== kind) : [...now, kind])),
        options: loungeTerminals(lounges),
        terminals,
        onTerminal: terminal => setTerminals(now => (now.includes(terminal) ? now.filter(x => x !== terminal) : [...now, terminal])),
        limit: scale && {
            ...scale,
            value: upTo ?? scale.high,
            format: amount => format(amount, currency),
            onChange: amount => setLimit(amount >= scale.high ? null : { amount, currency }),
        },
    };
    const filterable = filters.kindOptions.length > 1 || filters.options.length > 1 || filters.limit !== null;
    const clearFilters = () => {
        setKinds([]);
        setTerminals([]);
        setLimit(null);
    };

    return (
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:gap-6">
            {filterable && <LoungeFilterSidebar {...filters} />}
            {filterable && <LoungeFilterChips {...filters} />}

            <section aria-label={tAll('flights.lounges.title')} className="flex min-w-0 flex-1 flex-col gap-4 md:gap-5">
                <div className="flex flex-wrap justify-between gap-x-6 gap-y-1 text-[13px] text-slate-500 md:text-sm dark:text-slate-400">
                    <p role="status">{t(hasOtherKinds(group.lounges) ? 'foundMore' : 'found', { count: found.length })}</p>
                    <p>{tAll('flights.lounges.disclaimer', { partner: REFERRAL_PARTNERS.loungepair.name })}</p>
                    {/* On a phone the lead card has no room for it. */}
                    <p className="md:hidden">{t('terminalTip')}</p>
                </div>

                {found.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-16 text-center dark:border-white/10 dark:bg-slate-900">
                        <h2 className="font-medium text-slate-900 dark:text-white">{t('noMatch')}</h2>
                        <button
                            type="button"
                            onClick={clearFilters}
                            className="mt-2 min-h-11 px-3 text-sm text-slate-600 underline underline-offset-2 dark:text-slate-300"
                        >
                            {tAll('flights.results.clearFilters')}
                        </button>
                    </div>
                ) : (
                    <div className={GRID}>
                        {lead && (
                            <LeadLoungeCard
                                {...cardFor(lead)}
                                label={terminals.length > 0 && lead.lounge.terminal
                                    ? t('leadTerminal', { terminal: lead.lounge.terminal })
                                    : t('leadAirport')}
                            />
                        )}
                        {rest.map(l => <LoungeCard key={l.lounge.id} {...cardFor(l)} />)}
                    </div>
                )}

                <PickedLoungeBar
                    group={group}
                    lounge={picked.lounge}
                    position={lounges.indexOf(picked) + 1}
                    total={picked.amount === null ? null : format(picked.amount * adults, currency)}
                    adults={adults}
                />
            </section>
        </div>
    );
}

/** The page's shape while api-v2 answers. */
function LoungesSkeleton() {
    return (
        <div aria-hidden className="flex flex-col gap-5 lg:flex-row lg:items-start lg:gap-6">
            <Skeleton className="h-11 w-full rounded-full lg:h-[480px] lg:w-[260px] lg:shrink-0 lg:rounded-[20px]" />
            <div className={cn(GRID, 'min-w-0 flex-1')}>
                <Skeleton className="col-span-full h-[300px] rounded-2xl md:h-[236px]" />
                {Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-[210px] rounded-2xl md:h-[320px]" />)}
            </div>
        </div>
    );
}
