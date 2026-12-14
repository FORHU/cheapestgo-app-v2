'use client';

import { useTranslations } from 'next-intl';
import React, { useState, useRef, useEffect } from 'react';
import {  AnimatePresence } from 'framer-motion';
import { Search, AlertTriangle } from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import { StateScreen, stateActionClass } from '@/shared/components/StateScreen';
import type { FlightOffer } from '@/shared/types';
import type { OfferHighlight } from '../lib/filter-offers';
import { FlightCard } from './flight-card';
import { AdBanner } from '@/features/ads/components/ad-banner';
import { AD_SLOTS, inFeedAfter } from '@/features/ads/config/adSlots';

const PAGE_SIZE = 15;

/**
 * The card's own shape, so nothing moves when results land: on a phone the airline's line, the
 * times, the chips and the price row; from `md` up the plate, itinerary and price column.
 */
function FlightCardSkeleton({ index = 0 }: { index?: number }) {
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
    /** Sponsored banners among the results (the search page's): after every 5th, never after the last. */
    inFeedAds?: boolean;
}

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
    inFeedAds = false,
}: FlightResultsProps) {
    const tAll = useTranslations();
    const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
    const [isAutoLoading, setIsAutoLoading] = useState(false);
    const sentinelRef = useRef<HTMLDivElement>(null);

    useEffect(() => { setVisibleCount(PAGE_SIZE); }, [offers]);

    useEffect(() => {
        const observer = new IntersectionObserver(
            (entries) => {
                if (entries[0].isIntersecting && offers.length > visibleCount && !isAutoLoading) {
                    setIsAutoLoading(true);
                    setTimeout(() => {
                        setVisibleCount((prev) => Math.min(prev + PAGE_SIZE, offers.length));
                        setIsAutoLoading(false);
                    }, 1200);
                }
            },
            { threshold: 0.1, rootMargin: '100px' }
        );

        if (sentinelRef.current) {
            observer.observe(sentinelRef.current);
        }

        return () => observer.disconnect();
    }, [offers.length, visibleCount, isAutoLoading]);

    const visibleOffers = offers.slice(0, visibleCount);
    const hasMore = offers.length > visibleCount;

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
                    <p className="text-sm font-medium text-slate-700 dark:text-slate-200">{tAll('flights.results.findingFares')}</p>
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
        <div className={cn('space-y-4', className)}>
            <AnimatePresence mode="popLayout">
                {visibleOffers.flatMap((offer, idx) => {
                    const card = (
                        <FlightCard
                            key={`${offer.offerId}-${idx}`}
                            offer={offer}
                            index={idx}
                            onSelect={onSelect}
                            checkingPrice={checkingOfferId === offer.offerId}
                            highlight={highlights?.get(offer)}
                        />
                    );
                    const { every, maxPerPage } = AD_SLOTS.flight_results_infeed;
                    // Keyed by place, so a banner stays put while the results are sorted or filtered.
                    return inFeedAds && inFeedAfter(idx, visibleOffers.length, every, maxPerPage)
                        ? [card, <AdBanner key={`ad-${idx}`} slot="flight_results_infeed" position={(idx + 1) / every} className="py-2 text-slate-500 dark:text-white/60" />]
                        : [card];
                })}
            </AnimatePresence>

            <div ref={sentinelRef} className="h-1 w-full pointer-events-none" />


            {(hasMore || isAutoLoading) && (
                <div className="space-y-4 pb-8">
                    <FlightCardSkeleton index={0} />
                    <FlightCardSkeleton index={1} />
                    <FlightCardSkeleton index={2} />
                    <div className="flex flex-col items-center gap-2 py-4">
                        <div className="flex items-center gap-2 text-slate-400 dark:text-slate-500 animate-pulse">
                            <div className="w-1 h-1 rounded-full bg-indigo-500" />
                            <p className="text-[10px] font-bold uppercase tracking-widest">
                                Discovering more ({visibleOffers.length} / {offers.length})
                            </p>
                        </div>
                    </div>
                </div>
            )}

            {!hasMore && !isAutoLoading && offers.length > 0 && (
                <p className="pt-4 pb-12 text-center text-[12px] text-slate-400 dark:text-white/40">
                    All {offers.length} {offers.length === 1 ? 'flight' : 'flights'} shown
                </p>
            )}
        </div>
    );
}

export default FlightResults;
