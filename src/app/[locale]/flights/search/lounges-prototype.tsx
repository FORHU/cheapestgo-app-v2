'use client';

/**
 * PROTOTYPE — throwaway. Delete once the Airport lounges section is built
 * (docs/superpowers/plans/2026-12-17-airport-lounges.md, Task 11), together with its two mounts in
 * flight-search-client.tsx and shared/components/prototype-switcher.tsx.
 *
 * Question: what should LoungePair's lounges look like under the flight results?
 * Four variants of the section on the real /flights/search page, switched with `?variant=A`…`D`,
 * the floating bar, or the ← → keys:
 *   A  Compact rows — the design the spec and plan describe
 *   B  Photo cards you swipe
 *   C  One line per airport that opens a list
 *   D  Tabs per airport
 *
 * Made-up lounges (LoungePair's Airport Discovery API is not open to us yet): five where the trip
 * flies out (more than three, so "See all" shows; one has no price, two no photo), two where a
 * round trip flies home. Photos are stand-ins from public/images. English only. Every link opens
 * the airport's real LoungePair page with ?ref=cheapestgo. Drawn only on a development server.
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import { useSearchParams } from 'next/navigation';
import { useLocale } from 'next-intl';
import { ChevronLeft, ChevronRight, ExternalLink, Sofa, X } from 'lucide-react';
import type { ReferralFlightsQuery } from '@/features/referrals/api/referral-flights.api';
import { POPULAR_AIRPORTS } from '@/features/search/lib/popular-airports';
import { cn } from '@/shared/lib/cn';
import { convertForDisplay } from '@/shared/lib/currency';
import { useLiveRates } from '@/shared/lib/use-live-rates';
import { useUserCurrency } from '@/shared/stores/search.store';
import { PrototypeSwitcher } from '@/shared/components/prototype-switcher';
import { useBrandName } from '@/shared/components/BrandProvider';

// ─── Made-up data ─────────────────────────────────────────────────────────────

interface ProtoLounge {
    id: string;
    name: string;
    terminal: string | null;
    location: string | null;
    image: string | null;
    usd: number | null;
}

interface ProtoAirport {
    code: string;
    city: string | null;
    leg: 'outbound' | 'return';
    lounges: ProtoLounge[];
}

type Made = Omit<ProtoLounge, 'id'>;

/** Cheapest first, unpriced last, as api-v2 will answer. */
const FLYING_OUT: Made[] = [
    { name: 'Terrace Lounge', terminal: 'Terminal 2', location: null, image: '/images/destinations/airport-dusk.webp', usd: 28 },
    { name: 'Garden Lounge', terminal: 'Terminal 3', location: 'Airside, level 4', image: '/images/destinations/downtown-dusk.webp', usd: 30 },
    { name: 'Skyline Lounge', terminal: 'Terminal 1', location: null, image: null, usd: 35 },
    { name: 'Harbour Lounge', terminal: 'Terminal 3', location: 'Airside, near gate 112', image: '/images/destinations/dubai.jpg', usd: 42 },
    { name: 'Runway Lounge', terminal: 'Terminal 1', location: 'Near gate 7', image: null, usd: null },
];

const FLYING_HOME: Made[] = [
    { name: 'Harbour Lounge', terminal: 'Terminal 1', location: 'Airside, near gate 11', image: '/images/destinations/hong-kong.jpg', usd: 39 },
    { name: 'Skyline Lounge', terminal: 'Terminal 2', location: null, image: null, usd: 45 },
];

const cityOf = (code: string): string | null => {
    const known = POPULAR_AIRPORTS.find(a => a.code === code);
    return known ? known.title.replace(/\s*\([A-Z]{3}\)$/, '') : null;
};

function protoAirports(query: ReferralFlightsQuery | null): ProtoAirport[] {
    if (!query) return [];
    const make = (code: string, leg: ProtoAirport['leg'], made: Made[]): ProtoAirport => ({
        code, leg, city: cityOf(code), lounges: made.map((m, i) => ({ ...m, id: `${code}-${i + 1}` })),
    });
    const airports = [make(query.origin, 'outbound', FLYING_OUT)];
    if (query.returnDate && query.destination !== query.origin) airports.push(make(query.destination, 'return', FLYING_HOME));
    return airports;
}

// ─── Shared bits (words, links, prices) ──────────────────────────────────────

