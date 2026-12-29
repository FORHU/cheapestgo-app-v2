'use client';

import React, { useCallback, useEffect, useRef, useState, useTransition } from 'react';
import { useTranslations } from 'next-intl';
import { Link, useRouter } from '@/i18n/navigation';
import { formatCurrency } from '@/shared/lib/format';
import { GRADIENT_TEXT, GoPill, NotePanel, PROSE, SearchMiniIcon, Slot, Token, useProseWidth } from '@/features/search/components/prose-parts';
import { trackReferralLinkClicked } from '@/features/referrals/lib/analytics';
import { partnerRedirectPath } from '@/features/referrals/lib/partners';
import { GOLF_FACE, rememberGolfSearch } from '@/features/golf/lib/last-search';
import { coursePlace } from '@/features/golf/lib/place';
import { useGolfCourses } from '@/features/golf/lib/use-golf-courses';
import type { GolfCourse } from '@/features/golf/types';

type Panel = 'course' | null;

/** How many matching courses the panel lists at once. */
const LISTED = 8;

const SECTION_LABEL: React.CSSProperties = {
    fontSize: '11px', fontWeight: 700, letterSpacing: '.08em', textTransform: 'uppercase',
    color: 'rgba(241,245,249,0.42)', marginBottom: '10px',
};

/**
 * Golf's search sentence, in the landing page's search bar: "Tee off at [course]." (spec
 * 2026-12-29-golf-deemples-only §4). GO on a partner's course sends the golfer straight to it on the
 * partner's site, through our redirect page in the same tab, and counts the click; the partner's site
 * cannot take a day or a party from a link, so the sentence asks for neither. GO on one of our own
 * courses, listed only where our own golf is shown (ADR-0010), opens its page, where both are picked.
 *
 * The bar draws the tabs above it and declares the keyframes its tokens use; everything else golf
 * asks is here. `courses` comes from whoever mounts the bar (the landing page's Golf face, which
 * shares it with its course pills); left out, the sentence asks for the catalogue itself.
 */
export function GolfSentence({
    courses: given,
    coursePick,
    onCourseChange,
}: {
    courses?: GolfCourse[] | null;
    coursePick?: { slug: string } | null;
    onCourseChange?: (slug: string | null) => void;
}) {
    const tAll = useTranslations();
    const router = useRouter();
    const fetched = useGolfCourses(given === undefined);
    const courses = given === undefined ? fetched : given;

    const [slug, setSlug] = useState<string | null>(null);
    const [panel, setPanel] = useState<Panel>(null);
    const [query, setQuery] = useState('');
    const [searching, startSearch] = useTransition();
    const [shake, setShake] = useState(false);
    const [hint, setHint] = useState(true);

    const proseRef = useRef<HTMLDivElement>(null);
    const shakeT = useRef<ReturnType<typeof setTimeout>>();

    const course = courses?.find((c) => c.slug === slug) ?? null;

    // A press anywhere outside the sentence closes its panel; the hint stops nagging after a while.
    useEffect(() => {
        const close = (e: MouseEvent) => {
            // On a phone the open panel is a sheet in <body>, outside the sentence; a press in it
            // is still a press in the sentence.
            if ((e.target as Element).closest?.('.imm-note')) return;
            if (proseRef.current && !proseRef.current.contains(e.target as Node)) setPanel(null);
        };
        document.addEventListener('mousedown', close);
        const hintT = setTimeout(() => setHint(false), 6000);
        return () => {
            document.removeEventListener('mousedown', close);
            clearTimeout(shakeT.current);
            clearTimeout(hintT);
        };
    }, []);

    // A pick from outside (the course pills under GO) fills the token.
    useEffect(() => {
        if (!coursePick) return;
        setSlug(coursePick.slug);
        setQuery('');
        setPanel(null);
    }, [coursePick]);

    useEffect(() => {
        onCourseChange?.(course?.slug ?? null);
    }, [course?.slug, onCourseChange]);

    const open = useCallback((name: Exclude<Panel, null>) => (e: React.MouseEvent) => {
        e.stopPropagation();
        setPanel((p) => (p === name ? null : name));
        setHint(false);
    }, []);

    const pickCourse = (c: GolfCourse) => {
        setSlug(c.slug);
        setQuery('');
        setPanel(null);
    };

    const go = (e: React.MouseEvent) => {
        e.stopPropagation();
        if (!course) {
            setShake(true);
            setPanel('course');
            clearTimeout(shakeT.current);
            shakeT.current = setTimeout(() => setShake(false), 500);
            return;
        }
        if (searching) return;
        setPanel(null);
        rememberGolfSearch(GOLF_FACE);
        const partner = course.partner;
        if (partner) {
            trackReferralLinkClicked({
                partner:   partner.id,
                category:  'golf_tee_time',
                placement: 'golf_search',
                city:      course.city || null,
                checkIn:   null,
                checkOut:  null,
            });
            startSearch(() => router.push(partnerRedirectPath(partner.id, partner.bookUrl, 'golf_search')));
            return;
        }
        startSearch(() => router.push(`/golf/${course.slug}`));
    };

    const courseValue = course ? course.name : tAll('search.prose.theCourse');
    const width = useProseWidth(proseRef, [courseValue]);

    return (
        <>
            <div ref={proseRef} style={PROSE}>
                {tAll('search.prose.teeOffAt')}
                {' '}

                <Slot>
                    <Token filled={!!course} hint={hint} order={0} onClick={open('course')}>{courseValue}</Token>
                    {'.'}
                    {panel === 'course' && (
                        <NotePanel>
                            <CoursePanel courses={courses} query={query} onQueryChange={setQuery} onPick={pickCourse} />
                        </NotePanel>
                    )}
                </Slot>
            </div>

            <GoPill
                onClick={go}
                searching={searching}
                shake={shake}
                width={width}
                label={tAll('landing.search.go')}
                searchingLabel={tAll('landing.search.searchingGolf')}
            />
        </>
    );
}

