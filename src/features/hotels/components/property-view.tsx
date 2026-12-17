'use client';

/**
 * The property page, as a component.
 *
 * It lived in `page.tsx`, which made that file a client component — and a client component
 * cannot export `generateMetadata`, so the single most indexable page in the site (one per
 * hotel, the whole long tail) shipped with no canonical and no hreflang at all. Moving the
 * client work here leaves the route file free to be a server component that declares them.
 */

import React, { useEffect, useRef, useState, useMemo, Suspense } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { useParams, useSearchParams } from 'next/navigation';
import { getImageProps } from 'next/image';
// The app's router, not next/navigation's: it keeps the visitor's language on the way to the
// checkout, and shows the bar across the top while the checkout loads.
import { useRouter } from '@/i18n/navigation';
import { ArrowLeft, ArrowRight, ChevronLeft, ChevronRight, Sun, Moon } from 'lucide-react';
import { motion, AnimatePresence, useInView } from 'framer-motion';
import { http } from '@/shared/lib/http';
import { CurrencySelector } from '@/shared/components/common/CurrencySelector';
import { NearbyWhenVisible } from './nearby/NearbyWhenVisible';
import { PropertyDescription } from '@/features/hotels/components/property-description';
import { PropertyFaq } from '@/features/hotels/components/property-faq';
import { GuestReviews } from '@/features/hotels/components/guest-reviews';
import { cn } from '@/shared/lib/cn';
import { SECTION_HEADING, SHELL_CAP, SHELL_GUTTER } from '@/shared/lib/layout';
import { RoomSelection, ratesOf, roomPhotosOf, type SelectedOffer } from '@/features/hotels/components/room-selection';
import { StaysMaintenanceNotice } from '@/features/hotels/components/stays-maintenance-notice';
import { StayEditor } from '@/features/search/components/stay-editor';
import { TripRecommendations } from '@/features/recommendations/components/trip-recommendations';
import { propertyRequest } from '@/features/recommendations/lib/build-request';
import { useUserCurrency } from '@/stores/searchStore';
import { withRetailPrice } from '@/features/hotels/types/property.types';
import { checkoutMoney, checkoutExpectedTotal } from '@/features/hotels/lib/checkout-money';
import { convertForDisplay } from '@/shared/lib/currency';
import { useLiveRates } from '@/shared/lib/use-live-rates';
import { formatCurrency } from '@/shared/lib/format';
import { useTheme } from '@/shared/components/ThemeContext';
import type { PropertyApiResponse as SharedPropertyApiResponse } from '@/features/hotels/types/property.types';
import { resolveStayDates } from '@/shared/lib/stay';
import { BRAND, brandTheme } from '@/shared/lib/palette';
import { BRAND_STROKE, BrandStrokeDefs } from '@/shared/components/BrandStroke';

// ─── Types ────────────────────────────────────────────────────────────────────

/**
 * The property endpoint's envelope and content, both from the shared types.
 *
 * This file used to hand-copy both, and the copies had drifted: adding `maintenance`
 * compiled against the shared envelope and then failed here, because this file was
 * reading its own. The shared `HotelContent` now carries the `check_in`/`check_out`
 * fallback pair this page needs, and `amenities` is normalised at the one place below
 * that reads it.
 */
type PropertyApiResponse = SharedPropertyApiResponse;

// ─── Design tokens ────────────────────────────────────────────────────────────

/** The page's one accent — the brand's blue-to-cyan gradient, as on the landing and
 *  search pages. A CSS gradient, so only ever a `background`; strokes take
 *  `BRAND_STROKE` instead. */
const ACCENT = BRAND.gradient;

/**
 * Every colour the page below the Hero paints with, picked by theme rather
 * than a `dark:` variant — same reasoning as `descriptionPalette` next door
 * in `property-description.tsx`, which this now matches instead of
 * overriding with a hardcoded `tone="dark"`.
 *
 * The Hero itself is deliberately not in here. It draws on top of a
 * photograph of unknown brightness behind a fixed dark gradient, not on the
 * page ground — white text and dark-translucent chrome is the legibility
 * choice for that, independent of which theme the rest of the page is in,
 * the same way a photo app's overlay controls don't invert with the system
 * theme either.
 */
function propertyPalette(theme: 'light' | 'dark') {
    const dark = theme === 'dark';
    const brand = brandTheme(theme);
    return {
        // The original CheapestGo palette (`shared/lib/palette.ts`): obsidian /
        // alabaster ground, slate ink.
        bg:          brand.ground,
        title:       brand.title,
        text:        brand.text,
        muted:       brand.muted,
        soft:        dark ? '#cbd5e1' : '#475569',   // slate-300 / slate-600
        hairline:    brand.hairline,
        cardBg:      dark ? 'rgba(255,255,255,.04)' : 'rgba(0,0,0,.03)',
        cardBorder:  dark ? 'rgba(255,255,255,.08)' : 'rgba(0,0,0,.08)',
        iconBg:      dark ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.04)',
        mapStyle:    dark ? 'mapbox://styles/mapbox/dark-v11' : 'mapbox://styles/mapbox/streets-v12',
    };
}