const ROWS = 3;
const airportName = (a: ProtoAirport) => (a.city ? `${a.city} (${a.code})` : a.code);
const legHeading = (a: ProtoAirport) => (a.leg === 'outbound' ? `Flying out of ${airportName(a)}` : `Flying home from ${airportName(a)}`);
const metaOf = (l: ProtoLounge) => [l.terminal, l.location].filter(Boolean).join(' · ');
/**
 * The real section goes through /go/loungepair, which adds the tag for the build's brand;
 * LoungePair is not a partner there yet, so here the tag follows the brand on screen.
 */
let shownRef: 'cheapestgo' | 'airango' = 'cheapestgo';
const loungePairLink = (code: string) => `https://www.loungepair.com/at/${code}/?ref=${shownRef}`;
const LINK = { target: '_blank', rel: 'sponsored noopener' } as const;

function useFromPrice() {
    const locale = useLocale();
    const userCurrency = useUserCurrency();
    useLiveRates();
    return (usd: number | null): string | null => {
        if (usd === null) return null;
        const shown = convertForDisplay(usd, 'USD', userCurrency);
        const figure = new Intl.NumberFormat(locale, {
            style: 'currency', currency: shown.currency, minimumFractionDigits: 0, maximumFractionDigits: 0,
        }).format(shown.amount);
        return `from ${figure}`;
    };
}

function SectionHead() {
    return (
        <div className="mb-4 md:mb-5">
            <h2 className="text-base font-bold text-slate-900 md:text-2xl dark:text-slate-50">Airport lounges</h2>
            <p className="mt-0.5 text-[11px] text-slate-500 md:text-sm dark:text-white/55">
                Booked and paid on LoungePair. Prices are confirmed there.
            </p>
        </div>
    );
}

function Thumb({ lounge, className, sizes }: { lounge: ProtoLounge; className: string; sizes: string }) {
    return (
        <span className={cn('relative flex shrink-0 items-center justify-center overflow-hidden bg-slate-100 dark:bg-white/10', className)}>
            {lounge.image
                ? <Image src={lounge.image} alt="" fill sizes={sizes} className="object-cover" />
                : <Sofa aria-hidden className="size-6 text-slate-400 dark:text-white/40" />}
        </span>
    );
}

/** One lounge as a compact row: A's row, reused by C's list and D's tabs. */
function LoungeRow({ lounge, code }: { lounge: ProtoLounge; code: string }) {
    const fromPrice = useFromPrice();
    const price = fromPrice(lounge.usd);
    const meta = metaOf(lounge);
    return (
        <a href={loungePairLink(code)} {...LINK} className="flex items-center gap-3 p-3 transition-colors hover:bg-slate-50 md:p-4 dark:hover:bg-white/5">
            <Thumb lounge={lounge} className="size-14 rounded-xl" sizes="56px" />
            <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-semibold text-slate-900 dark:text-slate-50">{lounge.name}</span>
                {meta && <span className="mt-0.5 block truncate text-[12px] text-slate-500 dark:text-white/60">{meta}</span>}
            </span>
            {price && <span className="shrink-0 text-[13px] font-semibold text-slate-900 dark:text-slate-50">{price}</span>}
            <ExternalLink aria-hidden className="size-4 shrink-0 text-slate-400 dark:text-white/40" />
            <span className="sr-only"> (opens in a new tab)</span>
        </a>
    );
}

function RowList({ airport, limit }: { airport: ProtoAirport; limit?: number }) {
    return (
        <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white dark:divide-white/5 dark:border-white/10 dark:bg-slate-900">
            {airport.lounges.slice(0, limit).map(l => <li key={l.id}><LoungeRow lounge={l} code={airport.code} /></li>)}
        </ul>
    );
}

function SeeAll({ airport }: { airport: ProtoAirport }) {
    if (airport.lounges.length <= ROWS) return null;
    return (
        <a href={loungePairLink(airport.code)} {...LINK} className="mt-2 inline-flex items-center gap-1 text-sm font-medium text-blue-600 underline-offset-2 hover:underline dark:text-blue-400">
            See all {airport.lounges.length} lounges at {airport.code}
            <ExternalLink aria-hidden className="size-3.5" />
        </a>
    );
}

const legHeadingClass = 'text-[13px] font-semibold text-slate-700 md:text-sm dark:text-white/80';

// ─── A — Compact rows ─────────────────────────────────────────────────────────

