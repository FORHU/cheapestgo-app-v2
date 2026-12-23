'use client';

import React, { useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { useQueryClient } from '@tanstack/react-query';
import { MapPin, Sofa } from 'lucide-react';
import { Link, useRouter } from '@/i18n/navigation';
import { LandingHeader } from '@/features/landing/components/landing-header';
import { FlatGround } from '@/shared/components/common/FlatGround';
import { StateScreen, stateActionClass, stateSecondaryClass } from '@/shared/components/StateScreen';
import { Skeleton } from '@/shared/components/ui/skeleton';
import { cn } from '@/shared/lib/cn';
import type { LoungeKind } from '../api/lounges.api';
import { useLoungePrices } from '../hooks/useLoungePrices';
import { useLounges, type LoungeGroup } from '../hooks/useLounges';
import type { LoungeClicked } from '../lib/analytics';
import { arrangeLounges, loungeKinds, loungePriceScale, loungeTerminals, type LoungeSort, type ShownLounge } from '../lib/lounge-filters';
import { hasOtherKinds } from '../lib/lounge-kinds';
import type { LoungeAirport } from '../lib/loungepair';
import { loungeSearchHref, type LoungesPage } from '../lib/lounges-page';
import { REFERRAL_PARTNERS } from '../lib/partners';
import { LeadLoungeCard, LoungeCard, PickedLoungeBar } from './lounge-page-cards';
import { LoungeFilterChips, LoungeFilterSidebar, type LoungePageFiltersProps } from './lounge-page-filters';
import { LoungeSearchBar, type LoungeBarPanel } from './lounge-search-bar';

/** Two cards across on a phone; from `md`, as many 280px ones as fit. */
const GRID = 'grid grid-cols-2 gap-3 md:grid-cols-[repeat(auto-fill,minmax(280px,1fr))] md:gap-5';

/**
 * `/lounges`: one airport's lounges, and its spas, sleep pods, dining and activities, to sort,
 * filter and pick from. Drawn from "A · Photo grid" on the lounge offers canvas.
 *
 * Two ways in (`LoungesPage`): a flight card's "Compare lounges", for the airport that flight leaves
 * from, with a way back to the flights; and the Lounges tab's own search, for any airport, flying
 * out of it or just landed, for a number of people. The bar at the top changes the search either
 * way, and a change makes it a lounge search of its own.
 *
 * It says only what is known. LoungePair gives no amenities and no opening hours, so a card says how
 * to get to the lounge instead; and no search knows which terminal the traveller uses, so the page
 * asks them to check rather than telling them. Prices are "from", for one adult, and nothing is
 * bought here: picking a lounge puts it in the bar at the foot, and Continue opens it on LoungePair.
 *
 * On My Bookings' and Golf's ground, bar and measure.
 */
export function LoungesView({ page }: { page: LoungesPage }) {
    const t = useTranslations('flights.lounges.page');
    const tSearch = useTranslations('search.lounges');
    const tAll = useTranslations();
    const locale = useLocale();
    const router = useRouter();
    const queryClient = useQueryClient();
    const [panel, setPanel] = useState<LoungeBarPanel | null>(null);

    const trip = page.door === 'flight' ? page.trip : null;
    const code = page.door === 'flight' ? page.trip.airport.code : page.airport;
    const way = page.door === 'search' ? page.way : 'out';
    // From a flight, its adults: the price is an adult's, and LoungePair prices children itself.
    const people = page.door === 'flight' ? page.trip.adults : page.people;

    const asked: LoungeAirport[] = trip ? [trip.airport] : code ? [{ code, leg: way === 'in' ? 'arrival' : 'outbound' }] : [];
    const state = useLounges(asked, trip?.route ?? null);
    const group = state.status === 'ready' ? state.groups[0] : null;
    const more = group !== null && hasOtherKinds(group.lounges);

    const airportName = group?.city ? `${group.city} (${group.airport})` : null;
    const airport = airportName ?? code;
    const date = trip?.date && new Intl.DateTimeFormat(locale, {
        weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC',
    }).format(new Date(trip.date));
    const line = trip
        ? [date && t(trip.airport.leg === 'return' ? 'homeOn' : 'outOn', { date }), t('travellers', { count: trip.travellers })]
        : [tSearch(way === 'in' ? 'justLanded' : 'flyingOut'), tSearch('people', { count: people })];

    return (
        <div className="flex min-h-screen flex-col">
            <FlatGround />
            <LandingHeader tone="default" />
            <main className="mx-auto flex w-full max-w-[1240px] flex-1 flex-col gap-5 px-4 pt-2 pb-5 sm:px-6 md:gap-6 md:pt-4 md:pb-10">
                <div className="flex flex-col gap-4 md:gap-5">
                    <LoungeSearchBar
                        airport={code}
                        airportName={airportName}
                        way={way}
                        people={people}
                        backHref={trip?.backHref ?? null}
                        open={panel}
                        onOpen={setPanel}
                        onSearch={next => router.push(loungeSearchHref(next))}
                    />
                    <div className="min-w-0">
                        <h1 className="text-xl leading-tight font-bold text-slate-900 md:text-2xl dark:text-slate-50">
                            {airport ? (
                                <>
                                    <span className="max-md:hidden">{t(more ? 'titleInMore' : 'titleIn', { airport })}</span>
                                    <span className="md:hidden">{t(more ? 'titleInShortMore' : 'titleInShort', { airport })}</span>
                                </>
                            ) : tAll('flights.lounges.title')}
                        </h1>
                        {code && (
                            <p className="mt-0.5 text-[13px] text-slate-500 md:mt-1 md:text-sm dark:text-slate-400">
                                {line.filter(Boolean).join(' · ')}
                            </p>
                        )}
                    </div>
                </div>

                {!code && (
                    <div className="flex flex-col items-center rounded-[20px] bg-white px-6 py-16 text-center dark:bg-slate-900">
                        <div className="flex size-16 items-center justify-center rounded-full bg-[#1A1A1A] dark:bg-white">
                            <MapPin size={24} aria-hidden className="text-white dark:text-[#111111]" />
                        </div>
                        <p className="mt-5 text-[17px] font-medium text-slate-900 dark:text-white">{t('pickBody')}</p>
                        <button type="button" className={cn(stateActionClass, 'mt-8')} onClick={() => setPanel('airport')}>
                            {t('pickAirport')}
                        </button>
                    </div>
                )}
                {group && (
                    // Started over at another airport or way, even one already answered; kept when
                    // only the people change.
                    <Lounges
                        key={`${code}-${way}`}
                        group={group}
                        adults={people}
                        placement={trip ? 'lounges_page' : 'lounge_search'}
                        flightKinds={!trip}
                        landed={way === 'in'}
                    />
                )}
                {state.status === 'loading' && <LoungesSkeleton />}
                {code && state.status === 'hidden' && (
                    <StateScreen
                        icon={Sofa}
                        title={t('noneTitle')}
                        lines={[t(trip ? 'noneBody' : 'noneBodySearch')]}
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
                                {trip ? (
                                    <Link href={trip.backHref} className={stateSecondaryClass}>{t('backToFlights')}</Link>
                                ) : (
                                    <button type="button" className={stateSecondaryClass} onClick={() => setPanel('airport')}>
                                        {t('changeAirport')}
                                    </button>
                                )}
                            </>
                        }
                    />
                )}
            </main>
        </div>
    );
}

/**
 * The filters, the cards they leave, and the bar with the one picked. `flightKinds`: say on a card
 * when only one kind of flight reaches it, which a lounge search has to (asked with a trip, api-v2
 * leaves the other kind's out). `landed`: the traveller is arriving, so the terminal to check is the
 * one they land at.
 */
function Lounges({ group, adults, placement, flightKinds, landed }: {
    group: LoungeGroup;
    adults: number;
    placement: Extract<LoungeClicked['placement'], 'lounges_page' | 'lounge_search'>;
    flightKinds: boolean;
    landed: boolean;
}) {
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

    const tip = t(landed ? 'terminalTipLanded' : 'terminalTip');
    const cardFor = (l: ShownLounge) => ({
        lounge: l.lounge,
        price: l.amount === null ? null : format(l.amount, currency),
        picked: l === picked,
        onPick: () => setPickedId(l.lounge.id),
        flightKind: flightKinds && l.lounge.serves ? tAll(`flights.lounges.serves.${l.lounge.serves}`) : null,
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
                    <p className="md:hidden">{tip}</p>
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
                                tip={tip}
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
                    placement={placement}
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