/**
 * The page's column — one edge for every section on it, so the hero's name, the
 * description, the rooms and the bar at the bottom all start on the same line.
 *
 * It is the app shell's, shared with the search page: 16/24px of gutter, capped
 * at 1400px. A stay therefore occupies the same column in the results as it
 * does on its own page, and does not slide sideways when it is opened.
 *
 * A pair of nested elements rather than one, because the cap has to land inside
 * the padding — see `SHELL_GUTTER`. Held here as a component so the four places
 * that need it do not each write the nesting out and get it half right.
 */
function PageColumn({ children, style }: { children: React.ReactNode; style?: React.CSSProperties }) {
    return (
        // A wider gutter than the shared shell — this page reads better with more
        // air down its sides. `cn` lets the wider `sm:`/`lg:` steps win over
        // `SHELL_GUTTER`'s while its `px-5` mobile value stays.
        <div className={cn(SHELL_GUTTER, 'sm:px-12 lg:px-20 xl:px-28')} style={style}>
            <div className={SHELL_CAP}>{children}</div>
        </div>
    );
}

/**
 * A body section that fades and rises 32px as it enters the viewport. No
 * `once` — it replays whichever way you scroll across it, and resets to
 * hidden when it leaves.
 *
 * What is watched and what moves are two different elements. With
 * `whileInView` they were one, so the 32px drop of a section on its way out
 * through the top of the window carried it back over the 15% line, which
 * brought it back in, which lifted it out again: held still with a section's
 * last 60px at the top edge, the description flickered in and out on its own
 * every 150ms. The outer box never moves, so what it reports is where the
 * section is, not where its animation has put it.
 */
function Reveal({ children, className, style }: { children: React.ReactNode; className?: string; style?: React.CSSProperties }) {
    const ref = useRef<HTMLDivElement>(null);
    const inView = useInView(ref, { amount: 0.15 });
    return (
        <div ref={ref}>
            <motion.div
                className={className}
                style={style}
                initial={{ opacity: 0, y: 32 }}
                animate={inView ? { opacity: 1, y: 0 } : { opacity: 0, y: 32 }}
                transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
            >
                {children}
            </motion.div>
        </div>
    );
}

/**
 * The banner's prev/next buttons, which differ only in which edge they sit on.
 *
 * A bare chevron over the photo, not a button — the design's arrows carry no
 * circular backdrop or blur, so the plate the earlier version drew behind them
 * is dropped in favor of a drop-shadow that keeps the glyph legible on a light
 * patch of sky the same way the badge/pill chrome elsewhere on the page does.
 */
const HERO_ARROW: React.CSSProperties = {
    position: 'absolute', top: '50%', transform: 'translateY(-50%)', zIndex: 2,
    width: 44, height: 44, borderRadius: '50%',
    background: 'transparent', border: 'none',
    color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center',
    cursor: 'pointer',
    filter: 'drop-shadow(0 1px 6px rgba(0,0,0,.6))',
};

// ─── Spinner ──────────────────────────────────────────────────────────────────

function Spinner({ size = 32, accent = 'rgba(255,255,255,.2)' }: { size?: number; accent?: string }) {
    return (
        <svg width={size} height={size} viewBox="0 0 24 24" style={{ animation: 'spin .8s linear infinite' }}>
            <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
            <BrandStrokeDefs />
            <circle cx="12" cy="12" r="9" fill="none" stroke={accent} strokeWidth="3" />
            <circle cx="12" cy="12" r="9" fill="none" stroke={BRAND_STROKE} strokeWidth="3" strokeDasharray="16 100" strokeLinecap="round" />
        </svg>
    );
}

// ─── PropertyContent ──────────────────────────────────────────────────────────

type PropertyProps = { initialContent?: PropertyApiResponse['content'] | null };