function VariantA({ airports }: { airports: ProtoAirport[] }) {
    return (
        <section aria-label="Airport lounges">
            <SectionHead />
            <div className="space-y-6">
                {airports.map(a => (
                    <div key={a.code}>
                        <h3 className={cn('mb-2', legHeadingClass)}>{legHeading(a)}</h3>
                        <RowList airport={a} limit={ROWS} />
                        <SeeAll airport={a} />
                    </div>
                ))}
            </div>
        </section>
    );
}

// ─── B — Photo cards you swipe ────────────────────────────────────────────────

function CardStrip({ airport }: { airport: ProtoAirport }) {
    const strip = useRef<HTMLUListElement>(null);
    const fromPrice = useFromPrice();
    const scroll = (direction: number) => strip.current?.scrollBy({ left: direction * 236, behavior: 'smooth' });
    const arrow = 'grid size-8 place-items-center rounded-full border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-white/10 dark:bg-slate-900 dark:text-white/80';
    return (
        <div>
            <div className="mb-2 flex items-center justify-between gap-3">
                <h3 className={legHeadingClass}>{legHeading(airport)}</h3>
                <div className="hidden shrink-0 gap-1 md:flex">
                    <button type="button" aria-label="Scroll back" onClick={() => scroll(-1)} className={arrow}><ChevronLeft className="size-4" aria-hidden /></button>
                    <button type="button" aria-label="Scroll on" onClick={() => scroll(1)} className={arrow}><ChevronRight className="size-4" aria-hidden /></button>
                </div>
            </div>
            <ul ref={strip} className="-mx-1 flex snap-x snap-mandatory gap-3 overflow-x-auto px-1 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {airport.lounges.map(l => {
                    const price = fromPrice(l.usd);
                    return (
                        <li key={l.id} className="w-[220px] shrink-0 snap-start">
                            <a href={loungePairLink(airport.code)} {...LINK} className="block h-full overflow-hidden rounded-2xl border border-slate-200 bg-white transition-shadow hover:shadow-md dark:border-white/10 dark:bg-slate-900">
                                <span className="relative block">
                                    <Thumb lounge={l} className="aspect-[4/3] w-full" sizes="220px" />
                                    {price && (
                                        <span className="absolute bottom-2 left-2 rounded-full bg-white/95 px-2.5 py-1 text-[12px] font-semibold text-slate-900 shadow-sm dark:bg-slate-900/90 dark:text-slate-50">
                                            {price}
                                        </span>
                                    )}
                                </span>
                                <span className="block p-3">
                                    <span className="block truncate text-[15px] font-semibold text-slate-900 dark:text-slate-50">{l.name}</span>
                                    <span className="mt-0.5 block truncate text-[12px] text-slate-500 dark:text-white/60">{metaOf(l) || ' '}</span>
                                </span>
                            </a>
                        </li>
                    );
                })}
            </ul>
        </div>
    );
}

function VariantB({ airports }: { airports: ProtoAirport[] }) {
    return (
        <section aria-label="Airport lounges">
            <SectionHead />
            <div className="space-y-6">{airports.map(a => <CardStrip key={a.code} airport={a} />)}</div>
        </section>
    );
}

// ─── C — One line per airport that opens a list ──────────────────────────────

function LoungeSheet({ airport, onClose }: { airport: ProtoAirport; onClose: () => void }) {
    const closeButton = useRef<HTMLButtonElement>(null);
    useEffect(() => {
        closeButton.current?.focus();
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
        const overflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        window.addEventListener('keydown', onKey);
        return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = overflow; };
    }, [onClose]);

    return (
        <div className="fixed inset-0 z-[95] flex items-end justify-center bg-slate-950/50 md:items-center md:p-6" onClick={onClose}>
            <div
                role="dialog"
                aria-modal="true"
                aria-label={`Lounges at ${airportName(airport)}`}
                onClick={e => e.stopPropagation()}
                className="flex max-h-[85vh] w-full flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl md:max-w-lg md:rounded-3xl dark:bg-slate-900"
            >
                <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-3 dark:border-white/10">
                    <div className="min-w-0">
                        <p className="truncate text-base font-bold text-slate-900 dark:text-slate-50">Lounges at {airportName(airport)}</p>
                        <p className="text-[12px] text-slate-500 dark:text-white/60">{airport.leg === 'outbound' ? 'Where you fly out' : 'Where you fly home from'}</p>
                    </div>
                    <button ref={closeButton} type="button" aria-label="Close" onClick={onClose} className="grid size-9 shrink-0 place-items-center rounded-full hover:bg-slate-100 dark:hover:bg-white/10">
                        <X className="size-5 text-slate-600 dark:text-white/70" aria-hidden />
                    </button>
                </div>
                <ul className="divide-y divide-slate-100 overflow-y-auto dark:divide-white/5">
                    {airport.lounges.map(l => <li key={l.id}><LoungeRow lounge={l} code={airport.code} /></li>)}
                </ul>
                <p className="border-t border-slate-100 px-4 py-3 text-[11px] text-slate-500 dark:border-white/10 dark:text-white/55">
                    Booked and paid on LoungePair. Prices are confirmed there.
                </p>
            </div>
        </div>
    );
}

