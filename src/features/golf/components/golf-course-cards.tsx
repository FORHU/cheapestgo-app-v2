'use client';

import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import { useTranslations } from 'next-intl';
import { ArrowRight, ChevronLeft, ChevronRight, Flag } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { BRAND } from '@/shared/lib/palette';
import { formatCurrency } from '@/shared/lib/format';
import { GOLF_FACE, rememberGolfSearch } from '@/features/golf/lib/last-search';
import { countriesWithCourses, coursePlace } from '@/features/golf/lib/place';
import { useGolfCourses } from '@/features/golf/lib/use-golf-courses';
import type { GolfCourse } from '@/features/golf/types';

/** How many courses the row holds before its "See all" card. */
export const ROW = 12;
/** Cards drawn while the catalogue is on its way. */
const PLACEHOLDERS = 4;

/** A layout effect in the browser; on the server, where React only warns about one, a plain effect. */
const useIsomorphicLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

/**
 * The card size is a variable so a phone can make it smaller. The two rows hide their scrollbars.
 * A focus ring is drawn inside a card or chip, because its scrolling row would clip one drawn outside.
 */
const STYLES = `
    .gc-root { --gc-card-w:208px; --gc-card-h:148px; --gc-gap:14px }
    .gc-row, .gc-chips { scrollbar-width:none; -webkit-overflow-scrolling:touch }
    .gc-row::-webkit-scrollbar, .gc-chips::-webkit-scrollbar { display:none }
    .gc-row { scroll-behavior:smooth }
    .gc-card { transition:transform .15s ease, filter .15s ease }
    .gc-card:hover { filter:brightness(1.1) }
    .gc-card:active { transform:scale(.98) }
    .gc-card:focus-visible, .gc-chip:focus-visible { outline:2px solid #fff; outline-offset:-3px }
    .gc-arrow:focus-visible { outline:2px solid #fff; outline-offset:2px }
    .gc-arrow:disabled { opacity:.35; cursor:default }
    @keyframes gcPulse { 50% { opacity:.5 } }
    .gc-ghost { animation:gcPulse 1.4s ease-in-out infinite }
    @media (prefers-reduced-motion:reduce) { .gc-row { scroll-behavior:auto } .gc-ghost { animation:none } .gc-card { transition:none } }
    /* A touch screen swipes the row, so it gets no arrows. !important: their row carries an inline display. */
    @media (pointer:coarse) { .gc-arrows { display:none !important } }
    @media (max-width:640px) { .gc-root { --gc-card-w:168px; --gc-card-h:128px; --gc-gap:10px } }
`;

