'use client';

import React, { useEffect, useId, useMemo, useRef } from 'react';
import { useTranslations } from 'next-intl';
import { FlightCard } from '@/features/flights/components/flight-card';
import { FlightCardSkeleton } from '@/features/flights/components/flight-results';
import { SHOW_MORE_STEP, ShowMoreButton, useShowMore } from '@/features/flights/components/show-more';
import { cn } from '@/shared/lib/cn';
import { convertForDisplay } from '@/shared/lib/currency';
import { useLiveRates } from '@/shared/lib/use-live-rates';
import { useUserCurrency } from '@/shared/stores/search.store';
import type { ReferralFlightOffer } from '@/shared/types';
import type { ReferralFlightsQuery } from '../api/referral-flights.api';
import { useReferralFlights } from '../hooks/useReferralFlights';
import { REFERRAL_PARTNERS } from '../lib/partners';
import { trackReferralClicked, trackReferralSectionShown, type ReferralSearchContext } from '../lib/analytics';

/** Skeleton cards while the partner answers: enough to hold the place, not to fill the page. */
const SKELETONS = 3;

/**
 * "Recommended Referrals": the partner's fares for the search on the page, under the flight offers
 * (CONTEXT.md). Drawn with the flight offers' own card, which gives a referral offer its "Book on
 * Aviasales" link and "Recently found price" line; the section and its note are what tell the two
 * apart.
 *
 * Its offers are its own: every one the partner has, cheapest first in the currency the cards
 * print, whatever the flight offers' sort and filters are — ten at a time, as the flight offers are,
 * with "Show More" for the next ten. It loads on its own too — skeletons until the partner
 * answers — and renders nothing at all when it has no offers or the partner failed.
 */
export function RecommendedReferrals({ query, className }: { query: ReferralFlightsQuery | null; className?: string }) {
    const t = useTranslations('flights.referrals');
    const headingId = useId();
    const state = useReferralFlights(query);

    // Prices compare in the currency the cards print, once the rates are live.
    const userCurrency = useUserCurrency();
    const ratesLive = useLiveRates();
    const shown = (offer: ReferralFlightOffer) =>
        convertForDisplay(offer.price.pricePerAdult, offer.price.currency, userCurrency);

    const answered = state.status === 'ready' ? state.offers : null;
    const offers = useMemo(
        () => (answered ? [...answered].sort((a, b) => shown(a).amount - shown(b).amount) : []),
        // eslint-disable-next-line react-hooks/exhaustive-deps -- `shown` reads these two
        [answered, userCurrency, ratesLive],
    );

    const { shown: visible, showMore, listRef } = useShowMore(offers.length, offers);

    const partner = REFERRAL_PARTNERS[offers[0]?.referral.partner ?? 'aviasales'].name;
    const context: ReferralSearchContext | null = query && {
        partner,
        mode: state.status === 'ready' ? state.mode : null,
        route: `${query.origin}-${query.destination}`,
        departDate: query.departureDate,
        returnDate: query.returnDate,
    };

    // "Shown" once per search, when the section first comes into view with offers in it.
    const sectionRef = useRef<HTMLElement>(null);
    const reported = useRef<string | null>(null);
    const searchKey = query ? JSON.stringify(query) : null;
    useEffect(() => {
        const el = sectionRef.current;
        if (!el || offers.length === 0 || !context || reported.current === searchKey) return;
        const report = () => {
            if (reported.current === searchKey) return;
            reported.current = searchKey;
            const cheapest = shown(offers[0]);
            trackReferralSectionShown({ ...context, offerCount: offers.length, cheapestPrice: cheapest.amount, currency: cheapest.currency });
        };
        if (typeof IntersectionObserver === 'undefined') { report(); return; }
        const observer = new IntersectionObserver((entries) => {
            if (entries.some(e => e.isIntersecting)) { report(); observer.disconnect(); }
        }, { threshold: 0.1 });
        observer.observe(el);
        return () => observer.disconnect();
        // eslint-disable-next-line react-hooks/exhaustive-deps -- once per search; the rest is read at the time
    }, [offers, searchKey]);

    if (state.status === 'hidden' || !query) return null;
    const loading = state.status === 'loading';

    const onReferralClick = (offer: ReferralFlightOffer, index: number) => {
        if (!context) return;
        const price = shown(offer);
        const outbound = offer.segments.filter(s => s.segmentIndex === 0);
        trackReferralClicked({
            ...context,
            offerId: offer.offerId,
            price: price.amount,
            currency: price.currency,
            position: index + 1,
            airline: outbound[0]?.airline ?? '',
            stops: Math.max(0, outbound.length - 1),
        });
    };

    return (
        <section ref={sectionRef} aria-labelledby={headingId} aria-busy={loading} className={cn('w-full', className)}>
            {/* The flight offers' own heading, a size down the outline. */}
            <div className="mb-4 md:mb-5">
                <h2 id={headingId} className="text-base font-bold text-slate-900 md:text-2xl dark:text-slate-50">{t('title')}</h2>
                <p className="mt-0.5 text-[11px] text-slate-500 md:text-sm dark:text-white/55">{t('disclaimer', { partner })}</p>
            </div>

            {loading ? (
                <div className="space-y-3">
                    <p role="status" className="sr-only">{t('loading')}</p>
                    {Array.from({ length: SKELETONS }).map((_, i) => <FlightCardSkeleton key={i} index={i} />)}
                </div>
            ) : (
                <>
                    <div ref={listRef} className="space-y-4">
                        {offers.slice(0, visible).map((offer, i) => (
                            <FlightCard
                                key={offer.offerId}
                                offer={offer}
                                index={i % SHOW_MORE_STEP}
                                adults={query.adults}
                                onReferralClick={(o) => onReferralClick(o, i)}
                            />
                        ))}
                    </div>
                    <ShowMoreButton shown={visible} total={offers.length} onClick={showMore} className="mt-6" />
                </>
            )}
        </section>
    );
}