function VariantC({ airports }: { airports: ProtoAirport[] }) {
    const [open, setOpen] = useState<string | null>(null);
    const fromPrice = useFromPrice();
    const opened = airports.find(a => a.code === open) ?? null;
    return (
        <section aria-label="Airport lounges">
            <SectionHead />
            <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white dark:divide-white/5 dark:border-white/10 dark:bg-slate-900">
                {airports.map(a => {
                    const prices = a.lounges.map(l => l.usd).filter((p): p is number => p !== null);
                    const cheapest = prices.length ? fromPrice(Math.min(...prices)) : null;
                    return (
                        <li key={a.code}>
                            <button type="button" onClick={() => setOpen(a.code)} className="flex w-full items-center gap-3 p-3 text-left transition-colors hover:bg-slate-50 md:p-4 dark:hover:bg-white/5">
                                <span className="grid size-11 shrink-0 place-items-center rounded-full bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400">
                                    <Sofa className="size-5" aria-hidden />
                                </span>
                                <span className="min-w-0 flex-1">
                                    <span className="block text-[15px] font-semibold text-slate-900 dark:text-slate-50">
                                        {a.lounges.length} lounges at {a.code}
                                        {cheapest && <span className="font-normal text-slate-500 dark:text-white/60"> · {cheapest}</span>}
                                    </span>
                                    <span className="mt-0.5 block truncate text-[12px] text-slate-500 dark:text-white/60">
                                        {a.leg === 'outbound' ? `Relax before you fly out of ${airportName(a)}` : `Relax before you fly home from ${airportName(a)}`}
                                    </span>
                                </span>
                                <ChevronRight className="size-5 shrink-0 text-slate-400 dark:text-white/40" aria-hidden />
                            </button>
                        </li>
                    );
                })}
            </ul>
            {opened && <LoungeSheet airport={opened} onClose={() => setOpen(null)} />}
        </section>
    );
}

// ─── D — Tabs per airport ─────────────────────────────────────────────────────

function VariantD({ airports }: { airports: ProtoAirport[] }) {
    const [tab, setTab] = useState(airports[0].code);
    const current = airports.find(a => a.code === tab) ?? airports[0];
    return (
        <section aria-label="Airport lounges">
            <SectionHead />
            <div role="tablist" aria-label="Airports on this trip" className="-mx-1 mb-3 flex gap-2 overflow-x-auto px-1 pb-1">
                {airports.map(a => {
                    const selected = a.code === current.code;
                    return (
                        <button
                            key={a.code}
                            type="button"
                            role="tab"
                            aria-selected={selected}
                            onClick={() => setTab(a.code)}
                            className={cn(
                                'shrink-0 rounded-full border px-3.5 py-1.5 text-[13px] font-medium transition-colors',
                                selected
                                    ? 'border-blue-600 bg-blue-600 text-white'
                                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-white/10 dark:bg-slate-900 dark:text-white/80',
                            )}
                        >
                            {a.code} · {a.leg === 'outbound' ? 'Flying out' : 'Flying home'}
                            <span className={cn('ml-1.5', selected ? 'text-white/75' : 'text-slate-400 dark:text-white/40')}>{a.lounges.length}</span>
                        </button>
                    );
                })}
            </div>
            <div role="tabpanel" aria-label={legHeading(current)}>
                <RowList airport={current} limit={ROWS} />
                <SeeAll airport={current} />
            </div>
        </section>
    );
}

// ─── E — Photo cards in a grid ────────────────────────────────────────────────

