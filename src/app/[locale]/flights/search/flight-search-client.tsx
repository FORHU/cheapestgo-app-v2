'use client';

import { useTranslations } from 'next-intl';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useRouter } from '@/i18n/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import { Plane, X, CalendarClock, Clock, SearchX, SlidersHorizontal, RefreshCw } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { createPortal } from 'react-dom';
import { StateScreen, stateActionClass, stateSecondaryClass } from '@/shared/components/StateScreen';
import { Button } from '@/shared/components/ui/button';
import { useTheme } from '@/shared/components/ThemeContext';
import { http } from '@/shared/lib/http';
import { cn } from '@/shared/lib/cn';
import { BRAND, brandTheme } from '@/shared/lib/palette';
import { SHELL_CAP, SHELL_GUTTER } from '@/shared/lib/layout';
import { resolveDepartureDate } from '@/features/landing/lib/links';
import { FlightResults } from '@/features/flights/components/flight-results';
import { RecommendedReferrals } from '@/features/referrals/components/recommended-referrals';
import { flightReferralsVisible } from '@/shared/lib/features';
import type { ReferralFlightsQuery } from '@/features/referrals/api/referral-flights.api';
import { FlightFilters } from '@/features/flights/components/flight-filters';
import { FlightSearchTopBar } from '@/features/flights/components/flight-search-top-bar';
import { PriceAlertButton } from '@/features/flights/components/PriceAlertButton';
import {
    DEFAULT_FLIGHT_FILTERS, activeFilterCount as countActiveFilters, applyFlightFilters, offerHighlights, type FlightFilterState,
    type PriceConverter,
} from '@/features/flights/lib/filter-offers';
import { formatPrice } from '@/features/flights/lib/flight-utils';
import {
    OUTBOUND_PARAM, cheapestPerOutbound, isRoundTripOffer, outboundsForPanel, offerLeg, outboundKey, repriced, type FlightLeg,
} from '@/features/flights/lib/round-trip';
import { ChosenOutbound } from '@/features/flights/components/chosen-outbound';
import { convertForDisplay } from '@/shared/lib/currency';
import { useLiveRates } from '@/shared/lib/use-live-rates';
import type { FlightOffer } from '@/shared/types';
import { FARE_GONE_PARAM, flightCheckoutQuery } from '@/features/flights/lib/flight-checkout-query';
import { resolveIATA } from '@/features/flights/lib/resolve-iata';
import { CURRENCIES } from '@/shared/components/common/CurrencySelector';
import { useUserCurrency } from '@/shared/stores/search.store';
import { useStickyTop } from '@/shared/hooks/useStickyTop';

// ─── Constants ────────────────────────────────────────────────────────────────

const SLOW_MS = 15_000;
const TIMEOUT_MS = 45_000;

/** Returns whose price is asked for at once when an outbound is chosen, and how many times over while all are sold out. */
const RETURN_CHECKS = 5;
const RETURN_CHECK_ROUNDS = 3;
/** The longest the returns wait for those answers. Shown unchecked after it, one is still checked when picked. */
const RETURN_CHECK_MS = 8_000;
/** How long an airline's answer on a price is taken as current. */
const PRICE_FRESH_MS = 2 * 60_000;

/**
 * The sidebar's motion, as the hotel results page has it (`hotel-results.tsx`):
 * the panel's width, the width of the column once it is only the handle, the
 * spring the column and the results share, and the panel's own quicker fade.
 */
const PANEL_W = 280;
const HANDLE_W = 42;
const FILTER_SLIDE = { type: 'spring' as const, damping: 30, stiffness: 260, mass: 0.7 };
const PANEL_FADE = { duration: 0.18 };
/** Where the sidebar pins below the sticky search bar, and the gap it keeps above
 *  the window's foot when it is too tall to pin there whole. */
const SIDEBAR_TOP = 96;
const SIDEBAR_FOOT_GAP = 16;

/**
 * The page ground — slate-100, as the hotel list view has it, or the landing canvas in the dark — painted on the
 * app shell by `body.flat-ground` (globals.css) in place of the shell's own background.
 *
 * The sticky bar's strip paints the same ground so the bar floats on it rather than
 * on a band of its own. Dark is held to the viewport, as the shell's is, so the strip
 * shows exactly the slice of the glow behind it.
 */
const GROUND: Record<'light' | 'dark', React.CSSProperties> = {
    light: { background: '#f1f5f9' },
    dark:  { backgroundColor: BRAND.obsidian, backgroundImage: BRAND.canvas, backgroundAttachment: 'fixed' },
};

// ─── Types ────────────────────────────────────────────────────────────────────

interface SearchParams {
    origin: string;
    destination: string;
    departure: string;
    returnDate?: string;
    adults: number;
    children: number;
    infants: number;
    cabin: string;
    tripType: string;
}

