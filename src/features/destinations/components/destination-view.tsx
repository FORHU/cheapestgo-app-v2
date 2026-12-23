'use client';

/**
 * A destination landing page, as a component.
 *
 * It lived in `page.tsx`, which made that file a client component — and a client component
 * cannot export `generateMetadata`, so the page declared no canonical and no hreflang.
 */

import Image from 'next/image';
import { POPULAR_DESTINATIONS, destinationName, destinationSearchBody, destinationSearchParams } from '@/shared/lib/destinations';
import { useTranslations } from 'next-intl';
import React, { useEffect, useState, use } from 'react';
import { Header } from '@/shared/components/header';
import { useUserCurrency } from '@/shared/stores/search.store';
import { HotelResults } from '@/features/hotels/components/hotel-results';
import { searchFrames, framedHotels } from '@/features/hotels/lib/search-stream';
import type { HotelResult } from '@/features/hotels/components/hotel-card';
import { Link } from '@/i18n/navigation';
import { MapPin } from 'lucide-react';
import { defaultStay, resolveStayDates } from '@/shared/lib/stay';
import { StayEditor, type Stay } from '@/features/search/components/stay-editor';
import { useTheme } from '@/shared/components/ThemeContext';

/** Convert "bali-indonesia" -> "Bali, Indonesia" */
function slugToDestination(slug: string): string {
    return slug
        .split('-')
        .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
        .join(' ');
}

/**
 * Whether the supplier has priced this stay in this search.
 *
 * The stream sends the stays api-v2 already holds first, marked `priceLoading`, carrying
 * whatever price they last had. Those are the catalogue, not an answer: a stay the supplier
 * then has nothing for opens on "No rooms available". A stay counts once the supplier has
 * priced it — on an availability card (`priceLoading: false`) or in a `prices` frame.
 */
function isPriced(hotel: Partial<HotelResult> & { priceLoading?: boolean }): boolean {
    return hotel.priceLoading !== true && Number(hotel.price) > 0;
}

interface Props {
    params: Promise<{ slug: string }>;
}