function PropertyContent({ initialContent }: PropertyProps) {
    const tAll = useTranslations();
    const t = useTranslations('property');
    const params       = useParams();
    const searchParams = useSearchParams();
    const router       = useRouter();
    const { theme, toggleTheme } = useTheme();
    const palette = propertyPalette(theme);

    const hotelId = decodeURIComponent(params.id as string);
    // One derivation of the stay for the whole page: the dates the supplier is asked
    // for, and the night count anything restating the price per night divides by. A
    // link that has been sitting in a chat window names dates in the past, which the
    // supplier simply rejects — so those fall back to a stay that can be booked.
    const { checkIn, checkOut, nights } = resolveStayDates(
        searchParams.get('checkIn'), searchParams.get('checkOut'),
    );
    const adults   = Number(searchParams.get('adults')   ?? 2);
    const children = Number(searchParams.get('children') ?? 0);
    /** How many rooms the search asked for. Checkout books one; it needs to know to say so. */
    const roomsWanted = Math.max(1, Number(searchParams.get('rooms') ?? 1) || 1);

    /** Everything with a price on this page is drawn in the guest's own
     *  currency, not whichever one the supplier happened to quote in. */
    const currency = useUserCurrency();
    // See room-selector: the rates land after the first paint and React cannot see the module
    // object change, so this is what re-prices the page when they do.
    useLiveRates();

    const [data, setData]                     = useState<PropertyApiResponse | null>(null);
    const [loading, setLoading]               = useState(true);
    const [error, setError]                   = useState<string | null>(null);
    const [attempt, setAttempt]               = useState(0);
    /**
     * The offer the guest picked — a room *and* one of its rates.
     * `selectedRoomId` was not enough: the same room comes back several
     * times over at different boards and prices, and only the rate carries
     * the `offerId` that checkout books against.
     */
    const [selectedOffer, setSelectedOffer] = useState<SelectedOffer | null>(null);
    /** Which of the banner images is showing. */
    const [heroIndex, setHeroIndex] = useState(0);
    /** The banner src that has finished decoding — anything else shows the
     *  loading shimmer until its own `onLoad`. */
    const [loadedHeroSrc, setLoadedHeroSrc] = useState<string | null>(null);

    useEffect(() => {
        if (!hotelId) return;
        let cancelled = false;
        setLoading(true);
        setData(null);
        setError(null);
        setSelectedOffer(null);

        const qs = new URLSearchParams();
        qs.set('currency', currency);
        qs.set('checkIn',  checkIn);
        qs.set('checkOut', checkOut);
        if (adults)    qs.set('adults',    String(adults));
        if (children)  qs.set('children',  String(children));

        http.get<PropertyApiResponse>(`/hotels/property/${encodeURIComponent(hotelId)}?${qs.toString()}`)
            .then(res  => { if (!cancelled) setData(res); })
            .catch(err => { if (!cancelled) setError(err.message ?? t('v2.loadFailed')); })
            .finally(()=> { if (!cancelled) setLoading(false); });

        return () => { cancelled = true; };
    }, [hotelId, checkIn, checkOut, adults, children, currency, t, attempt]);

    const content      = data ? data.content : initialContent;
    const rooms        = useMemo(() => data?.rooms?.map(room => ({ ...withRetailPrice(room), rates: room.rates?.map(withRetailPrice) })) ?? [], [data?.rooms]);
    /** Stays are off sale — the rooms are absent for our reason, not the hotel's. */
    const maintenance  = data?.maintenance === true;
    const reviewItems  = data?.reviewItems ?? [];
    const reviewScore  = Number(data?.reviews?.rating ?? 0);
    const reviewCount  = Number(data?.reviews?.reviews_count ?? 0);
    const locale = useLocale();
    /**
     * What else the trip needs in this hotel's city. Never another hotel (build-request.ts).
     * Above the early returns below: a hook after them would change the hook count between renders.
     */
    const recsRequest = useMemo(() => propertyRequest({
        city: content?.city, countryCode: content?.country, checkIn, checkOut, adults, children, currency, locale,
    }), [content?.city, content?.country, checkIn, checkOut, adults, children, currency, locale]);
    const selectedRoom = selectedOffer?.room ?? null;
    const selectedRate = selectedOffer?.rate ?? null;
    const heroImage     = content?.images?.[0] ?? null;
    const allImages     = useMemo(() => content?.images ?? [], [content?.images]);
    /**
     * What the banner pages through: the hotel's own photographs, then every
     * room shot the supplier sent.
     *
     * The room shots used to sit one-per-card, where a card has room for
     * exactly one of them and no way to see the rest. Here a set of six for a
     * single room is something you can actually look through — and the cards
     * keep the hotel photo, which is what they were showing most of the time
     * anyway.
     *
     * De-duplicated because a supplier that has one photograph tends to return
     * it as both the hotel's and the room's.
     */
    const heroImages = useMemo<string[]>(() => {
        // Through `roomPhotosOf`, the same reader the cards use: api-v2 sends the matched ETG
        // room group's pictures as `content.gallery` and leaves `roomPhotos` unset, so reading
        // only the latter left the banner with the hotel's shots while the cards below it
        // showed the rooms.
        const roomShots = rooms.flatMap(roomPhotosOf);
        return Array.from(new Set([...allImages, ...roomShots])).filter(Boolean);
    }, [allImages, rooms]);
    const heroCount = heroImages.length;
    // Clamped rather than trusted: the rooms arrive after the content does, so
    // the set grows under an index that has already been moved.
    const heroShown = heroImages[Math.min(heroIndex, Math.max(0, heroCount - 1))] ?? heroImage;
    const heroLoaded = !!heroShown && loadedHeroSrc === heroShown;
    const heroPicture = heroShown ? getImageProps({
        src: heroShown, alt: content?.name ?? '', width: 1024, height: 768, sizes: '100vw',
    }).props : null;
    // Whole list, not the first five: the description panel draws the row the
    // design shows and keeps the rest behind its own "See all amenities".
    // `hotel_content.amenities` is a JSON column, so the row is not guaranteed to hold an
    // array. api-v2 guards it the same way (`Array.isArray(row.amenities) ? … : []`) and
    // this matches that rather than guessing at how a bare string would be delimited.
    const amenities    = Array.isArray(content?.amenities) ? content.amenities : [];

    const coordinates  = (content?.lat && content?.lng) ? { lat: content.lat, lng: content.lng } : undefined;


    /**
     * A supplier price, as the page shows it: converted into the guest's own currency.
     *
     * Already per night when it arrives — api-v2 divides the stay total before sending, which
     * is v1's contract too. It used to divide here as well, and that was right when the wire
     * carried the stay; doing both would quote a third of the real rate on a three-night trip.
     */
    const toNightly = (price: number, from: string) =>
        convertForDisplay(price, from || 'USD', currency).amount;

    /**
     * The same figure, with the currency it is actually in.
     *
     * Until the rates land nothing is converted, so that is the supplier's currency — and
     * printing the chosen currency's symbol over it would overstate a peso figure twentyfold
     * in won. Every place that prints a price takes both halves from here.
     */
    const nightlyShown = (price: number, from: string) => {
        const shown = convertForDisplay(price, from || 'USD', currency);
        return { amount: shown.amount, currency: shown.currency };
    };

    /**
     * The cheapest night on offer, across every rate of every room — off
     * `ratesOf`, the same list the cards are built from, so the figure in
     * the header is one a card below it actually shows.
     */
    /** What `lowestPrice` is denominated in — see `nightlyShown`. */
    const lowestPriceCurrency = rooms.length > 0
        ? nightlyShown(0, ratesOf(rooms[0])[0]?.currency ?? 'USD').currency
        : currency;

    const lowestPrice = rooms.length > 0
        ? Math.min(...rooms.flatMap(r => ratesOf(r).map(rate => toNightly(rate.price, rate.currency))))
        : null;

    function goCheckout() {
        if (!selectedRoom || !selectedRate) return;
        const p = new URLSearchParams({
            hotelId,
            roomId:     selectedRoom.id,
            offerId:    selectedRate.offerId,
            rateKey:    selectedRate.offerId,
            ...checkoutMoney(selectedRate, currency, nights),
            roomName:   selectedRoom.name,
            hotelName:  content?.name ?? 'Hotel',
        });
        if (checkIn)          p.set('checkIn',      checkIn);
        if (checkOut)         p.set('checkOut',     checkOut);
        if (adults)           p.set('adults',        String(adults));
        if (children)         p.set('children',      String(children));
        if (roomsWanted > 1)  p.set('rooms',         String(roomsWanted));
        // Only when the browser did no converting, so the server's quote is compared with a
        // figure from the same source rather than from a second set of exchange rates.
        const expected = checkoutExpectedTotal(selectedRate, currency, nights);
        if (selectedRate.retail?.currency === currency) {
            p.set('expectedChargedTotal', String(selectedRate.retail.total));
            p.set('totalPrice', String(selectedRate.retail.total));
        } else if (!selectedRate.retail && expected) p.set('expectedTotal', expected);
        if (content?.address) p.set('hotelAddress',  content.address);
        if (content?.city)    p.set('hotelCity',     content.city);
        if (content?.country) p.set('hotelCountry',  content.country);
        if (allImages[0])     p.set('hotelImage',    allImages[0]);
        router.push(`/checkout?${p.toString()}`);
    }

    /**
     * No `fontFamily` here on purpose: the page inherits `font-sans` off the
     * body, which is what the search page does and what makes the two read as
     * one product.
     *
     * It used to name `--font-jakarta` — a *second* next/font instance of Plus
     * Jakarta Sans that the layout used to load beside `--font-plus-jakarta`, the one
     * `font-sans` is bound to. Same family, separately hosted and separately
     * fetched, and pinned here at a fixed weight range while the shell's is
     * variable across 400–800. Inheriting drops the duplicate rather than
     * matching it.
     */
    const rootStyle: React.CSSProperties = {
        minHeight: '100vh',
        background: palette.bg,
        color: palette.text,
    };

    if (loading && !content) {
        return (
            <div style={{ ...rootStyle, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Spinner accent={palette.hairline} />
            </div>
        );
    }

    /**
     * A content record that exists but has no name is not a property page.
     *
     * Every section here is gated on the field it draws — the hero on `images`, the heading on
     * `name`, the map on coordinates, the rooms on rates — so a thin record does not fail, it
     * *empties*: each section hides itself and the page renders as a blank screen carrying
     * nothing but the amenity chips and the FAQ, which are the only two that are ungated. That
     * is what was reported on 2026-12-04, and it reads as a broken site rather than as a
     * property we have no content for.
     *
     * The FAQ made it worse by answering in a sentence with a hole in it — “Does  have
     * parking?” — because its template interpolates the same missing name.
     *
     * `name` is the test because it is the one field every other part of the page assumes: the
     * heading, the hero's alt text, the document title and all six name-bearing questions. With
     * it we can draw a thin page honestly; without it there is nothing to draw.
     */
    if (error || !content?.name?.trim()) {
        return (
            <div style={{ ...rootStyle, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24 }}>
                <p style={{ color: palette.muted, textAlign: 'center' }}>{error ?? t('v2.notFound')}</p>
                {error && <button onClick={() => setAttempt(n => n + 1)}>{tAll('common.retry')}</button>}
                <button
                    onClick={() => router.back()}
                    style={{ padding: '10px 22px', borderRadius: 100, border: 'none', background: ACCENT, color: '#fff', fontWeight: 700, fontSize: 20, cursor: 'pointer' }}
                >
                    {tAll('property.v2.goBack')}
                </button>
            </div>
        );
    }

    return (
        <div style={rootStyle}>

            {/* ── Hero ──────────────────────────────────────────────────────── */}
            {/* Full screen from tablet up; on phones a shorter banner so the
                price and details start within the first screen instead of
                a whole viewport of photo. `svh` keeps it steady while the
                mobile URL bar shows and hides. */}
            <div
                className="h-[58svh] min-h-[380px] md:h-screen md:min-h-[320px]"
                // While a photo animates (scale + drift) the browser draws it on its
                // own GPU layer, and `overflow: hidden` alone clips that layer on a
                // rounded pixel edge — at a fractional banner height (58svh) a 1px
                // strip of the undarkened photo shows along the bottom. Making the
                // banner a layer itself (`translateZ`) and clipping with a
                // clip-path keeps every child clipped on the same edge.
                style={{ position: 'relative', overflow: 'hidden', clipPath: 'inset(0)', transform: 'translateZ(0)', isolation: 'isolate' }}
            >
                {/* The plate every image sits on: a dark ground, and while the
                    current src is still decoding, a slow shimmer over it so a
                    blank banner never reads as "broken". */}
                <div style={{ position: 'absolute', inset: 0, background: '#22383A' }}>
                    {heroShown && !heroLoaded && (
                        <motion.div
                            style={{ position: 'absolute', inset: 0, background: 'rgba(255,255,255,0.05)' }}
                            initial={{ opacity: 0.25 }}
                            animate={{ opacity: [0.25, 0.75, 0.25] }}
                            transition={{ duration: 1.5, repeat: Infinity, ease: 'easeInOut' }}
                        />
                    )}
                </div>

                {/* One image at a time, keyed by src. The incoming photo fades up
                    from a slight over-scale once it has decoded; the outgoing one
                    fades and drifts a touch opposite the paging direction. The
                    over-scale on both keeps the drift from baring the dark plate
                    at the edge. */}
                {heroShown && heroPicture && (
                    <AnimatePresence initial={false}>
                        <motion.img
                            key={heroShown}
                            src={heroPicture.src}
                            srcSet={heroPicture.srcSet}
                            sizes={heroPicture.sizes}
                            alt={content.name ?? ''}
                            fetchPriority="high"
                            onLoad={() => setLoadedHeroSrc(heroShown)}
                            // Fade and zoom only, never a sideways drift: the drift (18px)
                            // outran the zoom's overhang (~8–12px on a phone), baring a
                            // strip of the dark plate along the banner's edge mid-slide.
                            // A scale that never drops below 1 always covers the frame.
                            initial={heroIndex === 0 ? false : { opacity: 0, scale: 1.06 }}
                            animate={{ opacity: heroIndex === 0 || heroLoaded ? 1 : 0, scale: heroIndex === 0 || heroLoaded ? 1 : 1.06 }}
                            exit={{ opacity: 0, scale: 1.04 }}
                            transition={{
                                opacity: { duration: 0.5, ease: 'easeInOut' },
                                scale:   { duration: 0.7, ease: 'easeOut' },
                            }}
                            style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }}
                        />
                    </AnimatePresence>
                )}
                {/* Deeper and reaching further up than before — the name and
                    address below are now twice their old size, and need more
                    of the photo's bottom darkened to stay legible over it. */}
                {/* Bottom edge overshoots by 2px (clipped by the banner) so no
                    sliver of the moving photo can peek out under the shade. */}
                <div style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: -2, background: 'linear-gradient(180deg,rgba(2,6,23,.18) 0%,rgba(2,6,23,.42) 35%,rgba(2,6,23,.96) 100%)' }} />

                {/* Back. Over the photo rather than in the page below it — the
                    banner is the first thing on screen, and a control to leave
                    should not be something you scroll to find. */}
                <button
                    onClick={() => router.back()}
                    aria-label={t('v2.goBack')}
                    className="left-5 sm:left-8 lg:left-12"
                    style={{
                        position: 'absolute', top: 20, zIndex: 2,
                        width: 44, height: 44, borderRadius: '50%',
                        background: 'rgba(2,6,23,.45)', backdropFilter: 'blur(8px)',
                        color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center',
                        cursor: 'pointer',
                    }}
                >
                    <ArrowLeft size={20} />
                </button>

                {/* Top-right controls: the currency picker, then the theme
                    toggle — both drawn as the same 44px circle as the back
                    button on the opposite corner. The theme toggle flips the
                    real app-wide theme (see `propertyPalette` above): the Hero
                    itself stays as drawn regardless, everything below it
                    switches. */}
                <div
                    className="right-5 sm:right-8 lg:right-12"
                    style={{ position: 'absolute', top: 20, zIndex: 3, display: 'flex', alignItems: 'center', gap: 10 }}
                >
                    <CurrencySelector
                        align="right"
                        iconOnly
                        triggerClassName="h-11 w-11 md:h-11 md:w-11 backdrop-blur-md"
                        chrome={{
                            surface: 'rgba(2,6,23,.45)',
                            border:  'transparent',
                            text:    '#fff',
                            menu:    'rgba(15,23,42,.96)',
                            hover:   'rgba(255,255,255,.12)',
                            shadow:  '0 24px 55px -18px rgba(0,0,0,.7)',
                        }}
                    />
                    <button
                        onClick={toggleTheme}
                        aria-label={theme === 'dark' ? t('v2.switchToLight') : t('v2.switchToDark')}
                        title={theme === 'dark' ? t('v2.lightMode') : t('v2.darkMode')}
                        style={{
                            width: 44, height: 44, borderRadius: '50%', border: 'none',
                            background: 'rgba(2,6,23,.45)', backdropFilter: 'blur(8px)',
                            color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center',
                            cursor: 'pointer',
                        }}
                    >
                        {theme === 'dark' ? <Sun size={19} /> : <Moon size={19} />}
                    </button>
                </div>

                {/* Pagination arrows. Only once there is more than one
                    photograph to page through — a single-image banner with
                    arrows and a lone dot is chrome promising something it
                    cannot do. The idle pulse is a continuous, gentle scale
                    loop rather than a hover/press-only cue — it's the one
                    place on the page drawing the eye to "there's more here"
                    before any interaction at all. */}
                {heroCount > 1 && (
                    <>
                        <motion.button
                            onClick={() => setHeroIndex(i => (i - 1 + heroCount) % heroCount)}
                            aria-label={t('v2.previousPhoto')}
                            className="left-5 sm:left-8 lg:left-12"
                            style={HERO_ARROW}
                            animate={{ scale: [1, 1.12, 1] }}
                            transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
                        >
                            <ChevronLeft size={34} strokeWidth={2.25} />
                        </motion.button>
                        <motion.button
                            onClick={() => setHeroIndex(i => (i + 1) % heroCount)}
                            aria-label={t('v2.nextPhoto')}
                            className="right-5 sm:right-8 lg:right-12"
                            style={HERO_ARROW}
                            animate={{ scale: [1, 1.12, 1] }}
                            transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut', delay: 0.15 }}
                        >
                            <ChevronRight size={34} strokeWidth={2.25} />
                        </motion.button>
                    </>
                )}

                {/* Name + location, and the dots under them. The photo stays
                    full-bleed; only the type over it takes the column, so the
                    hotel's name starts on the same line as the price under it.
                    The dots sit under the address rather than floating mid-photo,
                    centered on the whole banner rather than the column, which is
                    why they sit outside PageColumn. */}
                <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingBottom: 'clamp(28px,4.5vw,52px)', display: 'flex', flexDirection: 'column', gap: 14 }}>
                    <PageColumn>
                        {/* Twice the previous size on both — clamp bounds
                            doubled, not just the fluid step between them, so
                            the floor and ceiling grow with it too. */}
                        <h1 style={{ fontWeight: 500, fontSize: 'clamp(26px,5.2vw,60px)', letterSpacing: '-0.02em', color: '#fff', textShadow: '0 4px 20px rgba(0,0,0,.4)' }}>
                            {content.name}
                        </h1>
                        {/* The street address, as the design has it, and only
                            falling back to city/country when the supplier sent
                            no address at all — the two together read as a
                            duplicate whenever the address already names the
                            city, which it usually does. */}
                        <div style={{ fontSize: 28, color: 'rgba(255,255,255,.9)', marginTop: 4, textShadow: '0 2px 12px rgba(0,0,0,.45)' }}>
                            {content.address || [content.city, content.country].filter(Boolean).join(', ')}
                        </div>
                    </PageColumn>

                    {/* Dots — one per photograph, however many there are. An 8px dot is
                        drawn and a 24px square is tapped (the `before:` box); on a phone
                        the gap opens to 16px so neighbouring targets meet, not overlap. */}
                    {heroCount > 1 && (
                        <div className="mx-auto flex max-w-full gap-4 overflow-x-auto px-3 py-2 md:gap-2" style={{ zIndex: 2 }}>
                            {heroImages.map((src, i) => (
                                <button
                                    key={src}
                                    onClick={() => setHeroIndex(i)}
                                    aria-label={`Photo ${i + 1} of ${heroCount}`}
                                    aria-current={i === heroIndex || undefined}
                                    className="relative shrink-0 before:absolute before:-inset-2 before:content-['']"
                                    style={{
                                        width: 8, height: 8, borderRadius: '50%',
                                        border: 'none', padding: 0, cursor: 'pointer',
                                        background: i === heroIndex ? '#fff' : 'rgba(255,255,255,.45)',
                                        transition: 'background .2s ease',
                                    }}
                                />
                            ))}
                        </div>
                    )}
                </div>
            </div>

            {/* ── Body ──────────────────────────────────────────────────────── */}
            <PageColumn style={{ paddingTop: 'clamp(20px,4vw,40px)', paddingBottom: 96 }}>

                {/* ── Description ────────────────────────────────────────────
                    The rate, the desk's hours, what the stay comes with, and
                    the supplier's own write-up — drawn straight onto the page
                    ground, with no plate of its own, as the design has it.

                    It replaces two blocks that were the same information split
                    across the page and half-told: a price row whose chips
                    stopped at five amenities with no way to reach the rest, and
                    a paragraph cut at 300 characters with an ellipsis and no
                    way to open it. Both now disclose in place.

                    `tone={theme}` rather than a hardcoded `"dark"` — the page
                    ground now follows the app theme (`propertyPalette`
                    above), so the section it sits on does too. */}
                {/* A soft handoff from the full-bleed banner into the page's
                    own column. */}
                <Reveal>
                    <PropertyDescription
                        className="mb-8"
                        tone={theme}
                        price={lowestPrice}
                        loadingPrice={loading}
                        currency={lowestPriceCurrency}
                        rating={reviewScore}
                        checkInTime={content.check_in_time ?? content.check_in}
                        checkOutTime={content.check_out_time ?? content.check_out}
                        amenities={amenities}
                        amenityGroups={content.amenityGroups}
                        description={content.description}
                    />
                </Reveal>

                {/* ── Rooms, and what is around them ─────────────────────────
                    Two even columns, as the design lays them out — the room
                    cards on the left, the map on the right — stacking below
                    `lg` where neither half has the width to be half of anything.

                    Each side spans the same three rows as a subgrid: headings,
                    then the cards and the map, then the pager and the place
                    strip. Sharing the middle row is what puts the map's top on
                    the first card's top and its bottom on the last card's
                    bottom, however tall the filter row above them wraps. */}
                <Reveal className="grid grid-cols-1 gap-10 lg:grid-cols-2 lg:gap-x-9 lg:gap-y-4">

                {/* ── Room selection ─────────────────────────────────────────
                    The design's own section: a filter row over a stack of
                    plates, each carrying a photo, the rate's features and its
                    price. It replaces a hand-rolled list with no filters, no
                    photo, and a rate's features shown as at most two badges.

                    The photo is the hotel's own — suppliers return rates, not
                    room photography — which is why one picture runs across the
                    cards rather than a different one per room. The amenity list
                    is the hotel's for the same reason, and is read only by rates
                    that carry none of their own. */}
                {/* In place of the room cards, not above them: during maintenance there are
                    no rates to pick, and an empty rate list beneath a notice reads as a hotel
                    with nothing left rather than a supplier we have stopped calling. */}
                {loading ? (
                    <section id="rooms-section" role="status" className="min-h-96 min-w-0">
                        {tAll('hotels.results.loadingPrices')}
                    </section>
                ) : maintenance ? (
                    <section id="rooms-section" className="min-w-0">
                        <StaysMaintenanceNotice compact />
                    </section>
                ) : rooms.length === 0 ? (
                    <section id="rooms-section" className="min-w-0 space-y-3">
                        <p>{data?.ratesFailed ? t('rooms.ratesFailed') : t('rooms.noRooms')}</p>
                        {data?.ratesFailed
                            ? <button className="underline" onClick={() => setAttempt(n => n + 1)}>{tAll('common.retry')}</button>
                            : <StayEditor tone={theme} value={{ checkIn, checkOut, adults, children, rooms: roomsWanted }}
                                actionLabel={t('rooms.changeDates')} onApply={stay => {
                                    const qs = new URLSearchParams(searchParams.toString());
                                    for (const [key, value] of Object.entries(stay)) qs.set(key, String(value));
                                    router.replace(`/property/${encodeURIComponent(hotelId)}?${qs}`);
                                }} />}
                    </section>
                ) : (
                <RoomSelection
                    id="rooms-section"
                    className="min-w-0 lg:row-span-3 lg:grid lg:grid-cols-1 lg:grid-rows-subgrid"
                    tone={theme}
                    rooms={rooms}
                    image={heroImage}
                    images={allImages}
                    hotelAmenities={amenities}
                    nights={nights}
                    checkIn={checkIn}
                    occupancy={{ adults, children }}
                    currency={currency}
                    propertySections={content.roomPolicySections}
                    additionalInfo={content.additionalInfo}
                    selectedOfferId={selectedRate?.offerId ?? null}
                    onSelect={(offer) => setSelectedOffer(
                        prev => prev?.rate.offerId === offer.rate.offerId ? null : offer,
                    )}
                />
                )}

                {/* ── Nearby places ────────────────────────────────────────── */}
                {coordinates && !loading && (
                    <section className="flex min-w-0 flex-col gap-4 lg:row-span-3 lg:grid lg:grid-cols-1 lg:grid-rows-subgrid">
                        {/* `grid-cols-1` is a `minmax(0, 1fr)` column: left `auto`,
                            the column would size itself to the place strip's whole
                            scrolling row and push the map off the page. */}
                        <h2 className={SECTION_HEADING} style={{ color: palette.title }}>{t('v2.nearbyPlaces')}</h2>
                        {/* The map fills the cards' row, but no taller than the
                            window: beside a long page of rooms it holds still
                            under the top edge while the rooms scroll past. */}
                        <NearbyWhenVisible
                            className="contents"
                            mapClassName="lg:sticky lg:top-6 lg:h-[min(100%,calc(100vh_-_3rem))] lg:min-h-80 lg:self-start"
                            coordinates={coordinates}
                            hotelName={content?.name ?? ''}
                            palette={palette}
                        />
                    </section>
                )}
                </Reveal>

                {/* ── FAQ ──────────────────────────────────────────────────────
                    v1's questions, answered from this hotel's own data: its
                    hours, what it has, and what it asks a guest to know. After
                    the rooms, as v1 has it, so the questions a guest has about
                    booking sit right under the rates. The amenity groups are
                    read too: a parking or pool fact can sit in a group without
                    reaching the flat list. */}
                <Reveal className="mt-14 sm:mt-16">
                    <PropertyFaq
                        tone={theme}
                        propertyName={content.name ?? ''}
                        checkInTime={content.check_in_time ?? content.check_in}
                        checkOutTime={content.check_out_time ?? content.check_out}
                        facilities={[
                            ...amenities,
                            ...(content.amenityGroups ?? []).flatMap(g => [...g.amenities, ...g.nonFree]),
                        ]}
                        importantInfo={content.additionalInfo}
                    />
                </Reveal>

                {/* ── Grokbot ─────────────────────────────────────────────────
                    Things to do, mobile data, transfers for this city. Partner
                    offers only, and never a hotel: this page sells one. Renders
                    nothing until there are picks. */}
                <TripRecommendations request={recsRequest} className="mt-14 sm:mt-16" />

                {/* ── Guest reviews ────────────────────────────────────────────
                    The hotel's score and every written review api-v2 sent with
                    it, with v1's sort and "Load more". Hidden only when there is
                    neither a score nor a review. */}
                {(reviewScore > 0 || reviewItems.length > 0) && (
                    <Reveal className="mt-14 sm:mt-16">
                        <GuestReviews tone={theme} rating={reviewScore} count={reviewCount} items={reviewItems} />
                    </Reveal>
                )}
            </PageColumn>

            {/* ── Floating checkout ─────────────────────────────────────────────
                Only once a room is picked — a single pill held to the corner of
                the window, not a bar docked across it. It slides up as the
                selection lands and drops back out when it is cleared. The
                persistent "starting from" price the old docked bar carried is
                already at the top of the page, in the description panel. */}
            <AnimatePresence>
                {selectedRoom && selectedRate && (
                    <motion.button
                        key="checkout-fab"
                        onClick={goCheckout}
                        initial={{ opacity: 0, y: 24 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: 24 }}
                        transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                        // Below `lg`: on the left, clear of the bottom nav — `bottom-20` sat
                        // 2px under it — and of the support launcher, which rides above the
                        // nav on the right. From `lg`: in the corner, but inset past the
                        // launcher, which held the arrow end of this button under it.
                        className="fixed left-4 bottom-[calc(env(safe-area-inset-bottom,0px)+92px)] z-40 px-5 py-3.5 text-base sm:px-[26px] sm:py-[15px] sm:text-lg lg:left-auto lg:right-24 lg:bottom-8"
                        style={{
                            display: 'flex', alignItems: 'center', gap: 10,
                            borderRadius: 100, border: 'none',
                            background: ACCENT, color: '#fff', fontWeight: 700,
                            cursor: 'pointer', whiteSpace: 'nowrap',
                            boxShadow: '0 20px 46px -12px rgba(37,99,235,.55)',
                        }}
                    >
                        {tAll('landing.hero.checkOut')}
                        <span style={{ fontWeight: 600, opacity: 0.85 }}>
                            {(() => {
                                const shown = nightlyShown(selectedRate.price, selectedRate.currency);
                                return formatCurrency(shown.amount, shown.currency);
                            })()}/night
                        </span>
                        <ArrowRight size={18} />
                    </motion.button>
                )}
            </AnimatePresence>
        </div>
    );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export function PropertyView({ initialContent }: PropertyProps = {}) {
    const { theme } = useTheme();
    return (
        <Suspense
            fallback={
                <div style={{ minHeight: '100vh', background: propertyPalette(theme).bg, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <Spinner accent={propertyPalette(theme).hairline} />
                </div>
            }
        >
            <PropertyContent initialContent={initialContent} />
        </Suspense>
    );
}