type SearchStatus =
    | { status: 'loading' }
    | { status: 'loading_slow' }
    | { status: 'success'; offers: FlightOffer[] }
    | { status: 'empty' }
    | { status: 'timeout' }
    | { status: 'error'; message: string };

// ─── Error / Timeout banners ──────────────────────────────────────────────────

function TimeoutBanner({ onRetry }: { onRetry: () => void }) {
    const tAll = useTranslations();
    return (
        <StateScreen
            icon={Clock}
            title={tAll('flights.results.slowTitle')}
            lines={[tAll('flights.results.slowBody')]}
            actions={
                <>
                    <button type="button" onClick={onRetry} className={stateActionClass}>
                        {tAll('flights.results.tryAgain')}
                    </button>
                    <Link href="/" className={stateSecondaryClass}>
                        {tAll('flights.results.newSearch')}
                    </Link>
                </>
            }
        />
    );
}

function ErrorBanner({ message }: { message: string }) {
    const tAll = useTranslations();
    return (
        <StateScreen
            icon={SearchX}
            title={tAll('flights.results.searchError')}
            lines={[message]}
            actions={
                <Link href="/" className={stateActionClass}>
                    {tAll('flights.results.tryAnother')}
                </Link>
            }
        />
    );
}

// ─── Main Client Component ────────────────────────────────────────────────────

