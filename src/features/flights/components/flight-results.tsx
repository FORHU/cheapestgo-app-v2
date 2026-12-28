'use client';

import { useTranslations } from 'next-intl';
import React, { useMemo, useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import { Search, AlertTriangle } from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import { StateScreen, stateActionClass } from '@/shared/components/StateScreen';
import type { FlightOffer } from '@/shared/types';
import type { LoungeRoute } from '@/features/referrals/api/lounges.api';
import { useLounges } from '@/features/referrals/hooks/useLounges';
import { compareLoungesHref, departureAirports } from '@/features/referrals/lib/terminal-lounges';
import { groupSegmentsBySlice } from '../lib/flight-utils';
import type { OfferHighlight } from '../lib/filter-offers';
import type { FlightLeg } from '../lib/round-trip';
import { FlightCard } from './flight-card';
import { SHOW_MORE_STEP, ShowMoreButton, useShowMore } from './show-more';

/**
 * The card's own shape, so nothing moves when results land: on a phone the airline's line, the
 * times, the chips and the price row; from `md` up the plate, itinerary and price column.
 */
export function FlightCardSkeleton({ index = 0 }: { index?: number }) {
    const bar = 'rounded bg-slate-200 dark:bg-white/10';
    return (
        <>
        <div
            className="animate-pulse rounded-2xl border border-slate-200 bg-white px-4 py-3.5 md:hidden dark:border-white/10 dark:bg-slate-900"
            style={{ animationDelay: `${index * 150}ms` }}
        >
            <div className="flex items-center gap-2.5">
                <div className="size-8 rounded-full bg-slate-200 dark:bg-white/10" />
                <div className="flex-1">
                    <div className={cn(bar, 'h-4 w-24')} />
                    <div className={cn(bar, 'mt-1.5 h-3 w-14')} />
                </div>
            </div>
            <div className="mt-4 flex items-center gap-3">
                <div className={cn(bar, 'h-5 w-14')} />
                <div className="h-px flex-1 bg-slate-200 dark:bg-white/10" />
                <div className={cn(bar, 'h-5 w-14')} />
            </div>
            <div className="mt-5 flex gap-1.5">
                <div className="h-6 w-28 rounded-full bg-slate-200 dark:bg-white/10" />
                <div className="h-6 w-36 rounded-full bg-slate-200 dark:bg-white/10" />
            </div>
            <div className="mt-3.5 flex items-center justify-between border-t border-slate-200 pt-3.5 dark:border-white/10">
                <div>
                    <div className={cn(bar, 'h-6 w-16')} />
                    <div className={cn(bar, 'mt-1.5 h-3 w-20')} />
                </div>
                <div className="h-11 w-[84px] rounded-xl bg-slate-200 dark:bg-white/10" />
            </div>
        </div>
        <div
            className="hidden animate-pulse overflow-hidden rounded-2xl bg-white md:flex md:min-h-[205px] md:flex-row dark:bg-slate-900"
            style={{ animationDelay: `${index * 150}ms` }}
        >
            <div className="flex h-20 shrink-0 items-center justify-center md:h-auto md:w-[240px]">
                <div className="size-14 rounded-full bg-slate-200 md:size-[120px] dark:bg-white/10" />
            </div>
            <div className="flex flex-1 flex-col px-5 py-5 md:pt-7 md:pr-8 md:pb-6 md:pl-9">
                <div className={cn(bar, 'h-5 w-40')} />
                <div className={cn(bar, 'mt-2 h-3 w-16')} />
                <div className="mt-[18px] flex items-center gap-5">
                    <div className={cn(bar, 'h-[30px] w-[72px]')} />
                    <div className="h-px flex-1 bg-slate-200 dark:bg-white/10" />
                    <div className={cn(bar, 'h-[30px] w-[72px]')} />
                </div>
                <div className="mt-[18px] flex gap-4">
                    <div className={cn(bar, 'h-3.5 w-28')} />
                    <div className={cn(bar, 'h-3.5 w-20')} />
                </div>
            </div>
            <div className="flex items-center justify-between gap-3 border-t border-slate-200 px-5 py-4 md:w-[230px] md:flex-col md:items-stretch md:justify-end md:border-t-0 md:border-l md:p-6 dark:border-white/10">
                <div>
                    <div className={cn(bar, 'h-7 w-32')} />
                    <div className={cn(bar, 'mt-1.5 h-3 w-24')} />
                </div>
                <div className="h-[42px] w-28 rounded-full bg-slate-200 md:mt-4 md:w-full dark:bg-white/10" />
            </div>
        </div>
        </>
    );
}

interface FlightResultsProps {
    offers: FlightOffer[];
    loading: boolean;
    error?: string | null;
    onSelect?: (offer: FlightOffer) => void;
    onRetry?: () => void;
    skeletonCount?: number;
    emptyMessage?: string;
    className?: string;
    /** The offer whose fare is being checked with the airline right now. */
    checkingOfferId?: string | null;
    /** The cheapest and the fastest of `offers`, marked on their cards — `offerHighlights`. */
    highlights?: Map<FlightOffer, OfferHighlight>;
    /**
     * The searched trip's two ends. Given, each card offers LoungePair's lounges in the terminal its
     * flight leaves from; without it nothing is asked for.
     */
    loungeRoute?: LoungeRoute | null;
    /** This search's query, as its address has it: the lounges link to the page that compares them with it. */
    loungesSearch?: string;
    /** Which flight of a round trip these are, when it is chosen a flight at a time (`offerLeg`). */
    leg?: FlightLeg | null;
    /** What `loading` is waiting for, when it is not the search. */
    loadingLabel?: string;
}

/** Where an offer's outbound leaves from: the airport its card shows first. */
const leavesFrom = (offer: FlightOffer): string | undefined =>
    groupSegmentsBySlice(offer.segments ?? [])[0]?.segments[0]?.origin;

export function FlightResults({
    offers,
    loading,
    error = null,
    onSelect,
    onRetry,
    skeletonCount = 5,
    emptyMessage,
    className,
    checkingOfferId = null,
    highlights,
    loungeRoute = null,
    loungesSearch = '',
    leg = null,
    loadingLabel,
}: FlightResultsProps) {
    const tAll = useTranslations();
    // Ten at first and ten more for each "Show More", back to ten for a new search, sort or filter.
    // A button rather than loading more on scroll, so the list ends and what is under it (the
    // "Recommended Referrals") can be reached.
    const { shown, showMore, listRef } = useShowMore(offers.length, offers);

    const visibleOffers = offers.slice(0, shown);
    const hasMore = offers.length > shown;

    // One request for every card's lounges: the airports the results leave from, asked again only
    // when those change, not for each sort or filter. Each card picks its own terminal's.
    const departures = useMemo(() => departureAirports(offers.map(leavesFrom)), [offers]);
    const lounges = useLounges(
        loungeRoute ? departures.map(code => ({ code, leg: 'outbound' as const })) : [],
        loungeRoute,
    );
    const loungeGroups = lounges.status === 'ready' ? lounges.groups : undefined;
    // The one flight whose lounges are open: opening another's closes it.
    const [loungesOpenFor, setLoungesOpenFor] = useState<string | null>(null);

    // Loading state
    if (loading) {
        return (
            <div className={cn('space-y-3', className)}>
                {/* Searching: a plain blue ring and one line saying what it is
                    doing. It replaces a plane badge orbited by an indigo ring
                    with a second line under it — two colours of its own and
                    twice the words for the one fact the skeletons below already
                    show. Announced politely, and the ring holds still for
                    anyone who has asked for less motion. */}
                <div role="status" aria-live="polite" className="flex items-center justify-center gap-2.5 py-3 lg:py-4">
                    <span
                        aria-hidden="true"
                        className="size-5 shrink-0 animate-spin rounded-full border-2 border-blue-600/20 border-t-blue-600 motion-reduce:animate-none dark:border-blue-400/20 dark:border-t-blue-400"
                    />
                    <p className="text-sm font-medium text-slate-700 dark:text-slate-200">{loadingLabel ?? tAll('flights.results.findingFares')}</p>
                </div>

                {/* Skeleton cards */}
                {Array.from({ length: skeletonCount }).map((_, i) => (
                    <FlightCardSkeleton key={i} index={i} />
                ))}
            </div>
        );
    }

    // Error state
    if (error) {
        return (
            <StateScreen
                className={className}
                icon={AlertTriangle}
                title={tAll('flights.results.searchError')}
                lines={[error]}
                actions={onRetry
                    ? <button type="button" onClick={onRetry} className={stateActionClass}>{tAll('flights.results.tryAgain')}</button>
                    : undefined}
            />
        );
    }

    // Empty state
    if (offers.length === 0) {
        return (
            <StateScreen
                className={className}
                icon={Search}
                title={tAll('flights.results.noFlights')}
                lines={[emptyMessage ?? tAll('flights.results.noFlightsBody')]}
            />
        );
    }

    // Results
    return (
        <div ref={listRef} className={cn('space-y-4', className)}>
            <AnimatePresence mode="popLayout">
                {visibleOffers.map((offer, idx) => (
                    <FlightCard
                        key={`${offer.offerId}-${idx}`}
                        offer={offer}
                        // The card's entrance waits on its index: counted within its group of ten,
                        // so the 51st card does not wait a second and a half to appear.
                        index={idx % SHOW_MORE_STEP}
                        onSelect={onSelect}
                        leg={leg}
                        checkingPrice={checkingOfferId === offer.offerId}
                        highlight={highlights?.get(offer)}
                        lounges={loungeGroups}
                        loungesOpen={loungesOpenFor === offer.offerId}
                        onToggleLounges={() => setLoungesOpenFor(open => (open === offer.offerId ? null : offer.offerId))}
                        loungesCompareHref={loungeRoute && loungeGroups && compareLoungesHref(loungesSearch, loungeRoute, loungeGroups, leavesFrom(offer))}
                    />
                ))}
            </AnimatePresence>

            <ShowMoreButton shown={shown} total={offers.length} onClick={showMore} className="pt-4 pb-8" />

            {!hasMore && offers.length > 0 && (
                <p className="pt-4 pb-12 text-center text-[12px] text-slate-400 dark:text-white/40">
                    All {offers.length} {offers.length === 1 ? 'flight' : 'flights'} shown
                </p>
            )}
        </div>
    );
}

export default FlightResults;