export function DestinationView({ params }: Props) {
    const tAll = useTranslations();
    const currency = useUserCurrency();
    const { slug } = use(params);

    // `destination` is what the hotel search is asked for, in English; `placeName` is what the
    // reader sees, in the page's language.
    // A popular destination is searched by its own name and country (`destinationSearchBody`), not
    // by a name rebuilt from the URL: "ho-chi-minh" read "Ho Chi Minh", which found no stays.
    const place = POPULAR_DESTINATIONS.find((p) => p.id === slug);
    const destination = place?.city ?? slugToDestination(slug);
    const placeName = destinationName(tAll, slug, destination);
    const cover = place?.imagePath;
    const placeQuery = place ? destinationSearchBody(place) : { destination };
    const placeParams = place ? destinationSearchParams(place) : { destination };
    // The Default Stay, next Friday to Sunday, as every other hotel link quotes. This page asked
    // for tomorrow, where the supplier has next to nothing (see `earliestBookableDay`): most stays
    // came back unpriced, and the ones opened from here said "No rooms available".
    // The visitor can change it (`StayEditor`, below); each change searches again, live.
    const [stay, setStay] = useState<Stay>(() => ({ ...defaultStay(), adults: 2, children: 0, rooms: 1 }));
    const { checkIn, checkOut, adults, children, rooms } = stay;
    const { theme } = useTheme();

    const [hotels, setHotels]   = useState<HotelResult[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError]     = useState<string | null>(null);

    const searchQs = new URLSearchParams({
        ...placeParams,
        checkIn,
        checkOut,
        adults:   String(adults),
        children: String(children),
        rooms:    String(rooms),
    }).toString();

    /**
     * The stays, as they arrive.
     *
     * This page used to await `/hotels/search`, which answers only once the supplier has —
     * 7–15s, measured against production on 2026-12-04. A destination landing page showing
     * nothing for fifteen seconds is the whole page showing nothing, because the stays are
     * what it is for. `/hotels/search/stream` sends the ones api-v2 already holds first, in
     * about half a second, then the supplier's prices, then what the first pass missed.
     *
     * The same endpoint the search page has read since before this page existed.
     */
    useEffect(() => {
        const ctrl = new AbortController();
        let cancelled = false;
        setLoading(true);
        setError(null);
        setHotels([]);

        void (async () => {
            // Kept by id, because a stay is sent more than once: unpriced first, then priced.
            const byId = new Map<string, HotelResult>();
            // Only the stays the supplier priced are shown. The rest stay out of the list, so
            // nothing on this page links to a hotel with no rooms to book for these dates.
            const show = () => {
                if (cancelled) return;
                const priced = [...byId.values()].filter(isPriced);
                setHotels(priced.map(hotel => hotel.retail
                    ? { ...hotel, price: hotel.retail.nightly, currency: hotel.retail.currency } : hotel));
                // The first priced stay is an answer, so the page stops saying it is busy even
                // though more is still coming.
                if (priced.length > 0) setLoading(false);
            };
            let pricesFailed = false;

            try {
                const query = { ...placeQuery, checkIn, checkOut, currency, adults, children, rooms };
                for await (const frame of searchFrames(query, { signal: ctrl.signal })) {
                    if (cancelled) return;

                    switch (frame.type) {
                        // Off sale, which carries no stays. Read before the list, or it renders
                        // as a destination with nothing in it.
                        case 'maintenance':
                            byId.clear();
                            show();
                            return;

                        case 'instant':
                        case 'hotels': {
                            for (const h of framedHotels<HotelResult & { priceLoading?: boolean }>(frame)) {
                                const id = h.id ?? h.hotelId;
                                if (id) byId.set(id, { ...byId.get(id), ...h, id });
                            }
                            show();
                            break;
                        }

                        // The supplier's answer for stays first sent unpriced.
                        case 'prices': {
                            for (const p of framedHotels<HotelResult & { hotelId: string }>(frame)) {
                                const prev = byId.get(p.hotelId);
                                if (prev) byId.set(p.hotelId, { ...prev, ...p, id: prev.id, priceLoading: false });
                            }
                            show();
                            break;
                        }

                        // The supplier had nothing for these dates.
                        case 'remove':
                            for (const id of frame.ids ?? []) byId.delete(String(id));
                            show();
                            break;

                        // Names and pictures for stays the catalogue held neither for.
                        case 'content': {
                            const patches = frame.data;
                            if (patches && typeof patches === 'object') {
                                for (const [id, patch] of Object.entries(patches as Record<string, Partial<HotelResult>>)) {
                                    const prev = byId.get(id);
                                    if (prev) byId.set(id, { ...prev, ...patch, id: prev.id });
                                }
                            }
                            show();
                            break;
                        }

                        case 'error':
                            throw new Error(frame.message ?? 'Search failed');

                        // Emitted before the collecting pass, not after it. `collecting` means
                        // the stream stays open; returning here would drop the rest.
                        case 'done':
                            pricesFailed = Boolean(frame.tgxFailed || frame.tgxUnanswered);
                            if (!frame.collecting) return;
                            break;
                    }
                }
            } catch (err) {
                // An abort is this effect being cleaned up, not a search that failed.
                if (cancelled || ctrl.signal.aborted) return;
                // Stays already on screen are real; only an empty failure is worth reporting.
                if (![...byId.values()].some(isPriced)) setError((err as Error).message ?? 'Search failed');
            } finally {
                // Nothing priced because the supplier did not answer is not "no hotels here".
                if (!cancelled && pricesFailed && ![...byId.values()].some(isPriced)) {
                    setError(tAll('property.rooms.ratesFailed'));
                }
                if (!cancelled) setLoading(false);
            }
        })();

        return () => { cancelled = true; ctrl.abort(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [slug, checkIn, checkOut, adults, children, rooms]);

    return (
        <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950">
            <Header />

            {/* Hero */}
            <div className="relative bg-gradient-to-br from-blue-700 to-indigo-800 text-white py-16 px-4 text-center overflow-hidden">
                {cover && <Image src={cover} alt="" fill sizes="100vw" loading="eager" fetchPriority="high" className="object-cover" />}
                <div className={cover ? 'absolute inset-0 bg-slate-950/65' : 'absolute inset-0 bg-black/20'} />
                <div className="relative max-w-2xl mx-auto space-y-3">
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-white/20 rounded-full text-xs font-medium backdrop-blur-sm">
                        <MapPin size={11} />
                        {tAll('destinations.singular')}
                    </div>
                    <h1 className="text-4xl md:text-5xl font-bold drop-shadow-lg">{placeName}</h1>
                    <p className="text-white/80 text-sm">
                        {tAll('destinations.hotelsAvailableFor', { from: checkIn, to: checkOut })}
                    </p>
                </div>
            </div>

            {/* Results */}
            <main className="flex-1 px-4 py-8 max-w-[1200px] mx-auto w-full">
                {/* Breadcrumb */}
                <nav className="text-xs text-slate-400 dark:text-slate-500 mb-6">
                    <Link href="/" className="hover:text-blue-500 transition-colors">{tAll('property.breadcrumbHome')}</Link>
                    <span className="mx-1.5">›</span>
                    <span>{tAll('destinations.plural')}</span>
                    <span className="mx-1.5">›</span>
                    <span className="text-slate-600 dark:text-slate-300">{placeName}</span>
                </nav>

                {/* The stay being searched, changeable. Same control as the search page's bar; a
                    date the supplier cannot sell (today, tomorrow) falls back to the Default Stay,
                    as it does there. The hotels opened from here carry the stay with them. */}
                <div className="mb-6">
                    <StayEditor tone={theme} value={stay} labelAlways onApply={next => {
                        const dates = resolveStayDates(next.checkIn, next.checkOut);
                        setStay({ ...next, checkIn: dates.checkIn, checkOut: dates.checkOut });
                    }} />
                </div>

                <HotelResults
                    hotels={hotels}
                    loading={loading}
                    error={error}
                    destination={destination}
                    searchQs={searchQs}
                />
            </main>

        </div>
    );
}