export function FlightSearchClient() {
    const tAll = useTranslations();
    const sp = useSearchParams();
    const router = useRouter();
    // Checkout opens in the currency the selector shows — but only one it can charge in. An
    // account preference can name one the selector's menu does not list; the airline's own
    // currency is the safe answer for that.
    const userCurrency = useUserCurrency();
    const checkoutCurrency = CURRENCIES.some(c => c.code === userCurrency) ? userCurrency : undefined;
    const { theme, toggleTheme } = useTheme();

    // The app shell's background lives out of this page's reach; the body class
    // swaps it for the plain ground. See `GROUND`.
    useEffect(() => {
        document.body.classList.add('flat-ground');
        return () => document.body.classList.remove('flat-ground');
    }, []);

    // A route can be named without a date, and a link can sit in a chat window until its
    // date has gone. Neither is worth refusing to search over — the airline rejects a past
    // departure, and the page then reads as though the route has no flights at all.
    const { departure: resolvedDeparture, chosen: departureChosen } = resolveDepartureDate(
        sp.get('depart') ?? sp.get('departure'),
    );

    const params: SearchParams = {
        origin: sp.get('origin') ?? '',
        destination: sp.get('destination') ?? '',
        departure: resolvedDeparture,
        returnDate: sp.get('return') ?? undefined,
        adults: Math.max(1, parseInt(sp.get('adults') ?? '1', 10)),
        children: Math.max(0, parseInt(sp.get('children') ?? '0', 10)),
        infants: Math.max(0, parseInt(sp.get('infants') ?? '0', 10)),
        cabin: sp.get('cabin') ?? 'economy',
        tripType: sp.get('tripType') ?? (sp.get('return') ? 'round-trip' : 'one-way'),
    };

    const bundleHotelId = sp.get('bundleHotelId');

    /** This search, as its URL has it — without the note below, which is about how they got here, or the outbound picked from it. */
    const searchQuery = useMemo(() => {
        const q = new URLSearchParams(sp.toString());
        q.delete(FARE_GONE_PARAM);
        q.delete(OUTBOUND_PARAM);
        return q.toString();
    }, [sp]);
    /**
     * The search a picked fare turned out to have gone on. The note that says so is shown on that
     * search only: a new route or date is a new search, with nothing to apologise for.
     */
    const [fareGoneOn, setFareGoneOn] = useState<string | null>(null);
    // Sent back by a checkout whose fare had gone (`fareGoneSearchHref`), or gone when picked here.
    const fareGone = sp.get(FARE_GONE_PARAM) === '1' || fareGoneOn === searchQuery;

    const [state, setState] = useState<SearchStatus>({ status: 'loading' });
    const [retryKey, setRetryKey] = useState(0);
    const abortRef = useRef<AbortController | null>(null);
    // Filter state
    const [mainFilters, setMainFilters] = useState<FlightFilterState>(DEFAULT_FLIGHT_FILTERS);
    /** The return's own: a time or an airline picked for the way out means nothing on the way back. */
    const [returnFilters, setReturnFilters] = useState<FlightFilterState>(DEFAULT_FLIGHT_FILTERS);
    const [filtersCollapsed, setFiltersCollapsed] = useState(false);
    const sidebar = useStickyTop(SIDEBAR_TOP, SIDEBAR_FOOT_GAP);
    const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
    // allOffers holds the unfiltered list (used to populate the filter panel)
    const [allOffers, setAllOffers] = useState<FlightOffer[]>([]);

    // Client-side filtering — v1's rules, in `lib/filter-offers.ts`.
    // Memoised so the empty-state array keeps its identity across renders —
    // otherwise it invalidates the `filteredOffers` memo below on every render.
    const rawOffers = useMemo(() => (state.status === 'success' ? state.offers : []), [state]);

    // A round trip is chosen a flight at a time: the outbound, then a return sold with it. An
    // outbound this search no longer sells (an old link, a fare that went) asks for one again.
    const tripOffers = allOffers.length > 0 ? allOffers : rawOffers;
    const chosenOutbound = sp.get(OUTBOUND_PARAM);
    const { leg, legOffers } = useMemo<{ leg: FlightLeg | null; legOffers: FlightOffer[] }>(() => {
        if (tripOffers.length === 0 || !tripOffers.every(isRoundTripOffer)) return { leg: null, legOffers: tripOffers };
        const sold = chosenOutbound ? tripOffers.filter((o) => outboundKey(o) === chosenOutbound) : [];
        return sold.length > 0
            ? { leg: 'return', legOffers: sold.map((o) => offerLeg(o, 'return')) }
            : { leg: 'outbound', legOffers: tripOffers.map((o) => offerLeg(o, 'outbound')) };
    }, [tripOffers, chosenOutbound]);

    const filters = leg === 'return' ? returnFilters : mainFilters;
    const setFilters = leg === 'return' ? setReturnFilters : setMainFilters;
    const handleFilterChange = (partial: Partial<FlightFilterState>) => {
        setFilters((prev) => ({ ...prev, ...partial }));
    };
    const resetFilters = () => setFilters(DEFAULT_FLIGHT_FILTERS);

    /**
     * Fares as the cards print them: in the currency picked in the top bar, once the rates
     * are live — `FlightCard`'s own conversion. The filter panel ranges, matches and sorts
     * in it too, so a figure typed into the price field means what the cards beside it say.
     */
    const ratesLive = useLiveRates();
    const shownPrice = useCallback<PriceConverter>(
        (amount, from) => (ratesLive ? convertForDisplay(amount, from, userCurrency).amount : amount),
        [ratesLive, userCurrency],
    );
    const fareCurrency = (allOffers[0] ?? rawOffers[0])?.price?.currency ?? 'USD';
    const shownCurrency = convertForDisplay(1, fareCurrency, userCurrency).currency;

    // A range typed in one currency means nothing in another: when the cards change currency
    // — the selector, or the rates landing — the price filter starts over in the new one.
    useEffect(() => {
        for (const set of [setMainFilters, setReturnFilters]) {
            set((prev) => (prev.priceRange ? { ...prev, priceRange: null } : prev));
        }
    }, [shownCurrency]);

    const filteredOffers = useMemo(
        () => {
            const matched = applyFlightFilters(legOffers, filters, shownPrice);
            return leg === 'outbound' ? cheapestPerOutbound(matched) : matched;
        },
        [legOffers, leg, filters, shownPrice],
    );
    // The cheapest and the fastest of what the filters leave, in the currency the cards print.
    const highlights = useMemo(() => offerHighlights(filteredOffers, shownPrice), [filteredOffers, shownPrice]);
    const activeFilterCount = countActiveFilters(filters);

    const isLoading = state.status === 'loading' || state.status === 'loading_slow';
    const isSlowSearch = state.status === 'loading_slow';

    /**
     * Check the fare is still what it says before sending anyone to pay for it.
     *
     * An airline fare moves between the search and the booking. Without this the traveller
     * finds out at the moment the order is placed — card details in, nothing to decide.
     * Asking first turns it into a question: this fare went up, still want it? A fare that
     * has gone *down* is taken silently at the lower price, and a provider that cannot
     * answer never blocks the booking.
     */
    const [revalidating, setRevalidating] = useState<string | null>(null);

    /** When the airline last confirmed each offer's price, by offer id. */
    const pricedAt = useRef(new Map<string, number>());
    const isFresh = (offer: FlightOffer) => Date.now() - (pricedAt.current.get(offer.offerId) ?? 0) < PRICE_FRESH_MS;

    const handleSelect = useCallback(async (offer: FlightOffer) => {
        let chosen = offer;
        try {
            setRevalidating(offer.offerId);
            // Asked as the returns were listed: the card already shows the airline's answer.
            const check = isFresh(offer) ? {} : await http.post<{ priceChanged?: boolean; newPrice?: number; offerExpired?: boolean }>(
                '/api/flights/revalidate',
                { provider: offer.provider, flightPayload: offer },
            );

            // The airline no longer has it, and the offers beside it are as old as it is: search
            // again, here, rather than send anyone to a checkout that cannot book it.
            if (check.offerExpired) {
                setFareGoneOn(searchQuery);
                setRetryKey((k) => k + 1);
                return;
            }

            if (check.priceChanged && typeof check.newPrice === 'number') {
                // In the currency the card showed it in, so the new figure reads against the old.
                const shown = convertForDisplay(check.newPrice, offer.price?.currency ?? 'USD', userCurrency);
                const ok = window.confirm(
                    `The price for this flight has changed to ${formatPrice(shown.amount, shown.currency)}.`
                    + '\n\nContinue at the new price?',
                );
                if (!ok) return;
            }
            if (typeof check.newPrice === 'number' && check.newPrice > 0) {
                // Including a drop: the booking charges what the supplier now quotes, so the
                // checkout has to show that rather than the figure from the search.
                chosen = { ...offer, price: { ...offer.price, total: check.newPrice } };
            }
        } catch {
            // The order path re-quotes and surfaces the real error; a failed check here is
            // not a reason to stop someone booking.
        } finally {
            setRevalidating(null);
        }

        sessionStorage.setItem('selectedFlight', JSON.stringify(chosen));
        sessionStorage.setItem('flightSearchPassengers', JSON.stringify({
            adults: params.adults,
            children: params.children,
            infants: params.infants,
        }));
        const qs = flightCheckoutQuery(
            chosen,
            { adults: Number(params.adults) || 1, children: Number(params.children) || 0, infants: Number(params.infants) || 0 },
            bundleHotelId,
            checkoutCurrency,
            searchQuery,
        );
        // Straight to checkout. The `/flights/book` hop in between rendered nothing while it handed
        // over, and the layout's footer was all a phone showed until checkout arrived.
        router.push(`/checkout?${qs.toString()}`);
    }, [router, params.adults, params.children, params.infants, bundleHotelId, checkoutCurrency, userCurrency, searchQuery]);

    /**
     * The returns' prices, asked of the airline before they are shown: a search's fares can be sold
     * out by the time an outbound is picked, and a return that is gone the moment it is chosen reads
     * as a site that has nothing to sell. The cheapest few, as each is a request to the airline; any
     * other is checked when picked. Those gone are dropped, and an outbound with none left with them,
     * which leaves the traveller on the outbounds that are still sold.
     */
    const [returnsCheckedFor, setReturnsCheckedFor] = useState<string | null>(null);
    const checkingReturns = leg === 'return' && returnsCheckedFor !== chosenOutbound;
    const tripOffersRef = useRef(tripOffers);
    tripOffersRef.current = tripOffers;
    useEffect(() => {
        if (leg !== 'return' || !chosenOutbound) return;
        let current = true;
        const done = () => { if (current) setReturnsCheckedFor(chosenOutbound); };
        const cap = setTimeout(done, RETURN_CHECK_MS);
        const sold = tripOffersRef.current
            .filter((o) => outboundKey(o) === chosenOutbound)
            .sort((a, b) => a.price.total - b.price.total);

        const check = async (offer: FlightOffer) => {
            if (isFresh(offer)) return { offer, gone: false };
            try {
                const { offerId, provider, price } = offer;
                const answer = await http.post<{ newPrice?: number; offerExpired?: boolean }>(
                    '/api/flights/revalidate', { provider, flightPayload: { offerId, price } },
                );
                if (answer.offerExpired) return { offer, gone: true };
                if (!answer.newPrice) return { offer, gone: false };
                pricedAt.current.set(offerId, Date.now());
                return { offer: repriced(offer, answer.newPrice), gone: false };
            } catch {
                return { offer, gone: false };      // No answer is not a refusal: it is asked again when picked.
            }
        };

        void (async () => {
            const answers = new Map<string, FlightOffer | null>();
            for (let i = 0; i < RETURN_CHECKS * RETURN_CHECK_ROUNDS && i < sold.length; i += RETURN_CHECKS) {
                const round = await Promise.all(sold.slice(i, i + RETURN_CHECKS).map(check));
                if (!current) return;
                for (const { offer, gone } of round) answers.set(offer.offerId, gone ? null : offer);
                if (round.some((r) => !r.gone)) break;
            }
            const left = tripOffersRef.current.flatMap((o) => answers.get(o.offerId) === null ? [] : [answers.get(o.offerId) ?? o]);
            if (!left.some((o) => outboundKey(o) === chosenOutbound)) {
                setFareGoneOn(searchQuery);
                window.history.replaceState(null, '', `?${searchQuery}`);
                // Nothing at all left of this search: a new one.
                if (left.length === 0) { setRetryKey((k) => k + 1); return; }
            }
            setAllOffers(left);
            done();
        })();
        return () => { current = false; clearTimeout(cap); };
    }, [leg, chosenOutbound, searchQuery]);

    /** To the returns sold with an outbound, or (null) back to the outbounds. A history entry, not a new search. */
    const goToOutbound = (key: string | null) => {
        // The note was about the fare before this one.
        setFareGoneOn(null);
        const q = new URLSearchParams(searchQuery);
        if (key) q.set(OUTBOUND_PARAM, key);
        window.history.pushState(null, '', `?${q.toString()}`);
    };

    const handlePick = (picked: FlightOffer) => {
        if (leg === 'outbound') {
            // What was asked of the whole trip still stands; the rest was about the outbound.
            const { sortBy, refundableOnly, priceRange, selectedProviders } = mainFilters;
            setReturnFilters({ ...DEFAULT_FLIGHT_FILTERS, sortBy, refundableOnly, priceRange, selectedProviders });
            goToOutbound(outboundKey(picked));
            return;
        }
        // The card shows one flight; the fare checked and booked is the whole offer.
        void handleSelect(tripOffers.find((o) => o.offerId === picked.offerId) ?? picked);
    };

    // A new step starts at its top, and says what it asks for.
    const stepRef = useRef<HTMLHeadingElement>(null);
    const lastLeg = useRef<FlightLeg | null>(null);
    useEffect(() => {
        const moved = leg !== null && lastLeg.current !== null && lastLeg.current !== leg;
        if (leg !== null) lastLeg.current = leg;
        if (!moved) return;
        window.scrollTo({ top: 0 });
        stepRef.current?.focus({ preventScroll: true });
    }, [leg]);

    // ─── Search effect ─────────────────────────────────────────────────────────
    useEffect(() => {
        abortRef.current?.abort();
        const controller = new AbortController();
        abortRef.current = controller;

        setState({ status: 'loading' });
        // The last route's offers would otherwise fill the filter panel — its airlines,
        // its prices — until this one answers.
        setAllOffers([]);
        setReturnsCheckedFor(null);

        // Resolve city names to IATA
        const resolvedOrigin = resolveIATA(params.origin);
        const resolvedDestination = resolveIATA(params.destination);

        // The date is always resolvable; a route is not. Nothing can guess where someone
        // meant to fly, so that is the only case left worth refusing.
        if (!resolvedOrigin || !resolvedDestination) {
            setState({ status: 'error', message: tAll('flights.results.missingRoute') });
            return;
        }

        const slowId = setTimeout(() => {
            setState((prev) => prev.status === 'loading' ? { status: 'loading_slow' } : prev);
        }, SLOW_MS);

        const timeoutId = setTimeout(() => {
            controller.abort();
            setState({ status: 'timeout' });
        }, TIMEOUT_MS);

        const run = async () => {
            const startTime = Date.now();
            try {
                const body = {
                    origin: resolvedOrigin,
                    destination: resolvedDestination,
                    departureDate: params.departure,
                    returnDate: params.returnDate || null,
                    adults: params.adults,
                    children: params.children,
                    infants: params.infants,
                    cabinClass: params.cabin,
                    tripType: params.tripType,
                };

                const data = await http.post<{ offers: FlightOffer[]; providersFailed?: boolean; failedProviders?: string[] }>(
                    '/api/flights/search',
                    body,
                    { signal: controller.signal }
                );

                clearTimeout(timeoutId);
                clearTimeout(slowId);

                const elapsed = Date.now() - startTime;
                if (elapsed < 1500) {
                    await new Promise((r) => setTimeout(r, 1500 - elapsed));
                }

                const offers = data.offers ?? [];
                setAllOffers(offers);
                // No offers because an airline's system could not answer is not the same as no
                // flights on the route. Shown as "no flights found", an outage reads as a fact
                // about the route and leaves the traveller nothing to do; the error state has a
                // retry.
                if (offers.length === 0 && data.providersFailed) {
                    setState({
                        status: 'error',
                        message: 'We could not reach the airlines just now. Your search has not been run — please try again.',
                    });
                } else {
                    setState(offers.length > 0 ? { status: 'success', offers } : { status: 'empty' });
                }
            } catch (err: unknown) {
                clearTimeout(timeoutId);
                clearTimeout(slowId);
                if (err instanceof Error && err.name === 'AbortError') return;
                const msg = err instanceof Error ? err.message : 'Network error';
                setState({ status: 'error', message: msg });
            }
        };

        run();
        return () => {
            clearTimeout(slowId);
            clearTimeout(timeoutId);
            controller.abort();
        };
    }, [params.origin, params.destination, params.departure, params.returnDate, params.adults, params.children, params.infants, params.cabin, params.tripType, retryKey, tAll]);

    const handleRetry = () => {
        setRetryKey((k) => k + 1);
    };

    /**
     * A change made on the top bar — route, dates, travellers or cabin — as a new
     * search URL, in the shape the landing search writes. The filters start over
     * with it: an airline or price picked for one route means nothing on another.
     */
    const applySearch = (next: Partial<SearchParams>) => {
        const merged = { ...params, ...next };
        const qs = new URLSearchParams({
            origin:      merged.origin,
            destination: merged.destination,
            depart:      merged.departure,
            tripType:    merged.returnDate ? 'round-trip' : 'one-way',
            cabin:       merged.cabin,
            adults:      String(merged.adults),
            children:    String(merged.children),
            infants:     String(merged.infants),
        });
        if (merged.returnDate) qs.set('return', merged.returnDate);
        if (bundleHotelId) qs.set('bundleHotelId', bundleHotelId);
        setMainFilters(DEFAULT_FLIGHT_FILTERS);
        setReturnFilters(DEFAULT_FLIGHT_FILTERS);
        router.push(`/flights/search?${qs.toString()}`);
    };

    // The panel counts what the list shows: flights, not the fares each is sold at.
    const panelOffers = useMemo(() => (leg === 'outbound' ? outboundsForPanel(legOffers) : legOffers), [leg, legOffers]);

    const panelProps = {
        filters,
        onChange: handleFilterChange,
        onReset: resetFilters,
        allOffers: panelOffers,
        convert: shownPrice,
        priceCurrency: shownCurrency,
    };

    // The hotel results page's drawer, so filters open the same way on both: the
    // scrim fades and the sheet slides in from the right edge and back out of it.
    const mobileFilterModal = (
        <AnimatePresence>
            {mobileFiltersOpen && (
                <motion.div
                    key="filter-drawer"
                    className="fixed inset-0 z-[100] flex lg:hidden"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.2 }}
                >
                    <div
                        className="absolute inset-0 bg-black/50 backdrop-blur-sm"
                        onClick={() => setMobileFiltersOpen(false)}
                    />
                    <motion.div
                        initial={{ x: '100%' }}
                        animate={{ x: 0 }}
                        exit={{ x: '100%' }}
                        transition={FILTER_SLIDE}
                        className="no-scrollbar relative ml-auto h-full w-[320px] max-w-full overflow-y-auto bg-slate-50 p-4 dark:bg-[#020617]"
                    >
                        <div className="mb-3 flex items-center justify-end">
                            <button onClick={() => setMobileFiltersOpen(false)} aria-label={tAll('hotels.filters.close')}>
                                <X size={18} className="text-slate-500 dark:text-white/60" />
                            </button>
                        </div>
                        <FlightFilters {...panelProps} />
                        <Button fullWidth className="mt-6" onClick={() => setMobileFiltersOpen(false)}>
                            {tAll('flights.filtersPanel.showCount', { count: filteredOffers.length })}
                        </Button>
                    </motion.div>
                </motion.div>
            )}
        </AnimatePresence>
    );

    // "Seoul (ICN)" from the search bar reads as "Seoul" in "Flights to …"; a bare code stays a code.
    const headingTo = leg === 'return' ? params.origin : params.destination;
    const destinationCity = headingTo.replace(/\s*\([A-Z]{3}\)\s*$/, '') || headingTo;

    /**
     * The same search for the "Recommended Referrals" section: the route this search resolved, its
     * dates, travellers and cabin exactly as Duffel is asked, and the currency the cards print in.
     * Asked as the page runs the search, beside Duffel and never waiting for it; none when the
     * route cannot be resolved, which the search refuses too.
     */
    const referralQuery = useMemo<ReferralFlightsQuery | null>(() => {
        const origin = resolveIATA(params.origin);
        const destination = resolveIATA(params.destination);
        if (!origin || !destination || origin === destination) return null;
        return {
            origin,
            destination,
            departureDate: params.departure,
            returnDate:    params.returnDate || null,
            adults:        params.adults,
            children:      params.children,
            infants:       params.infants,
            cabinClass:    params.cabin,
            currency:      userCurrency,
        };
    }, [
        params.origin, params.destination, params.departure, params.returnDate,
        params.adults, params.children, params.infants, params.cabin, userCurrency,
    ]);

    /** The same trip's two ends, for the lounges each flight card offers. */
    const loungeRoute = useMemo(
        () => referralQuery && { origin: referralQuery.origin, destination: referralQuery.destination },
        [referralQuery],
    );

    const failed = state.status === 'timeout' || state.status === 'error';

    return (
        <>
            {/* ── Top bar ──────────────────────────────────────────────────────
                The hotel search page's bar, flights' version, standing in for the
                app header as it does there. Sticky on the page ground so the
                cards scroll under it rather than through the gap around it. Drawn
                in every state — after an error it is the only way to change the
                search without starting over. */}
            <div className={cn('sticky top-0 z-30 pt-4 pb-3', SHELL_GUTTER)} style={GROUND[theme]}>
                <div className={cn('relative', SHELL_CAP)}>
                    <FlightSearchTopBar
                        tone={theme}
                        barBackground={brandTheme(theme).surface}
                        onBack={() => router.back()}
                        route={{
                            origin: params.origin,
                            destination: params.destination,
                            onApply: (next) => applySearch(next),
                        }}
                        searching={isLoading}
                        trip={{
                            departure: params.departure,
                            returnDate: params.returnDate,
                            adults: params.adults,
                            children: params.children,
                            infants: params.infants,
                            cabin: params.cabin,
                            onApply: (next) => applySearch(next),
                        }}
                        theme={theme}
                        onToggleTheme={toggleTheme}
                        // The sidebar is the filter surface once there is room for it.
                        filters={{
                            open: mobileFiltersOpen,
                            activeCount: activeFilterCount,
                            onToggle: () => setMobileFiltersOpen((v) => !v),
                            mobileOnly: true,
                        }}
                    />

                    {/* A date nobody asked for is disclosed, never applied quietly —
                        the traveller named a route, so they are told which day they
                        are being quoted for and that moving it is how to see others. */}
                    {!departureChosen && (
                        <p className="mt-1.5 flex items-center justify-center gap-1.5 text-[11px] text-slate-500 dark:text-white/55">
                            <CalendarClock size={12} className="shrink-0 text-blue-500" aria-hidden />
                            {tAll('flights.results.datePicked')}
                        </p>
                    )}
                </div>
            </div>

            {typeof window !== 'undefined' && createPortal(mobileFilterModal, document.body)}

            <main className={cn('flex-1 pt-3 pb-24 md:pb-28', SHELL_GUTTER)}>
                <div className={cn('w-full', SHELL_CAP)}>
                    {/* Above every state, a failed search's included: it says why they are here. */}
                    {fareGone && (
                        <div role="status" className="mb-4 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 md:px-5 md:py-4 dark:border-amber-800 dark:bg-amber-950/30">
                            <RefreshCw size={16} className="mt-0.5 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden />
                            <div className="min-w-0">
                                <p className="text-sm font-semibold text-amber-800 dark:text-amber-200">{tAll('flights.results.fareGoneTitle')}</p>
                                <p className="mt-0.5 text-xs text-amber-700/90 md:text-sm dark:text-amber-300/80">{tAll('flights.results.fareGoneBody')}</p>
                            </div>
                        </div>
                    )}
                    {state.status === 'timeout' && (
                        <div className="flex justify-center py-10"><TimeoutBanner onRetry={handleRetry} /></div>
                    )}
                    {state.status === 'error' && (
                        <div className="flex justify-center py-10"><ErrorBanner message={state.message} /></div>
                    )}
                    {/* The partner's fares still stand when the airlines could not answer. */}
                    {failed && flightReferralsVisible() && <RecommendedReferrals query={referralQuery} className="mt-2" />}

                    {!failed && (
                        <div className="flex flex-col items-stretch gap-6 lg:flex-row lg:items-start">
                            {/* Desktop sidebar. The column is what animates: the results
                                are `flex-1` off it, so its width carries them across. Not
                                clipped, because the panel's collapse handle straddles its
                                right edge — see `hotel-results.tsx`, which this mirrors.
                                Stretched to the results' height: sized to the panel alone,
                                the column left the sticky panel no room to stay put in, and
                                it scrolled away with the page. */}
                            <motion.div
                                className="relative hidden shrink-0 self-stretch lg:block"
                                initial={false}
                                animate={{ width: filtersCollapsed ? HANDLE_W : PANEL_W }}
                                transition={FILTER_SLIDE}
                            >
                                {/* The panel caps itself to the window and scrolls
                                    inside (`scrollable`), so it always fits and pins at
                                    SIDEBAR_TOP; `useStickyTop` only matters if it ever
                                    grows past the window again. */}
                                <div ref={sidebar.ref} className="sticky" style={{ top: sidebar.top }}>
                                    <AnimatePresence initial={false} mode="wait">
                                        {filtersCollapsed ? (
                                            <motion.button
                                                key="show-filters"
                                                type="button"
                                                onClick={() => setFiltersCollapsed(false)}
                                                aria-label={tAll('hotels.filters.show')}
                                                title={tAll('hotels.filters.show')}
                                                initial={{ opacity: 0, x: -10 }}
                                                animate={{ opacity: 1, x: 0 }}
                                                exit={{ opacity: 0, x: -10 }}
                                                transition={PANEL_FADE}
                                                className="flex h-[42px] w-[42px] items-center justify-center rounded-full bg-slate-300/90 text-slate-800 transition-opacity hover:opacity-85 dark:bg-white/25 dark:text-white"
                                            >
                                                <SlidersHorizontal size={19} strokeWidth={1.75} />
                                            </motion.button>
                                        ) : (
                                            <motion.div
                                                key="filters"
                                                initial={{ opacity: 0, x: -14 }}
                                                animate={{ opacity: 1, x: 0 }}
                                                exit={{ opacity: 0, x: -14 }}
                                                transition={PANEL_FADE}
                                                style={{ width: PANEL_W }}
                                            >
                                                <FlightFilters {...panelProps} scrollable onCollapse={() => setFiltersCollapsed(true)} />
                                            </motion.div>
                                        )}
                                    </AnimatePresence>
                                </div>
                            </motion.div>

                            <div className="min-w-0 flex-1">
                                <div className="mb-4 flex flex-wrap items-start justify-between gap-3 md:mb-5">
                                    <div>
                                        <h1 className="text-base font-bold text-slate-900 md:text-2xl dark:text-slate-50">
                                            {tAll('flights.results.flightsTo', { city: destinationCity })}
                                        </h1>
                                        <p className="mt-0.5 text-[11px] text-slate-500 md:text-sm dark:text-white/55">
                                            {isLoading || checkingReturns
                                                ? tAll(isLoading ? 'flights.results.findingFares' : 'flights.results.checkingFare')
                                                : tAll('flights.results.flightsFound', { count: filteredOffers.length })}
                                        </p>
                                    </div>
                                    <PriceAlertButton
                                        origin={params.origin}
                                        destination={params.destination}
                                        adults={params.adults}
                                        cabin={params.cabin}
                                    />
                                </div>

                                {bundleHotelId && (
                                    <div className="mb-4 flex items-center gap-2.5 rounded-xl border border-violet-200 bg-violet-50 px-4 py-2.5 dark:border-violet-700/50 dark:bg-violet-900/20">
                                        <div className="shrink-0 rounded-lg bg-violet-100 p-1.5 dark:bg-violet-900/40">
                                            <Plane size={14} className="text-violet-600 dark:text-violet-400" />
                                        </div>
                                        <div className="min-w-0 flex-1">
                                            <p className="text-xs font-bold text-violet-700 dark:text-violet-300">{tAll('flights.results.bundleActive')}</p>
                                            <p className="text-[11px] text-violet-600/80 dark:text-violet-400/80">
                                                {tAll('flights.results.bundleBody')}
                                            </p>
                                        </div>
                                        <span className="shrink-0 rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                                            {tAll('flights.results.saveUpTo')}
                                        </span>
                                    </div>
                                )}

                                {isSlowSearch && (
                                    <div className="mb-4 flex items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 px-5 py-4 dark:border-amber-800 dark:bg-amber-950/30">
                                        <div className="h-5 w-5 shrink-0 animate-spin rounded-full border-2 border-amber-400 border-t-transparent" />
                                        <div>
                                            <p className="text-sm font-medium text-amber-700 dark:text-amber-300">Still searching&hellip;</p>
                                            <p className="text-xs text-amber-600/70 dark:text-amber-400/70">{tAll('flights.results.slowHint')}</p>
                                        </div>
                                    </div>
                                )}

                                {revalidating && (
                                    <div role="status" className="mb-4 rounded-full bg-slate-100 px-4 py-2 text-xs font-medium text-slate-600 dark:bg-white/8 dark:text-white/70">
                                        {tAll('flights.results.checkingFare')}
                                    </div>
                                )}

                                {leg === 'return' && (
                                    <ChosenOutbound
                                        offer={offerLeg(tripOffers.find((o) => outboundKey(o) === chosenOutbound)!, 'outbound')}
                                        onChange={() => goToOutbound(null)}
                                    />
                                )}
                                {leg && (
                                    <h2 ref={stepRef} tabIndex={-1} className="mb-3 text-[15px] font-semibold text-slate-900 outline-none md:text-lg dark:text-slate-50">
                                        <span className="font-normal text-slate-500 dark:text-white/55">
                                            {tAll('flights.roundTrip.step', { step: leg === 'outbound' ? 1 : 2 })}
                                        </span>
                                        {' · '}
                                        {tAll(leg === 'outbound' ? 'flights.roundTrip.chooseOutbound' : 'flights.roundTrip.chooseReturn')}
                                    </h2>
                                )}

                                {!checkingReturns && state.status === 'success' && filteredOffers.length === 0 && allOffers.length > 0 ? (
                                    <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-16 text-center dark:border-white/10 dark:bg-slate-900">
                                        <h3 className="font-medium text-slate-900 dark:text-white">{tAll('flights.results.noMatch')}</h3>
                                        <p className="mt-1 text-sm text-slate-500 dark:text-white/50">{tAll('flights.results.noMatchHint')}</p>
                                        <button
                                            type="button"
                                            onClick={resetFilters}
                                            className="mt-3 text-xs text-slate-600 underline underline-offset-2 dark:text-white/70"
                                        >
                                            {tAll('flights.results.clearFilters')}
                                        </button>
                                    </div>
                                ) : (
                                    <FlightResults
                                        offers={filteredOffers}
                                        loading={isLoading || checkingReturns}
                                        loadingLabel={checkingReturns ? tAll('flights.results.checkingFare') : undefined}
                                        onSelect={handlePick}
                                        leg={leg}
                                        checkingOfferId={revalidating}
                                        highlights={highlights}
                                        skeletonCount={8}
                                        // The lounges are those of the trip's first airport.
                                        loungeRoute={leg === 'return' ? null : loungeRoute}
                                        loungesSearch={searchQuery}
                                    />
                                )}
                                {/* Under the flight offers, and apart from them: their sort and
                                    filters never reach it, and its offers never join theirs. */}
                                {flightReferralsVisible() && <RecommendedReferrals query={referralQuery} className="mt-8" />}
                            </div>
                        </div>
                    )}
                </div>
            </main>
        </>
    );
}