/**
 * The course token's panel: a filter, the matching courses with their from-fee, and the way to the
 * whole catalogue. The fee is api-v2's, already in the viewer's currency, and only a guide.
 */
function CoursePanel({
    courses, query, onQueryChange, onPick,
}: {
    courses: GolfCourse[] | null;
    query: string;
    onQueryChange: (v: string) => void;
    onPick: (c: GolfCourse) => void;
}) {
    const tAll = useTranslations();
    const q = query.trim().toLowerCase();
    const matches = (courses ?? [])
        .filter((c) => !q || `${c.name} ${c.city} ${c.country}`.toLowerCase().includes(q))
        .slice(0, LISTED);
    const muted: React.CSSProperties = { fontSize: '13px', color: 'rgba(241,245,249,0.6)', padding: '4px 10px 14px' };

    return (
        <>
            {/* Held at the top while the courses scroll under it: in the phone's sheet, with the
                keyboard up, a filter that scrolled away with the list was a field you could not see
                while typing into it. Painted in the panel's own ground so the rows pass behind it. */}
            <div style={{ position: 'sticky', top: 0, zIndex: 1, background: '#0f172a', display: 'flex', alignItems: 'center', gap: '10px', borderBottom: '1.5px solid rgba(255,255,255,0.14)', paddingTop: '6px', paddingBottom: '10px', marginBottom: '18px' }}>
                <span style={{ display: 'flex', color: 'rgba(241,245,249,0.42)', flexShrink: 0 }}><SearchMiniIcon /></span>
                <input
                    type="text"
                    value={query}
                    onChange={(e) => onQueryChange(e.target.value)}
                    placeholder={tAll('search.golf.findCourse')}
                    aria-label={tAll('search.golf.findCourse')}
                    autoFocus
                    style={{ border: 'none', outline: 'none', background: 'transparent', fontSize: '15px', flex: 1, color: '#f1f5f9', fontFamily: 'var(--font-sans)' }}
                />
            </div>

            {courses === null && <div style={muted}>{tAll('search.golf.loading')}</div>}
            {courses?.length === 0 && <div style={muted}>{tAll('search.golf.none')}</div>}
            {!!courses?.length && matches.length === 0 && (
                <div style={muted}>{tAll('search.golf.noMatch', { query: query.trim() })}</div>
            )}

            {matches.length > 0 && (
                <>
                    <div style={SECTION_LABEL}>{tAll('search.golf.courses')}</div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', marginBottom: '14px' }}>
                        {matches.map((c) => (
                            <div
                                key={c.id}
                                role="button"
                                tabIndex={0}
                                className="imm-row"
                                style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '10px', cursor: 'pointer' }}
                                onClick={() => onPick(c)}
                                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(c); } }}
                            >
                                <div style={{ flex: 1, minWidth: 0 }}>
                                    <div style={{ fontWeight: 600, fontSize: '14px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{c.name}</div>
                                    <div style={{ fontSize: '12px', color: 'rgba(241,245,249,0.6)', marginTop: '1px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                        {coursePlace(c)}
                                    </div>
                                </div>
                                {c.greenFeeFrom != null && (
                                    <span style={{ flexShrink: 0, fontSize: '12px', fontWeight: 600, color: 'rgba(241,245,249,0.75)' }}>
                                        {tAll('landing.journey.strip.from', { price: formatCurrency(c.greenFeeFrom, c.currency) })}
                                    </span>
                                )}
                            </div>
                        ))}
                    </div>
                </>
            )}

            <Link
                href="/golf"
                style={{ display: 'inline-block', padding: '4px 10px', fontSize: '13px', fontWeight: 700, ...GRADIENT_TEXT }}
            >{tAll('search.golf.allCourses')}</Link>
        </>
    );
}