function CardGrid({ airport }: { airport: ProtoAirport }) {
    const fromPrice = useFromPrice();
    const more = airport.lounges.length - ROWS;
    return (
        <div>
            <h3 className={cn('mb-2', legHeadingClass)}>{legHeading(airport)}</h3>
            {/* Two a row on a phone, four on a desktop: three lounges and, when there are more, "See all". */}
            <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                {airport.lounges.slice(0, ROWS).map(l => {
                    const price = fromPrice(l.usd);
                    const meta = metaOf(l);
                    return (
                        <li key={l.id}>
                            <a href={loungePairLink(airport.code)} {...LINK} className="flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white transition-shadow hover:shadow-md dark:border-white/10 dark:bg-slate-900">
                                <span className="relative block">
                                    <Thumb lounge={l} className="aspect-[4/3] w-full" sizes="(min-width: 1024px) 240px, 50vw" />
                                    {price && (
                                        <span className="absolute bottom-2 left-2 rounded-full bg-white/95 px-2.5 py-1 text-[12px] font-semibold text-slate-900 shadow-sm dark:bg-slate-900/90 dark:text-slate-50">
                                            {price}
                                        </span>
                                    )}
                                </span>
                                <span className="flex flex-1 flex-col p-3">
                                    <span className="line-clamp-2 text-[14px] font-semibold leading-snug text-slate-900 md:text-[15px] dark:text-slate-50">{l.name}</span>
                                    {meta && <span className="mt-1 line-clamp-2 text-[12px] leading-snug text-slate-500 dark:text-white/60">{meta}</span>}
                                    <span className="mt-auto flex items-center gap-1 pt-2 text-[12px] font-medium text-blue-600 dark:text-blue-400">
                                        View on LoungePair <ExternalLink aria-hidden className="size-3" />
                                    </span>
                                </span>
                                <span className="sr-only"> (opens in a new tab)</span>
                            </a>
                        </li>
                    );
                })}
                {more > 0 && (
                    <li>
                        <a href={loungePairLink(airport.code)} {...LINK} className="flex h-full min-h-40 flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-4 text-center transition-colors hover:border-blue-400 hover:bg-blue-50/60 dark:border-white/15 dark:bg-white/[0.03] dark:hover:border-blue-400/60 dark:hover:bg-blue-500/10">
                            <span className="grid size-11 place-items-center rounded-full bg-white text-blue-600 shadow-sm dark:bg-slate-900 dark:text-blue-400">
                                <Sofa className="size-5" aria-hidden />
                            </span>
                            <span className="text-[14px] font-semibold text-slate-900 dark:text-slate-50">+{more} more {more === 1 ? 'lounge' : 'lounges'}</span>
                            <span className="inline-flex items-center gap-1 text-[12px] font-medium text-blue-600 dark:text-blue-400">
                                See all {airport.lounges.length} at {airport.code} <ExternalLink aria-hidden className="size-3" />
                            </span>
                        </a>
                    </li>
                )}
            </ul>
        </div>
    );
}

function VariantE({ airports }: { airports: ProtoAirport[] }) {
    return (
        <section aria-label="Airport lounges">
            <SectionHead />
            <div className="space-y-6">{airports.map(a => <CardGrid key={a.code} airport={a} />)}</div>
        </section>
    );
}

// ─── The switch ───────────────────────────────────────────────────────────────

const VARIANTS = [
    { key: 'A', name: 'Compact rows' },
    { key: 'B', name: 'Photo cards you swipe' },
    { key: 'C', name: 'One line that opens a list' },
    { key: 'D', name: 'Tabs per airport' },
    { key: 'E', name: 'Photo cards in a grid' },
];

export function LoungesPrototype({ query, className }: { query: ReferralFlightsQuery | null; className?: string }) {
    const asked = useSearchParams().get('variant');
    const [variant, setVariant] = useState(VARIANTS.some(v => v.key === asked) ? asked! : 'A');
    shownRef = useBrandName() === 'AirangGo' ? 'airango' : 'cheapestgo';
    const airports = useMemo(() => protoAirports(query), [query]);

    if (process.env.NODE_ENV === 'production' || airports.length === 0) return null;

    return (
        <>
            <div id="airport-lounges" className={cn('w-full scroll-mt-24', className)}>
                {variant === 'A' && <VariantA airports={airports} />}
                {variant === 'B' && <VariantB airports={airports} />}
                {variant === 'C' && <VariantC airports={airports} />}
                {variant === 'D' && <VariantD key={airports.map(a => a.code).join('-')} airports={airports} />}
                {variant === 'E' && <VariantE airports={airports} />}
            </div>
            <PrototypeSwitcher label="Airport lounges" variants={VARIANTS} current={variant} onChange={setVariant} />
        </>
    );
}
