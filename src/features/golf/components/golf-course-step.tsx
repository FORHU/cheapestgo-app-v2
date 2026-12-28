'use client';

import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import { useTranslations } from 'next-intl';
import { Flag, Search } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { BRAND } from '@/shared/lib/palette';
import { formatCurrency } from '@/shared/lib/format';
import { countriesWithCourses, matchCourses } from '@/features/golf/lib/course-match';
import type { GolfCourse } from '@/features/golf/types';

/** How many matching courses the list holds; it scrolls past about five. */
const LISTED = 8;
/** How many courses are offered as picture tiles before anything is typed. */
const TILES = 4;

/** "Kutchan · Japan", without an empty city (a partner's indoor venue has none). */
const placeOf = (c: GolfCourse) => [c.city, c.country].filter(Boolean).join(' · ');

/**
 * Golf's first step in the landing search (`step-search.tsx`): which course. The same glass field and
 * list as the stay and flight steps, and picture tiles of courses before anything is typed, as Stays
 * offers cities. The courses are the catalogue the page already holds, so the list is filtered here
 * rather than asked of the server on every key.
 */
export function GolfCourseStep({
    courses, chosen, question, shake, onPick, onNext,
}: {
    /** `null` while the catalogue is coming, `[]` when there is none. */
    courses: GolfCourse[] | null;
    chosen: GolfCourse | null;
    question: string;
    shake: boolean;
    onPick: (c: GolfCourse) => void;
    /** Enter on a field already holding the chosen course: on to the next step. */
    onNext: () => void;
}) {
    const tAll = useTranslations();
    const t = useTranslations('search.steps');
    const listId = useId();
    const inputRef = useRef<HTMLInputElement>(null);
    const [query, setQuery] = useState(chosen?.name ?? '');
    /** Typed by the visitor, rather than filled in from a pick: only that narrows the list. */
    const [typed, setTyped] = useState(false);
    const [highlight, setHighlight] = useState(0);

    // A course picked outside the step (the landing page's course pills) shows in the field.
    useEffect(() => {
        if (chosen && !typed) setQuery(chosen.name);
    }, [chosen, typed]);

    const q = typed ? query.trim().toLowerCase() : '';
    // Name, city or country, typos forgiven; see `course-match.ts`.
    const found = useMemo(() => matchCourses(courses ?? [], q), [courses, q]);
    const matches = found.courses.slice(0, LISTED);
    const countries = useMemo(() => countriesWithCourses(courses ?? []), [courses]);
    useEffect(() => setHighlight(0), [q]);

    const listOpen = typed && q.length > 0;
    const pick = (c: GolfCourse) => {
        onPick(c);
        setQuery(c.name);
        setTyped(false);
    };

    const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (!listOpen) {
            if (e.key === 'Enter') { e.preventDefault(); onNext(); }
            return;
        }
        if (e.key === 'ArrowDown' && matches.length) { e.preventDefault(); setHighlight((h) => Math.min(matches.length - 1, h + 1)); return; }
        if (e.key === 'ArrowUp' && matches.length) { e.preventDefault(); setHighlight((h) => Math.max(0, h - 1)); return; }
        if (e.key === 'Enter') {
            e.preventDefault();
            const row = matches[highlight];
            if (row) pick(row);
        }
    };

    const muted: React.CSSProperties = { padding: '12px 14px', fontSize: '14px', color: 'rgba(255,255,255,.65)' };
    const noMatch = !!courses?.length && listOpen && matches.length === 0;
    const status = courses === null ? tAll('search.golf.loading')
        : courses.length === 0 ? tAll('search.golf.none')
        : null;
    /** A country chip fills the field with it, so the list shows that country's courses. */
    const searchCountry = (country: string) => {
        setQuery(country);
        setTyped(true);
        inputRef.current?.focus();
    };
    const tiles = (courses ?? []).slice(0, TILES);

    return (
        <>
            <div
                className={shake ? 'ss-shake' : undefined}
                style={{
                    width: '100%', maxWidth: '640px', borderRadius: '18px', overflow: 'hidden',
                    background: 'rgba(2,6,23,.45)', backdropFilter: 'var(--search-backdrop, blur(24px))', WebkitBackdropFilter: 'var(--search-backdrop, blur(24px))',
                    border: `1px solid ${query || shake ? 'rgba(96,165,250,.55)' : BRAND.glassBorder}`,
                    boxShadow: '0 24px 48px -12px rgba(0,0,0,.45)',
                }}
            >
                <div style={{ display: 'flex', alignItems: 'center', gap: '14px', padding: '0 20px', height: 'var(--ss-field-h,62px)' }}>
                    <Search size={21} aria-hidden style={{ color: query ? BRAND.accent : 'rgba(255,255,255,.6)', flexShrink: 0 }} />
                    <input
                        ref={inputRef}
                        className="ss-input"
                        role="combobox"
                        aria-expanded={listOpen && matches.length > 0}
                        aria-controls={listId}
                        aria-activedescendant={listOpen && matches[highlight] ? `${listId}-${highlight}` : undefined}
                        aria-autocomplete="list"
                        aria-label={question}
                        value={query}
                        placeholder={tAll('search.golf.findCourse')}
                        onChange={(e) => { setQuery(e.target.value); setTyped(true); }}
                        onKeyDown={onKeyDown}
                        autoComplete="off"
                        spellCheck={false}
                        style={{ flex: 1, minWidth: 0, border: 'none', background: 'transparent', color: '#fff', fontSize: 'var(--ss-field-size,19px)', fontFamily: 'var(--font-sans)' }}
                    />
                </div>
                {(status || noMatch || (listOpen && matches.length > 0)) && (
                    <div style={{ borderTop: `1px solid ${BRAND.glassBorder}`, padding: '8px' }}>
                        {status ? <div aria-live="polite" style={muted}>{status}</div> : noMatch ? (
                            // Nothing there: say so, and show where there are courses, one tap each.
                            <div aria-live="polite" style={{ padding: '10px 14px 12px' }}>
                                <div style={{ fontSize: '14px', color: 'rgba(255,255,255,.8)' }}>
                                    {tAll('search.golf.noMatch', { query: query.trim() })}
                                </div>
                                <div style={{ marginTop: '10px', fontSize: '12px', fontWeight: 700, letterSpacing: '.06em', textTransform: 'uppercase', color: 'rgba(255,255,255,.55)' }}>
                                    {tAll('search.golf.whereWePlay')}
                                </div>
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '8px' }}>
                                    {countries.map(({ country, count }) => (
                                        <button
                                            key={country}
                                            type="button"
                                            className="ss-chip"
                                            onMouseDown={(e) => e.preventDefault()}
                                            onClick={() => searchCountry(country)}
                                            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '7px 12px', borderRadius: '999px', border: `1px solid ${BRAND.glassBorder}`, background: 'rgba(255,255,255,.08)', color: '#fff', fontSize: '13px', fontWeight: 600, cursor: 'pointer' }}
                                        >
                                            {country}
                                            <span style={{ fontWeight: 500, color: 'rgba(255,255,255,.6)' }}>{tAll('search.golf.courseCount', { count })}</span>
                                        </button>
                                    ))}
                                </div>
                            </div>
                        ) : (
                            <>
                            {found.forgiving && (
                                <div style={{ ...muted, padding: '6px 14px 8px', fontSize: '13px' }}>{tAll('search.golf.closeMatches', { query: query.trim() })}</div>
                            )}
                            <ul id={listId} role="listbox" aria-label={question} style={{ listStyle: 'none', margin: 0, padding: 0, maxHeight: 'var(--ss-list-h,320px)', overflowY: 'auto' }}>
                                {matches.map((c, i) => {
                                    const active = i === highlight;
                                    return (
                                        <li
                                            key={c.id}
                                            id={`${listId}-${i}`}
                                            role="option"
                                            aria-selected={active}
                                            className="ss-option"
                                            onMouseDown={(e) => e.preventDefault()}
                                            onMouseEnter={() => setHighlight(i)}
                                            onClick={() => pick(c)}
                                            style={{ display: 'flex', alignItems: 'center', gap: '14px', padding: 'var(--ss-row-pad,11px) 14px', borderRadius: '12px', background: active ? BRAND.primaryWash : 'transparent' }}
                                        >
                                            <Flag size={17} aria-hidden style={{ flexShrink: 0, opacity: .75 }} />
                                            <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0, flex: 1 }}>
                                                <span style={{ fontWeight: 600, fontSize: '15px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.name}</span>
                                                <span style={{ fontSize: '13px', color: 'rgba(255,255,255,.6)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{placeOf(c)}</span>
                                            </div>
                                            {c.greenFeeFrom != null && (
                                                <span style={{ flexShrink: 0, fontSize: '13px', fontWeight: 600, color: 'rgba(255,255,255,.75)' }}>
                                                    {tAll('landing.journey.strip.from', { price: formatCurrency(c.greenFeeFrom, c.currency) })}
                                                </span>
                                            )}
                                        </li>
                                    );
                                })}
                            </ul>
                            </>
                        )}
                    </div>
                )}
            </div>

            {/* Picture tiles, for people still deciding — until something is typed. */}
            {!listOpen && tiles.length > 0 && (
                <div>
                    <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: '12px', maxWidth: '880px', marginBottom: '10px' }}>
                        <span style={{ fontSize: '12px', fontWeight: 700, letterSpacing: '.08em', textTransform: 'uppercase', color: 'rgba(255,255,255,.55)' }}>
                            {t('orPickOne')}
                        </span>
                        <Link href="/golf" style={{ fontSize: '13px', fontWeight: 600, color: BRAND.accent }}>{tAll('search.golf.allCourses')}</Link>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'var(--ss-tiles,repeat(4,minmax(0,1fr)))', gap: '12px', maxWidth: '880px' }}>
                        {tiles.map((c, i) => {
                            const isChosen = chosen?.slug === c.slug;
                            const cover = c.imageUrls[0];
                            return (
                                <button
                                    key={c.id}
                                    type="button"
                                    className="ss-tile"
                                    aria-pressed={isChosen}
                                    onClick={() => pick(c)}
                                    style={{
                                        position: 'relative', height: 'var(--ss-tile-h,120px)', borderRadius: '16px', overflow: 'hidden',
                                        border: 'none', padding: 0, cursor: 'pointer', textAlign: 'left', color: '#fff',
                                        background: 'linear-gradient(180deg,#0b1f17 0%,#14532d 100%)',
                                        boxShadow: isChosen ? `0 0 0 3px ${BRAND.accent}` : `inset 0 0 0 1px ${BRAND.glassBorder}`,
                                    }}
                                >
                                    {cover && (
                                        <Image src={cover} alt="" width={240} height={136} loading={i < 2 ? 'eager' : 'lazy'}
                                            className="absolute inset-0 h-full w-full object-cover" />
                                    )}
                                    <span aria-hidden style={{ position: 'absolute', inset: 0, background: 'linear-gradient(0deg,rgba(0,0,0,.78),transparent 62%)' }} />
                                    <span style={{ position: 'absolute', left: '12px', right: '12px', bottom: '10px', display: 'flex', flexDirection: 'column' }}>
                                        <span style={{ fontWeight: 700, fontSize: '15px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.name}</span>
                                        <span style={{ fontSize: '12px', color: 'rgba(255,255,255,.82)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{placeOf(c)}</span>
                                        {c.greenFeeFrom != null && (
                                            <span style={{ fontSize: '12px', color: 'rgba(255,255,255,.7)' }}>
                                                {tAll('landing.journey.strip.from', { price: formatCurrency(c.greenFeeFrom, c.currency) })}
                                            </span>
                                        )}
                                    </span>
                                </button>
                            );
                        })}
                    </div>
                </div>
            )}
        </>
    );
}