const ROOT: React.CSSProperties = { display: 'flex', flexDirection: 'column', gap: 'var(--gc-gap)', width: '100%', color: '#fff' };
const CARD: React.CSSProperties = { width: 'var(--gc-card-w)', height: 'var(--gc-card-h)', borderRadius: '16px', overflow: 'hidden', boxSizing: 'border-box' };
const LINE: React.CSSProperties = { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' };
const GLASS = 'var(--search-backdrop, blur(24px))';
const ARROW: React.CSSProperties = {
    width: '36px', height: '36px', borderRadius: '999px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
    border: `1px solid ${BRAND.glassBorder}`, background: 'rgba(2,6,23,.35)', color: '#fff', cursor: 'pointer', backdropFilter: GLASS,
};
/** The chosen chip is filled, so it reads apart from the tabs' blue above it; the others are glass. */
const chip = (on: boolean): React.CSSProperties => ({
    flex: '0 0 auto', padding: '7px 14px', borderRadius: '999px', cursor: 'pointer', whiteSpace: 'nowrap',
    fontSize: '13px', fontWeight: 600, fontFamily: 'var(--font-sans)',
    border: `1px solid ${on ? 'rgba(255,255,255,.9)' : BRAND.glassBorder}`,
    background: on ? '#fff' : 'rgba(2,6,23,.35)', color: on ? '#0f172a' : 'rgba(255,255,255,.88)', backdropFilter: GLASS,
});

/**
 * The landing page's Golf tab (spec 2026-12-29-golf-landing-course-cards): a chip per country and
 * one sideways row of course cards, in the hero's glass. A card opens the course's page on our
 * site, where its tee times are shown and Book on Deemples hands the golfer over (ADR-0010).
 *
 * The row holds `ROW` courses of the chosen country, in catalogue order (A–Z, as on `/golf`), and
 * ends with a card for the whole list when there are more. Arrows under it move it for a mouse; a
 * touch screen swipes it and is shown no arrows.
 */
export function GolfCourseCards({ courses: given }: {
    /**
     * `null` while loading, `[]` for none. Left out, the courses are asked for here: a bar switched
     * to Golf in place, which nobody handed a catalogue.
     */
    courses?: GolfCourse[] | null;
}) {
    const tAll = useTranslations();
    const fetched = useGolfCourses(given === undefined);
    const courses = given === undefined ? fetched : given;

    const countries = useMemo(() => countriesWithCourses(courses ?? []), [courses]);
    const [picked, setPicked] = useState<string | null>(null);
    // A country the catalogue no longer has (asked again in another currency) is "All countries" again.
    const country = picked && countries.some((c) => c.country === picked) ? picked : null;
    const inCountry = useMemo(() => (courses ?? []).filter((c) => !country || c.country === country), [courses, country]);
    const shown = inCountry.slice(0, ROW);

    // ── The arrows: each off at its end of the row, both out of sight when every card fits ──
    const rowRef = useRef<HTMLUListElement>(null);
    const [atStart, setAtStart] = useState(true);
    const [atEnd, setAtEnd] = useState(true);
    const sync = useCallback(() => {
        const el = rowRef.current;
        if (!el) return;
        const max = el.scrollWidth - el.clientWidth;
        setAtStart(el.scrollLeft <= 1);
        setAtEnd(max <= 1 || el.scrollLeft >= max - 1);
    }, []);
    useEffect(() => {
        const el = rowRef.current;
        if (!el) return;
        sync();
        el.addEventListener('scroll', sync, { passive: true });
        const observer = new ResizeObserver(sync);
        observer.observe(el);
        return () => { el.removeEventListener('scroll', sync); observer.disconnect(); };
        // Another country, or the catalogue arriving, changes how far the row runs.
    }, [sync, shown.length, country]);
    // Another country's row starts at its first card: put there once that country's cards are drawn,
    // and at once. Moved before, the row would move the old country's cards; moved smoothly, the new
    // country's cards would run past from wherever it was.
    const drawn = useRef(country);
    useIsomorphicLayoutEffect(() => {
        if (drawn.current === country) return;
        drawn.current = country;
        rowRef.current?.scrollTo({ left: 0, behavior: 'instant' });
    }, [country]);
    const move = (direction: 1 | -1) => {
        const el = rowRef.current;
        if (!el) return;
        // A little under the row's width, so the next card peeks in, as the landing's `ScrollRow` does.
        // Smooth or not by the row's `scroll-behavior`, which a visitor asking for less motion turns off.
        el.scrollBy({ left: direction * Math.max(200, Math.round(el.clientWidth * 0.8)) });
    };

    if (courses === null) {
        return (
            <div className="gc-root" style={ROOT}>
                <style>{STYLES}</style>
                <p role="status" className="sr-only">{tAll('search.golf.loading')}</p>
                <div aria-hidden style={{ display: 'flex', gap: '12px', overflow: 'hidden' }}>
                    {Array.from({ length: PLACEHOLDERS }, (_, i) => (
                        <span key={i} className="gc-ghost" style={{ ...CARD, flex: '0 0 auto', background: 'rgba(255,255,255,.08)', boxShadow: `inset 0 0 0 1px ${BRAND.glassBorder}` }} />
                    ))}
                </div>
            </div>
        );
    }
    if (courses.length === 0) {
        return <p role="status" style={{ margin: 0, fontSize: '15px', color: 'rgba(255,255,255,.8)' }}>{tAll('search.golf.none')}</p>;
    }

    return (
        <div className="gc-root" style={ROOT}>
            <style>{STYLES}</style>

            {countries.length > 1 && (
                <div role="group" aria-label={tAll('golf.filterLabel')} className="gc-chips" style={{ display: 'flex', gap: '8px', overflowX: 'auto', padding: '2px 0' }}>
                    {[null, ...countries.map((c) => c.country)].map((c) => (
                        <button key={c ?? ''} type="button" className="gc-chip" aria-pressed={c === country} onClick={() => setPicked(c)} style={chip(c === country)}>
                            {c ?? tAll('golf.allCountries')}
                        </button>
                    ))}
                </div>
            )}

            <ul
                ref={rowRef}
                aria-label={tAll('golf.title')}
                className="gc-row"
                style={{ display: 'flex', gap: '12px', overflowX: 'auto', listStyle: 'none', margin: 0, padding: '2px 0 4px', scrollSnapType: 'x proximity' }}
            >
                {shown.map((c, i) => (
                    <li key={c.id} style={{ flex: '0 0 auto', scrollSnapAlign: 'start' }}>
                        <CourseCard course={c} eager={i < 2} />
                    </li>
                ))}
                {inCountry.length > ROW && (
                    <li style={{ flex: '0 0 auto', scrollSnapAlign: 'start' }}>
                        <Link
                            href={country ? `/golf?country=${encodeURIComponent(country)}` : '/golf'}
                            className="gc-card"
                            style={{
                                ...CARD, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: '4px', padding: '16px',
                                color: '#fff', textDecoration: 'none', background: 'rgba(2,6,23,.45)', backdropFilter: GLASS,
                                boxShadow: `inset 0 0 0 1px ${BRAND.glassBorder}`,
                            }}
                        >
                            <span style={{ fontWeight: 700, fontSize: '15px' }}>{tAll('golf.seeAll')}</span>
                            <span style={{ fontSize: '12px', color: 'rgba(255,255,255,.75)' }}>
                                {country
                                    ? tAll('golf.countIn', { count: inCountry.length, country })
                                    : tAll('golf.count', { count: inCountry.length })}
                            </span>
                            <ArrowRight size={18} aria-hidden style={{ marginTop: '6px', color: BRAND.accent }} />
                        </Link>
                    </li>
                )}
            </ul>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
                <div className="gc-arrows" style={{ display: 'flex', gap: '8px', visibility: atStart && atEnd ? 'hidden' : 'visible' }}>
                    <button type="button" className="gc-arrow" aria-label={tAll('common.scrollLeft')} disabled={atStart} onClick={() => move(-1)} style={ARROW}>
                        <ChevronLeft size={16} strokeWidth={2.5} aria-hidden />
                    </button>
                    <button type="button" className="gc-arrow" aria-label={tAll('common.scrollRight')} disabled={atEnd} onClick={() => move(1)} style={ARROW}>
                        <ChevronRight size={16} strokeWidth={2.5} aria-hidden />
                    </button>
                </div>
                <Link href="/golf" style={{ marginLeft: 'auto', fontSize: '13px', fontWeight: 600, color: BRAND.accent }}>
                    {tAll('search.golf.allCourses')}
                </Link>
            </div>
        </div>
    );
}

/** One course: its photo, darkened at the foot under its name, place and fee, opening our page for it. */
function CourseCard({ course: c, eager }: { course: GolfCourse; eager: boolean }) {
    const tAll = useTranslations();
    const cover = c.imageUrls[0];
    return (
        <Link
            href={`/golf/${c.slug}`}
            // The course page's back arrow then returns to this tab (`last-search.ts`).
            onClick={() => rememberGolfSearch(GOLF_FACE)}
            className="gc-card"
            style={{
                ...CARD, position: 'relative', display: 'block', color: '#fff', textDecoration: 'none',
                background: 'linear-gradient(180deg,#0b1f17 0%,#14532d 100%)', boxShadow: `inset 0 0 0 1px ${BRAND.glassBorder}`,
            }}
        >
            {cover ? (
                <Image src={cover} alt="" width={240} height={170} loading={eager ? 'eager' : 'lazy'} className="absolute inset-0 h-full w-full object-cover" />
            ) : (
                <Flag size={26} strokeWidth={1.5} aria-hidden style={{ position: 'absolute', left: '50%', top: '38%', transform: 'translate(-50%,-50%)', opacity: 0.35 }} />
            )}
            <span aria-hidden style={{ position: 'absolute', inset: 0, background: 'linear-gradient(0deg,rgba(0,0,0,.8),transparent 62%)' }} />
            {c.venue === 'indoor' && (
                <span style={{ position: 'absolute', top: '10px', left: '10px', padding: '3px 8px', borderRadius: '999px', background: 'rgba(2,6,23,.6)', fontSize: '11px', fontWeight: 600 }}>
                    {tAll('golf.indoor')}
                </span>
            )}
            <span style={{ position: 'absolute', left: '12px', right: '12px', bottom: '10px', display: 'flex', flexDirection: 'column' }}>
                <span style={{ ...LINE, fontWeight: 700, fontSize: '15px' }}>{c.name}</span>
                <span style={{ ...LINE, fontSize: '12px', color: 'rgba(255,255,255,.82)' }}>{coursePlace(c)}</span>
                {c.greenFeeFrom != null && (
                    <span style={{ fontSize: '12px', color: 'rgba(255,255,255,.72)' }}>
                        {tAll('landing.journey.strip.from', { price: formatCurrency(c.greenFeeFrom, c.currency) })}
                    </span>
                )}
            </span>
        </Link>
    );
}
