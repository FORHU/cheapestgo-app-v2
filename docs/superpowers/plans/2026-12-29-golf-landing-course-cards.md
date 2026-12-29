# Golf Tab Course Cards Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The landing page's Golf tab shows country chips over a sideways row of course cards that open our course pages, instead of a one-question search that sent golfers to Deemples.

**Architecture:** A new client component, `GolfCourseCards`, takes the place of `StepSearch` on the Golf tab of `ImmersiveSearchBar`. `StepSearch` goes back to asking for Stays and Flights only. Removed with the golf search, since nothing else uses them: the course step, the typo-forgiving course matcher, the `golf_search` referral placement, `partnerRedirectPath`, and the strings only they read.

**Tech Stack:** Next.js 15 (App Router), React 18, next-intl, Vitest with Testing Library (`renderWithIntl`), Tailwind plus inline styles with `BRAND` tokens on the landing hero.

**Spec:** `docs/superpowers/specs/2026-12-29-golf-landing-course-cards-design.md` (fa78359).

**Conventions for every task:**
- Work in `c:\Users\USER\Documents\GitHub\cheapestgo-app-v2-golf-deemples`, branch `feat/golf-deemples`.
- Run tests with `TZ=UTC npx vitest run <files>`. One older golf test assumes UTC.
- Commit path-limited (`git commit -- <paths>`), never with `-a`.
- Working copies use CRLF (autocrlf). Edit locale JSON with node, never `sed -i`.
- End each commit message with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Files

| File | Change |
|---|---|
| `src/features/golf/components/golf-course-cards.tsx` | **Create.** Chips, the row, the cards, the end card, the arrows, loading and empty. |
| `src/features/golf/__tests__/golf-course-cards.test.tsx` | **Create.** |
| `src/features/search/components/immersive-search-bar.tsx` | Golf tab renders `GolfCourseCards`; comments. |
| `src/features/search/components/immersive-search-bar.test.tsx` | Golf tab tests now expect cards. |
| `src/features/search/components/step-search.tsx` | Golf mode removed. |
| `src/features/search/components/__tests__/step-search-golf.test.tsx` | **Delete.** |
| `src/features/golf/components/golf-course-step.tsx` | **Delete.** |
| `src/features/golf/lib/place.ts` | Gains `countriesWithCourses`. |
| `src/features/golf/__tests__/place.test.ts` | Gains its test. |
| `src/features/golf/lib/course-match.ts`, `src/features/golf/__tests__/course-match.test.ts` | **Delete.** |
| `src/features/referrals/lib/partners.ts` | Drops `golf_search` and `partnerRedirectPath`. |
| `src/features/referrals/__tests__/partners.test.ts`, `deemples.test.ts` | Follow. |
| `src/locales/{en,ja,ko,zh}.json`, `src/locales/NEEDS_NATIVE_REVIEW.md` | 12 strings removed. |
| `src/locales/__tests__/landing-journey-keys.test.ts` | Its list follows. |
| `src/features/landing/journey/Journey.tsx`, `Journey.i18n.test.tsx`, `src/features/golf/lib/use-golf-courses.ts` | Comments and a test name. |
| `docs/adr/0010-golf-is-deemples-only.md` | Dated update. |

---

### Task 1: The course cards

**Files:**
- Create: `src/features/golf/components/golf-course-cards.tsx`
- Test: `src/features/golf/__tests__/golf-course-cards.test.tsx`

- [ ] **Step 1: Write the failing tests**

`src/features/golf/__tests__/golf-course-cards.test.tsx`:

```tsx
/**
 * The landing page's Golf tab (spec 2026-12-29-golf-landing-course-cards): a chip per country and
 * one sideways row of course cards, each opening our page for the course.
 */
import React from 'react';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithIntl } from '@/shared/testing/renderWithIntl';
import { useSearchStore } from '@/shared/stores/search.store';
import { formatCurrency } from '@/shared/lib/format';
import { GOLF_FACE, lastGolfSearch } from '@/features/golf/lib/last-search';
import type { GolfCourse } from '@/features/golf/types';

const api = vi.hoisted(() => ({ fetchGolfCatalogue: vi.fn() }));
vi.mock('@/features/golf/api/golf.api', () => api);
vi.mock('@/i18n/navigation', () => ({
    Link: ({ children, href, ...rest }: { children: React.ReactNode; href: string }) => <a href={href} {...rest}>{children}</a>,
}));

import { GolfCourseCards, ROW } from '../components/golf-course-cards';

const course = (over: Partial<GolfCourse> = {}): GolfCourse => ({
    id: 'alpine', slug: 'alpine-golf-club', name: 'Alpine Golf Club', country: 'Thailand', city: 'Pathum Thani',
    address: null, description: '', holes: null, par: null, greenFeeFrom: 135, currency: 'USD',
    imageUrls: ['https://image.deemples.com/courses/alpine-golf-club-1.webp'], amenities: [], status: 'published',
    createdAt: '', updatedAt: '', timezone: 'Asia/Bangkok', bookingWindowDays: 60, freeCancelHours: 0,
    scheduleCount: 0, bookable: true, venue: 'course',
    partner: { id: 'deemples', name: 'Deemples', bookUrl: 'https://deemples.com/th-en/course/alpine-golf-club' },
    ...over,
});
/** `n` courses in `country`, named "<prefix> 00", "<prefix> 01", …, with slugs "<prefix>-0", "<prefix>-1", …. */
const many = (n: number, country: string, prefix: string) => Array.from({ length: n }, (_, i) => course({
    id: `${prefix}${i}`, slug: `${prefix.toLowerCase()}-${i}`, name: `${prefix} ${String(i).padStart(2, '0')}`, country, city: '',
}));

const row = () => screen.getByRole('list', { name: 'Golf courses' });
const cards = () => within(row()).getAllByRole('link');
const chips = () => within(screen.getByRole('group', { name: 'Filter by country' })).getAllByRole('button');

beforeEach(() => {
    api.fetchGolfCatalogue.mockReset();
    sessionStorage.clear();
    useSearchStore.setState({ userCurrency: 'USD' });
});
afterEach(() => vi.restoreAllMocks());

describe('GolfCourseCards — the cards', () => {
    it('shows each course as a card that opens our page for it, with its place and fee', () => {
        renderWithIntl(<GolfCourseCards courses={[course()]} />);
        const card = screen.getByRole('link', { name: /Alpine Golf Club/ });
        expect(card).toHaveAttribute('href', '/golf/alpine-golf-club');
        expect(card).toHaveTextContent('Pathum Thani · Thailand');
        expect(card).toHaveTextContent(`from ${formatCurrency(135, 'USD')}`);
    });

    it('labels an indoor venue, and leaves out a fee it does not know', () => {
        renderWithIntl(<GolfCourseCards courses={[course({
            id: 'bay', slug: 'bay-golf', name: 'Bay Golf', city: '', country: 'Singapore', venue: 'indoor', greenFeeFrom: null,
        })]} />);
        const card = screen.getByRole('link', { name: /Bay Golf/ });
        expect(card).toHaveTextContent('Indoor golf');
        expect(card).toHaveTextContent('Singapore');
        expect(card).not.toHaveTextContent('from');
    });

    it("remembers the Golf tab when a card is opened, so the course page's back arrow returns to it", async () => {
        renderWithIntl(<GolfCourseCards courses={[course()]} />);
        expect(lastGolfSearch()).toBe('/golf');
        // jsdom cannot follow a link; the card's own click handler still runs.
        const stay = (e: Event) => e.preventDefault();
        window.addEventListener('click', stay);
        await userEvent.setup().click(screen.getByRole('link', { name: /Alpine Golf Club/ }));
        window.removeEventListener('click', stay);
        expect(lastGolfSearch()).toBe(GOLF_FACE);
    });

    it('says the courses are loading while they are on their way', () => {
        renderWithIntl(<GolfCourseCards courses={null} />);
        expect(screen.getByRole('status')).toHaveTextContent('Loading courses…');
        expect(screen.queryByRole('list', { name: 'Golf courses' })).toBeNull();
    });

    it('says so when there are no courses, with nothing to choose or scroll', () => {
        renderWithIntl(<GolfCourseCards courses={[]} />);
        expect(screen.getByText('No courses are open for booking yet.')).toBeInTheDocument();
        expect(screen.queryByRole('group', { name: 'Filter by country' })).toBeNull();
        expect(screen.queryByLabelText('Scroll right')).toBeNull();
    });

    it("asks for the catalogue itself, in the visitor's currency, when it is not handed one", async () => {
        api.fetchGolfCatalogue.mockResolvedValue({ courses: [course()], countries: ['Thailand'] });
        renderWithIntl(<GolfCourseCards />);
        expect(await screen.findByRole('link', { name: /Alpine Golf Club/ })).toBeInTheDocument();
        expect(api.fetchGolfCatalogue).toHaveBeenCalledWith({ currency: 'USD' });
    });

    it('asks for nothing when it is handed the catalogue', () => {
        renderWithIntl(<GolfCourseCards courses={[course()]} />);
        expect(api.fetchGolfCatalogue).not.toHaveBeenCalled();
    });
});

describe('GolfCourseCards — countries', () => {
    const catalogue = [
        ...many(2, 'Thailand', 'T'),
        ...many(3, 'Malaysia', 'M'),
        course({ id: 's', slug: 'sentosa', name: 'Sentosa', city: '', country: 'Singapore' }),
    ];

    it('offers a chip per country, most courses first, after "All countries", which starts chosen', () => {
        renderWithIntl(<GolfCourseCards courses={catalogue} />);
        expect(chips().map((b) => b.textContent)).toEqual(['All countries', 'Malaysia', 'Thailand', 'Singapore']);
        expect(screen.getByRole('button', { name: 'All countries' })).toHaveAttribute('aria-pressed', 'true');
        expect(cards()).toHaveLength(6);
    });

    it('narrows the row to the country chosen', async () => {
        renderWithIntl(<GolfCourseCards courses={catalogue} />);
        await userEvent.setup().click(screen.getByRole('button', { name: 'Thailand' }));
        expect(screen.getByRole('button', { name: 'Thailand' })).toHaveAttribute('aria-pressed', 'true');
        expect(screen.getByRole('button', { name: 'All countries' })).toHaveAttribute('aria-pressed', 'false');
        expect(cards().map((a) => a.getAttribute('href'))).toEqual(['/golf/t-0', '/golf/t-1']);
    });

    it('puts the row back at its first card when another country is chosen', async () => {
        renderWithIntl(<GolfCourseCards courses={catalogue} />);
        Object.defineProperty(row(), 'scrollLeft', { configurable: true, writable: true, value: 300 });
        await userEvent.setup().click(screen.getByRole('button', { name: 'Malaysia' }));
        expect(row().scrollLeft).toBe(0);
    });

    it('offers no chips when every course is in one country', () => {
        renderWithIntl(<GolfCourseCards courses={many(3, 'Malaysia', 'M')} />);
        expect(screen.queryByRole('group', { name: 'Filter by country' })).toBeNull();
    });
});

describe('GolfCourseCards — the rest of a country', () => {
    const catalogue = [...many(15, 'Malaysia', 'M'), ...many(3, 'Thailand', 'T')];

    it(`holds ${ROW} courses, then a card for all of them, with how many there are`, () => {
        renderWithIntl(<GolfCourseCards courses={catalogue} />);
        const links = cards();
        expect(links).toHaveLength(ROW + 1);
        expect(links[ROW]).toHaveTextContent('See all courses');
        expect(links[ROW]).toHaveTextContent('18 courses');
        expect(links[ROW]).toHaveAttribute('href', '/golf');
    });

    it("sends a country's card to that country's list", async () => {
        renderWithIntl(<GolfCourseCards courses={catalogue} />);
        await userEvent.setup().click(screen.getByRole('button', { name: 'Malaysia' }));
        const all = screen.getByRole('link', { name: /See all courses/ });
        expect(all).toHaveTextContent('15 courses in Malaysia');
        expect(all).toHaveAttribute('href', '/golf?country=Malaysia');
    });

    it('ends without that card when every course fits', async () => {
        renderWithIntl(<GolfCourseCards courses={catalogue} />);
        await userEvent.setup().click(screen.getByRole('button', { name: 'Thailand' }));
        expect(cards()).toHaveLength(3);
        expect(screen.queryByRole('link', { name: /See all courses/ })).toBeNull();
    });

    it('keeps "All courses" under the row, for the whole list', () => {
        renderWithIntl(<GolfCourseCards courses={catalogue} />);
        expect(screen.getByRole('link', { name: 'All courses →' })).toHaveAttribute('href', '/golf');
    });
});
```

- [ ] **Step 2: Run them and watch them fail**

Run: `TZ=UTC npx vitest run src/features/golf/__tests__/golf-course-cards.test.tsx`
Expected: FAIL. The file cannot be loaded: `Failed to resolve import "../components/golf-course-cards"`.

- [ ] **Step 3: Write the component**

`src/features/golf/components/golf-course-cards.tsx`:

```tsx
'use client';

import React, { useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import { useTranslations } from 'next-intl';
import { ArrowRight, Flag } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { BRAND } from '@/shared/lib/palette';
import { formatCurrency } from '@/shared/lib/format';
import { GOLF_FACE, rememberGolfSearch } from '@/features/golf/lib/last-search';
import { countriesWithCourses } from '@/features/golf/lib/course-match';
import { coursePlace } from '@/features/golf/lib/place';
import { useGolfCourses } from '@/features/golf/lib/use-golf-courses';
import type { GolfCourse } from '@/features/golf/types';

/** How many courses the row holds before its "See all" card. */
export const ROW = 12;
/** Cards drawn while the catalogue is on its way. */
const PLACEHOLDERS = 4;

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
    @keyframes gcPulse { 50% { opacity:.5 } }
    .gc-ghost { animation:gcPulse 1.4s ease-in-out infinite }
    @media (prefers-reduced-motion:reduce) { .gc-row { scroll-behavior:auto } .gc-ghost { animation:none } .gc-card { transition:none } }
    @media (max-width:640px) { .gc-root { --gc-card-w:168px; --gc-card-h:128px; --gc-gap:10px } }
`;

const ROOT: React.CSSProperties = { display: 'flex', flexDirection: 'column', gap: 'var(--gc-gap)', width: '100%', color: '#fff' };
const CARD: React.CSSProperties = { width: 'var(--gc-card-w)', height: 'var(--gc-card-h)', borderRadius: '16px', overflow: 'hidden', boxSizing: 'border-box' };
const LINE: React.CSSProperties = { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' };
const GLASS = 'var(--search-backdrop, blur(24px))';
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
 * ends with a card for the whole list when there are more.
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

    const rowRef = useRef<HTMLUListElement>(null);
    const choose = (next: string | null) => {
        setPicked(next);
        // Another country's row starts at its first card.
        if (rowRef.current) rowRef.current.scrollLeft = 0;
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
                        <button key={c ?? ''} type="button" className="gc-chip" aria-pressed={c === country} onClick={() => choose(c)} style={chip(c === country)}>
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
```

- [ ] **Step 4: Run them and watch them pass**

Run: `TZ=UTC npx vitest run src/features/golf/__tests__/golf-course-cards.test.tsx`
Expected: PASS, 15 tests.

- [ ] **Step 5: Commit**

```bash
git add src/features/golf/components/golf-course-cards.tsx src/features/golf/__tests__/golf-course-cards.test.tsx
git commit -m "feat(golf): course cards for the landing page's Golf tab, a chip per country over one sideways row" -- src/features/golf/components/golf-course-cards.tsx src/features/golf/__tests__/golf-course-cards.test.tsx
```

### Task 2: The arrows

**Files:**
- Modify: `src/features/golf/components/golf-course-cards.tsx`
- Test: `src/features/golf/__tests__/golf-course-cards.test.tsx` (append)

- [ ] **Step 1: Write the failing tests**

Add `fireEvent` to the Testing Library import (`import { fireEvent, screen, within } from '@testing-library/react';`), and append:

```tsx
describe('GolfCourseCards — the arrows', () => {
    it('keeps them out of sight while every card fits', () => {
        renderWithIntl(<GolfCourseCards courses={many(3, 'Malaysia', 'M')} />);
        // Out of sight, a button has no accessible name, so these are found by their label.
        const right = screen.getByLabelText('Scroll right');
        expect(right).toBeDisabled();
        expect(screen.getByLabelText('Scroll left')).toBeDisabled();
        expect(right.parentElement).toHaveStyle({ visibility: 'hidden' });
        expect(screen.queryByRole('button', { name: 'Scroll right' })).toBeNull();
    });

    it('moves the row a little under its width, each arrow greyed out at its end', async () => {
        // jsdom lays nothing out: the row is made 1000px of cards seen 400px at a time.
        vi.spyOn(Element.prototype, 'scrollWidth', 'get').mockReturnValue(1000);
        vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(400);
        // jsdom has no element scrolling either.
        const original = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollBy');
        const scrollBy = vi.fn();
        Object.defineProperty(Element.prototype, 'scrollBy', { configurable: true, writable: true, value: scrollBy });
        try {
            renderWithIntl(<GolfCourseCards courses={many(8, 'Malaysia', 'M')} />);
            const left = screen.getByRole('button', { name: 'Scroll left' });
            const right = screen.getByRole('button', { name: 'Scroll right' });
            expect(left).toBeDisabled();
            expect(right).toBeEnabled();

            await userEvent.setup().click(right);
            expect(scrollBy).toHaveBeenCalledWith({ left: 320 });

            // Scrolled to the far end: 1000 − 400.
            Object.defineProperty(row(), 'scrollLeft', { configurable: true, writable: true, value: 600 });
            fireEvent.scroll(row());
            expect(left).toBeEnabled();
            expect(right).toBeDisabled();
        } finally {
            if (original) Object.defineProperty(Element.prototype, 'scrollBy', original);
            else delete (Element.prototype as { scrollBy?: unknown }).scrollBy;
        }
    });
});
```

- [ ] **Step 2: Run them and watch them fail**

Run: `TZ=UTC npx vitest run src/features/golf/__tests__/golf-course-cards.test.tsx`
Expected: the two new tests FAIL, each because there is no arrow: `Unable to find a label with the text of: Scroll right` in the first, `Unable to find an accessible element with the role "button" and name "Scroll left"` in the second. The other 15 pass.

- [ ] **Step 3: Add the arrows**

In `golf-course-cards.tsx`, the React and icon imports become:

```tsx
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
```

```tsx
import { ArrowRight, ChevronLeft, ChevronRight, Flag } from 'lucide-react';
```

In `STYLES`, after the `.gc-card:focus-visible, .gc-chip:focus-visible` line, add:

```css
    .gc-arrow:focus-visible { outline:2px solid #fff; outline-offset:2px }
    .gc-arrow:disabled { opacity:.35; cursor:default }
```

and before the `@media (max-width:640px)` line, add:

```css
    /* A touch screen swipes the row, so it gets no arrows. !important: their row carries an inline display. */
    @media (pointer:coarse) { .gc-arrows { display:none !important } }
```

After `const GLASS = …;`, add:

```tsx
const ARROW: React.CSSProperties = {
    width: '36px', height: '36px', borderRadius: '999px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
    border: `1px solid ${BRAND.glassBorder}`, background: 'rgba(2,6,23,.35)', color: '#fff', cursor: 'pointer', backdropFilter: GLASS,
};
```

In the component's comment, the second paragraph becomes:

```tsx
 * The row holds `ROW` courses of the chosen country, in catalogue order (A–Z, as on `/golf`), and
 * ends with a card for the whole list when there are more. Arrows under it move it for a mouse; a
 * touch screen swipes it and is shown no arrows.
```

Replace `const rowRef = useRef<HTMLUListElement>(null);` with:

```tsx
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
```

After `choose`, add:

```tsx
    const move = (direction: 1 | -1) => {
        const el = rowRef.current;
        if (!el) return;
        // A little under the row's width, so the next card peeks in, as the landing's `ScrollRow` does.
        // Smooth or not by the row's `scroll-behavior`, which a visitor asking for less motion turns off.
        el.scrollBy({ left: direction * Math.max(200, Math.round(el.clientWidth * 0.8)) });
    };
```

In the row under the cards, before the "All courses" link, add:

```tsx
                <div className="gc-arrows" style={{ display: 'flex', gap: '8px', visibility: atStart && atEnd ? 'hidden' : 'visible' }}>
                    <button type="button" className="gc-arrow" aria-label={tAll('common.scrollLeft')} disabled={atStart} onClick={() => move(-1)} style={ARROW}>
                        <ChevronLeft size={16} strokeWidth={2.5} aria-hidden />
                    </button>
                    <button type="button" className="gc-arrow" aria-label={tAll('common.scrollRight')} disabled={atEnd} onClick={() => move(1)} style={ARROW}>
                        <ChevronRight size={16} strokeWidth={2.5} aria-hidden />
                    </button>
                </div>
```

- [ ] **Step 4: Run them and watch them pass**

Run: `TZ=UTC npx vitest run src/features/golf/__tests__/golf-course-cards.test.tsx`
Expected: PASS, 17 tests.

- [ ] **Step 5: Commit**

```bash
git commit -m "feat(golf): arrows for the course row, greyed out at each end and out of sight when it fits" -- src/features/golf/components/golf-course-cards.tsx src/features/golf/__tests__/golf-course-cards.test.tsx
```

### Task 3: The Golf tab shows the cards

**Files:**
- Modify: `src/features/search/components/immersive-search-bar.tsx`
- Test: `src/features/search/components/immersive-search-bar.test.tsx`

- [ ] **Step 1: Change the bar's golf tests**

In `immersive-search-bar.test.tsx`, replace the file's opening comment:

```tsx
/**
 * The landing search bar: its tabs, and under them what the tab that is on offers. Stays and
 * Flights ask one question at a time (`step-search.tsx`, tested on its own); Golf shows course
 * cards (`golf-course-cards.tsx`, likewise); Lounges is a sentence. The tabs, and how a tab is
 * handed to the Journey, are the bar's.
 */
```

Replace the two tests after "makes Golf a third tab…":

```tsx
    it("opens on golf's course cards, with the courses it is handed", () => {
        renderWithIntl(<ImmersiveSearchBar defaultMode="golf" golfCourses={[]} />);
        expect(screen.getByText('No courses are open for booking yet.')).toBeInTheDocument();
        // Cards, not a search: no course field to type in, and no button to search with.
        expect(screen.queryByRole('combobox')).toBeNull();
        expect(screen.queryByRole('button', { name: 'Find tee times' })).toBeNull();
        expect(fetchGolfCatalogue).not.toHaveBeenCalled();
    });

    it('switched to golf in place, asks for the catalogue itself, since nobody handed it one', async () => {
        renderWithIntl(<ImmersiveSearchBar />);
        await userEvent.setup().click(screen.getByRole('button', { name: 'Golf' }));
        await waitFor(() => expect(fetchGolfCatalogue).toHaveBeenCalledTimes(1));
        expect(await screen.findByText('No courses are open for booking yet.')).toBeInTheDocument();
        expect(screen.queryByRole('combobox')).toBeNull();
    });
```

- [ ] **Step 2: Run them and watch them fail**

Run: `TZ=UTC npx vitest run src/features/search/components/immersive-search-bar.test.tsx`
Expected: FAIL in both. The golf step search still draws its course field (a `combobox`).

- [ ] **Step 3: Render the cards on the Golf tab**

In `immersive-search-bar.tsx`, add the import after the `LoungeSentence` import:

```tsx
import { GolfCourseCards } from '@/features/golf/components/golf-course-cards';
```

Replace the comment above `export function ImmersiveSearchBar` (the one starting "The landing search: a row of tabs") with:

```tsx
/**
 * The landing search: a row of tabs, and under them what the tab that is on offers.
 *
 * Stays and Flights ask one question at a time (`step-search.tsx`), where they used to be a
 * fill-in-the-blank sentence. Golf shows its courses as cards (`golf-course-cards.tsx`): a card opens
 * the course's page. Lounges is still a sentence (`lounge-sentence.tsx`), built from the pieces in
 * `prose-parts.tsx`; the keyframes and rules those pieces use are declared here, once.
 */
```

Change the `golfCourses` prop's comment to:

```tsx
    /**
     * Golf's courses, for its cards: `null` while loading, `[]` for none. Left out, the cards ask
     * for them themselves — the case for a bar switched to Golf in place, which nobody handed a
     * catalogue.
     */
```

In the style block, change the comment "Below the desktop layout, and on any touch screen, golf's GO is the column's full width…" so it names the lounge sentence's GO:

```tsx
                /* Below the desktop layout, and on any touch screen, the lounge sentence's GO is the column's
                   full width, capped where the Stays and Flights field and button are, so the main button
                   is one size on every tab (step-search.tsx, same queries). */
```

Replace the render of the tab's body:

```tsx
                        {mode === 'golf' ? (
                            <GolfCourseCards courses={golfCourses} />
                        ) : mode === 'lounges' ? (
                            <LoungeSentence />
                        ) : (
                            // Keyed by mode: a tab switched in place starts its own search afresh.
                            <StepSearch
                                key={mode}
                                mode={mode}
                                picks={mode === 'stays' ? stayPicks : undefined}
                            />
                        )}
```

- [ ] **Step 4: Run them and watch them pass**

Run: `TZ=UTC npx vitest run src/features/search/components/immersive-search-bar.test.tsx src/features/golf/__tests__/golf-course-cards.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git commit -m "feat(golf): the landing page's Golf tab shows course cards instead of a search" -- src/features/search/components/immersive-search-bar.tsx src/features/search/components/immersive-search-bar.test.tsx
```

### Task 4: The step search asks for Stays and Flights only

**Files:**
- Modify: `src/features/search/components/step-search.tsx`, `src/features/landing/journey/Journey.tsx` (a comment)
- Delete: `src/features/search/components/__tests__/step-search-golf.test.tsx`, `src/features/golf/components/golf-course-step.tsx`

- [ ] **Step 1: Delete the golf step and its tests**

```bash
git rm -q src/features/search/components/__tests__/step-search-golf.test.tsx src/features/golf/components/golf-course-step.tsx
```

- [ ] **Step 2: Take golf out of `step-search.tsx`**

Delete these six imports:

```tsx
import { GolfCourseStep } from '@/features/golf/components/golf-course-step';
import { GOLF_FACE, rememberGolfSearch } from '@/features/golf/lib/last-search';
import { useGolfCourses } from '@/features/golf/lib/use-golf-courses';
import type { GolfCourse } from '@/features/golf/types';
import { trackReferralLinkClicked } from '@/features/referrals/lib/analytics';
import { partnerRedirectPath } from '@/features/referrals/lib/partners';
```

In the opening comment, delete the paragraph that starts "Golf asks only which course" and ends "opens its page, where both are picked." The blank comment line before it and the "Dates are optional" paragraph stay.

Types and steps:

```tsx
export type StepMode = 'stays' | 'flights';
type StepId = 'trip' | 'where' | 'from' | 'to' | 'when' | 'who';
```

```tsx
const STEPS: Record<StepMode, StepId[]> = {
    stays:   ['where', 'when', 'who'],
    flights: ['trip', 'from', 'to', 'when', 'who'],
};
```

The component's signature:

```tsx
export function StepSearch({ mode, picks = [] }: {
    mode: StepMode;
    picks?: StayPick[];
}) {
```

Delete the golf block after the answers:

```tsx
    // ── Golf ─────────────────────────────────────────────────────────────────
    const fetchedCourses = useGolfCourses(mode === 'golf' && givenCourses === undefined);
    const courses = givenCourses === undefined ? fetchedCourses : givenCourses;
    const [courseSlug, setCourseSlug] = useState<string | null>(null);
    const course = courses?.find((c) => c.slug === courseSlug) ?? null;
```

In `answered`, delete the line `: id === 'course' ? !!course`.

In `runSearch`, delete the whole `} else if (mode === 'golf' && course) { … return; }` branch, through the `return;` after `router.push(\`/golf/${course.slug}\`)`. Then remove `course,` from the dependency list, which becomes:

```tsx
    }, [searching, mode, stay, origin, destination, tripType, checkIn, checkOut, adults, children, router,
        setDestination, setDates, setTravelers, setIsSearching, addRecentSearch, setSearchMode, setFlightSegment]);
```

In `question`, delete `course: t('askCourse'),`.

`nextLabel`'s first line and `searchingLabel`:

```tsx
        ? (mode === 'flights' ? t('searchFlights') : t('searchStays'))
```

```tsx
    const searchingLabel = mode === 'flights' ? tAll('landing.search.searchingFlights') : tAll('landing.search.searchingStays');
```

In `hint`, delete `if (step === 'course') return course ? t('selected', { name: course.name }) : null;`.

In the render, delete the course step block:

```tsx
                {/* ── Which course ── */}
                {step === 'course' && (
                    <GolfCourseStep
                        courses={courses}
                        chosen={course}
                        question={question}
                        shake={shake}
                        onPick={(c) => setCourseSlug(c.slug)}
                        onNext={() => void next()}
                    />
                )}
```

In the style block's comment that says "every step, as golf's GO is (the bar sets --imm-go-w)", change "golf's GO" to "the lounge sentence's GO".

In `src/features/landing/journey/Journey.tsx`, the comment above `function GolfSurface` names the file this task deletes. Replace it:

```tsx
/**
 * Golf's course cards (`golf-course-cards.tsx`): a chip per country over one sideways row of
 * courses, as Stays offers cities as tiles. The catalogue is asked for here, once, when the Golf
 * face is first shown, since this mounts with it.
 */
```

- [ ] **Step 3: Check that nothing still reaches for the golf step**

Run: `grep -rn "golf-course-step\|GolfCourseStep\|StepSearch mode=\"golf\"\|givenCourses" src`
Expected: no output.

Run: `npx tsc --noEmit -p tsconfig.json`
Expected: exit 0.

- [ ] **Step 4: Run the search and landing tests**

Run: `TZ=UTC npx vitest run src/features/search src/features/landing src/features/golf`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git commit -m "refactor(search): the step search asks for Stays and Flights only; golf's course step goes" -- src/features/search/components/step-search.tsx src/features/search/components/__tests__/step-search-golf.test.tsx src/features/golf/components/golf-course-step.tsx src/features/landing/journey/Journey.tsx
```

### Task 5: `countriesWithCourses` moves to `place.ts`; the course matcher goes

**Files:**
- Modify: `src/features/golf/lib/place.ts`, `src/features/golf/__tests__/place.test.ts`, `src/features/golf/components/golf-course-cards.tsx`
- Delete: `src/features/golf/lib/course-match.ts`, `src/features/golf/__tests__/course-match.test.ts`

- [ ] **Step 1: Write the failing test**

In `place.test.ts`, change the import to `import { countriesWithCourses, coursePlace } from '@/features/golf/lib/place';` and append:

```ts
describe('countriesWithCourses', () => {
    const at = (country: string) => ({ country });

    it('lists each country once, with most courses first and ties by name', () => {
        expect(countriesWithCourses([at('Thailand'), at('Malaysia'), at('Thailand'), at('Brunei'), at('Malaysia'), at('Malaysia')])).toEqual([
            { country: 'Malaysia', count: 3 },
            { country: 'Thailand', count: 2 },
            { country: 'Brunei', count: 1 },
        ]);
    });

    it('leaves out a course with no country', () => {
        expect(countriesWithCourses([at(''), at('Singapore')])).toEqual([{ country: 'Singapore', count: 1 }]);
    });
});
```

- [ ] **Step 2: Run it and watch it fail**

Run: `TZ=UTC npx vitest run src/features/golf/__tests__/place.test.ts`
Expected: FAIL, `countriesWithCourses is not a function`.

- [ ] **Step 3: Move the function and delete the matcher**

Append to `src/features/golf/lib/place.ts`:

```ts
/** The countries with courses, each with how many, most first then by name. */
export function countriesWithCourses(courses: Pick<GolfCourse, 'country'>[]): { country: string; count: number }[] {
    const n = new Map<string, number>();
    for (const c of courses) if (c.country) n.set(c.country, (n.get(c.country) ?? 0) + 1);
    return [...n].map(([country, count]) => ({ country, count }))
        .sort((a, b) => b.count - a.count || a.country.localeCompare(b.country));
}
```

In `golf-course-cards.tsx`, replace the two imports from `course-match` and `place` with one:

```tsx
import { countriesWithCourses, coursePlace } from '@/features/golf/lib/place';
```

```bash
git rm -q src/features/golf/lib/course-match.ts src/features/golf/__tests__/course-match.test.ts
```

- [ ] **Step 4: Run the golf tests and the type check**

Run: `grep -rn "course-match\|matchCourses\|editDistance" src`
Expected: no output.

Run: `TZ=UTC npx vitest run src/features/golf && npx tsc --noEmit -p tsconfig.json`
Expected: PASS, then exit 0.

- [ ] **Step 5: Commit**

```bash
git commit -m "refactor(golf): countriesWithCourses lives with coursePlace; the typo-forgiving course search goes with the golf search" -- src/features/golf/lib/place.ts src/features/golf/__tests__/place.test.ts src/features/golf/components/golf-course-cards.tsx src/features/golf/lib/course-match.ts src/features/golf/__tests__/course-match.test.ts
```

### Task 6: `golf_search` and `partnerRedirectPath` go

**Files:**
- Modify: `src/features/referrals/lib/partners.ts`
- Test: `src/features/referrals/__tests__/partners.test.ts`, `src/features/referrals/__tests__/deemples.test.ts`

- [ ] **Step 1: Change the tests**

In `partners.test.ts`, replace the whole `describe('the golf search as a placement', …)` block with:

```ts
describe('the golf search, retired', () => {
    it("is no longer a placement: the landing page's Golf tab opens our course pages instead", () => {
        expect(isReferralPlacement('golf_search')).toBe(false);
    });
});
```

Remove `partnerRedirectPath` from that file's import from `../lib/partners`.

In `deemples.test.ts`, delete the test "credits the golf search by Deemples' utm_content". The file's first test already credits the course page.

- [ ] **Step 2: Run them and watch the first fail**

Run: `TZ=UTC npx vitest run src/features/referrals`
Expected: FAIL in "is no longer a placement" (`expected true to be false`).

- [ ] **Step 3: Remove them**

In `partners.ts`:

```ts
export const REFERRAL_PLACEMENTS = ['map_menu', 'list_section', 'course_page'] as const;
```

Delete `partnerRedirectPath` and its comment:

```ts
/** The same page for the app's own router (`useRouter` from `@/i18n/navigation`), which adds the locale itself. */
export function partnerRedirectPath(partner: ReferralPartnerId, deepLink: string, placement?: ReferralPlacement): string {
    return `/go/${partner}?${redirectQuery(deepLink, placement)}`;
}
```

- [ ] **Step 4: Run them and the type check**

Run: `grep -rn "golf_search\|partnerRedirectPath" src`
Expected: only the retired test in `partners.test.ts`.

Run: `TZ=UTC npx vitest run src/features/referrals && npx tsc --noEmit -p tsconfig.json`
Expected: PASS, then exit 0.

- [ ] **Step 5: Commit**

```bash
git commit -m "refactor(referrals): retire the golf_search placement and partnerRedirectPath, which only the golf search used" -- src/features/referrals/lib/partners.ts src/features/referrals/__tests__/partners.test.ts src/features/referrals/__tests__/deemples.test.ts
```

### Task 7: The strings only the golf search read

**Files:**
- Modify: `src/locales/{en,ja,ko,zh}.json`, `src/locales/NEEDS_NATIVE_REVIEW.md`, `src/locales/__tests__/landing-journey-keys.test.ts`

- [ ] **Step 1: Check that nothing reads them**

Run: `grep -rn -E "search\.golf\.(findCourse|noMatch|whereWePlay|courseCount|closeMatches|courses)|askCourse|searchTeeTimes|searchingGolf|teeOffAt|theCourse" src --include=*.ts --include=*.tsx`
Expected: only two lines of `src/locales/__tests__/landing-journey-keys.test.ts`: `'landing.search.searchingGolf'` and the `search.prose` line.

`search.steps.course` cannot be found this way: it was the course step's label, read as `t(id)` in the steps' nav. Task 4 took `'course'` out of `StepId`, so nothing reads it now.

- [ ] **Step 2: The key test's list**

In `landing-journey-keys.test.ts`, the end of `SEARCH_BAR` becomes:

```ts
    ...leaves(read(en, 'search.steps'), 'search.steps'),
    // Golf's course cards: their loading and empty lines and the way to the whole list.
    ...leaves(read(en, 'search.golf'), 'search.golf'),
];
```

This drops `'landing.search.searchingGolf'` and the `search.prose` line.

The cards also show strings written for the course list and `common`. Add them to the end of `REUSED`, so the test checks they are translated:

```ts
    // Golf's course cards, in the course list's own words.
    'golf.title',
    'golf.allCountries',
    'golf.filterLabel',
    'golf.seeAll',
    'golf.count',
    'golf.countIn',
    'golf.indoor',
    'common.scrollLeft',
    'common.scrollRight',
```

- [ ] **Step 3: Remove the keys from the four languages**

Run from the worktree root:

```bash
node -e '
const fs = require("fs");
const gone = [
  "search.golf.findCourse", "search.golf.noMatch", "search.golf.whereWePlay", "search.golf.courseCount",
  "search.golf.closeMatches", "search.golf.courses",
  "search.steps.course", "search.steps.askCourse", "search.steps.searchTeeTimes",
  "landing.search.searchingGolf",
  "search.prose.teeOffAt", "search.prose.theCourse",
];
for (const lang of ["en", "ja", "ko", "zh"]) {
  const file = `src/locales/${lang}.json`;
  const json = JSON.parse(fs.readFileSync(file, "utf8"));
  for (const path of gone) {
    const keys = path.split("."), last = keys.pop();
    const parent = keys.reduce((o, k) => o && o[k], json);
    if (!parent || !(last in parent)) throw new Error(`${lang}: ${path} is missing`);
    delete parent[last];
  }
  if (Object.keys(json.search.prose).length === 0) delete json.search.prose;
  fs.writeFileSync(file, (JSON.stringify(json, null, 2) + "\n").replace(/\n/g, "\r\n"));
}'
git diff --stat -- src/locales/*.json
```

Expected: four files changed, 17 lines out and 3 back in each. The 3 are keys that lose their trailing comma because the key after them went (in English `landing.search.whosComing`, `search.golf.allCourses` and `search.steps.pickReturnDate`). Nothing else changes.

- [ ] **Step 4: The translators' notes**

In `src/locales/NEEDS_NATIVE_REVIEW.md` (CRLF: use the Edit tool, not `sed -i`):

- In the table under "## Golf on the landing page, and the golf pages in the v2 design", delete the rows for `landing.search.searchingGolf`, `search.prose.teeOffAt`, `search.prose.theCourse`, `search.golf.findCourse`, `search.golf.noMatch` and `search.golf.courses`.
- Change that section's intro to: "The search stage's Golf face (its heading, and its course cards' loading, empty and "All courses" lines), and the catalogue's count line. Written by Claude for the design pass of 2026-11-04; the course cards replaced the golf sentence and search on 2026-12-29."
- Delete the whole section "## Golf search, one question at a time — 2026-12-28": its heading, intro and three-row table.
- In "## Golf trip cards, course search by place, tee-time box (2026-12-28)", delete `` `search.golf.whereWePlay`, `search.golf.courseCount`, `search.golf.closeMatches`, `` from the list.

Run: `grep -n -E "searchingGolf|teeOffAt|theCourse|findCourse|search\.golf\.noMatch|search\.golf\.courses|whereWePlay|courseCount|closeMatches|askCourse|searchTeeTimes|search\.steps\.course" src/locales/NEEDS_NATIVE_REVIEW.md`
Expected: no output.

- [ ] **Step 5: Run the locale and landing tests**

Run: `TZ=UTC npx vitest run src/locales src/features/landing src/features/search src/features/golf`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git commit -m "chore(locales): drop the strings only the golf search read, in all four languages" -- src/locales/en.json src/locales/ja.json src/locales/ko.json src/locales/zh.json src/locales/NEEDS_NATIVE_REVIEW.md src/locales/__tests__/landing-journey-keys.test.ts
```

### Task 8: The words around it

**Files:**
- Modify: `docs/adr/0010-golf-is-deemples-only.md`, `src/features/landing/journey/Journey.i18n.test.tsx`, `src/features/golf/lib/use-golf-courses.ts`, `src/features/golf/lib/last-search.ts`

- [ ] **Step 1: ADR-0010**

Replace the first bullet under "## What a golfer sees instead":

```markdown
- **The landing page's Golf tab shows the courses as cards** (since 2026-12-29: spec
  `2026-12-29-golf-landing-course-cards-design.md`). A card opens the course's page on our site.
  Before that it was a search that asked only for the course, whose GO went to the course on
  Deemples through `/go/deemples`, credited as `golf_search`; that placement is retired.
```

In the third bullet, change "If Deemples adds that, the search can ask for a day and a party again and pass them on." to "If Deemples adds that, the course page can pass on the day and party it shows."

In the list of what shows Deemples' courses only, change "the course list, the golf search, the landing page's golf face and the tee-time suggestion" to "the course list, the landing page's course cards and the tee-time suggestion".

- [ ] **Step 2: The Journey's test name**

In `Journey.i18n.test.tsx`, rename the test "draws nothing under the search: the courses are the search's own first step, as Stays' cities are" to "draws nothing under the bar: the course cards are the bar's own, as Stays' city tiles are". The body stays.

- [ ] **Step 3: `use-golf-courses.ts`**

Its comment becomes:

```ts
/**
 * Every published course, in the viewer's Display Currency, for the landing page's Golf tab:
 * `null` while asking, `[]` when there are none or api-v2 could not be reached. Asked again when
 * the currency changes; the browser never converts a fee itself (CONTEXT.md, "Display Currency").
 *
 * `enabled: false` asks nothing and answers `null`, for cards that were handed their courses.
 */
```

In `src/features/golf/lib/last-search.ts`, the opening line becomes "Where a course page's back arrow goes: the list of courses that led there, the course list or the landing page's Golf tab.", and `GOLF_FACE`'s comment becomes "The landing page's Golf tab, with its course cards. `Journey` docks there when it opens on this address."

- [ ] **Step 4: Run the landing tests**

Run: `TZ=UTC npx vitest run src/features/landing src/features/golf`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git commit -m "docs(golf): ADR-0010 and the comments say the Golf tab shows course cards" -- docs/adr/0010-golf-is-deemples-only.md src/features/landing/journey/Journey.i18n.test.tsx src/features/golf/lib/use-golf-courses.ts src/features/golf/lib/last-search.ts
```

### Task 9: Everything, checked

- [ ] **Step 1: The whole suite, the type check and lint**

```bash
TZ=UTC npx vitest run
npx tsc --noEmit -p tsconfig.json
npx next lint
```

Expected: every test file passes; tsc exits 0; lint exits 0 with no warning in `src/features/golf`, `src/features/search` or `src/features/referrals`.

- [ ] **Step 2: The working tree**

Run: `git status --short`
Expected: empty.

### Task 10: In the browser

**Preview servers:**
- API on :4100, started from `c:\Users\USER\Documents\GitHub\cheapestgo-api-v2-nearby` with `PORT=4100 CORS_ORIGIN=http://localhost:3012 SITE_URL=http://localhost:3012 GOLF_PARTNER=deemples DEEMPLES_API_URL=https://stunning-sunrise-8159mdcnvhkf.vapor-farm-a1.com DEEMPLES_SITE_URL=https://stunning-sunrise-8159mdcnvhkf.vapor-farm-a1.com DEEMPLES_ORIGIN=v2.cheapestgo.com pnpm exec ts-node -r tsconfig-paths/register src/server.ts`. That is Deemples' sandbox, the host `partners.ts` already lets `/go/deemples` open.
- App on :3012, started in the worktree with `NEXT_DIST_DIR=.next-preview-golf NEXT_PUBLIC_SHOW_GOLF=true NEXT_PUBLIC_API_URL=http://localhost:4100/api/v2 npx next dev --turbo --port 3012`.

- [ ] **Step 1: What the cards should show**

Print the partner catalogue's size and its countries, most courses first, as the chips order them:

```bash
curl -s "http://localhost:4100/api/v2/golf/courses?currency=USD" | node -e '
let s = ""; process.stdin.on("data", (d) => (s += d)).on("end", () => {
  const theirs = JSON.parse(s).data.courses.filter((c) => c.partner != null);
  const n = new Map(); for (const c of theirs) if (c.country) n.set(c.country, (n.get(c.country) ?? 0) + 1);
  console.log(theirs.length, [...n].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([c, k]) => `${c} ${k}`).join(", "));
});'
```

Expected: a count (283 on 2026-12-29), then each country with how many courses it has.

- [ ] **Step 2: At 1440 × 900**

On `/`, scroll to the search and open the Golf tab, then check:
- the chips read All countries, then the countries in the order Step 1 printed;
- the row shows 12 cards and then "See all courses" with Step 1's count;
- the arrows move the row and grey out at each end;
- choosing the first country Step 1 printed narrows the row to it and puts it back at its start; if that country has more than 12 courses, its end card opens `/golf?country=<that country>`;
- a card opens `/golf/<slug>`, and the course page's back arrow returns to the landing with the Golf tab up;
- the console shows nothing new beyond the known 401 from `/auth/me` and Travelpayouts' localhost refusal.

- [ ] **Found in the browser on 2026-12-29: choosing a country left the row where it was**

At the far end of the row, choosing Malaysia changed the cards but left the row at the far end (`scrollLeft` 2272). The chip set `scrollLeft = 0` in its click handler, before the new cards were drawn. The row's `scroll-behavior: smooth` made that a smooth scroll, and the automation browser drew only 2 frames in 500 ms, so a smooth scroll there never moved. Even where it does move, the new country's cards would run past on the way back. The fix puts the row at its start at once, after the new cards are drawn.

The test replaces "puts the row back at its first card when another country is chosen". The test file gets a `scrollTo` stub, since jsdom has none:

```tsx
/** jsdom has no element scrolling: each call to `scrollTo`, with the first card in the row as it was made. */
let scrolledTo: { to: unknown; first: string | null }[] = [];

beforeEach(() => {
    // …as before, then:
    scrolledTo = [];
    Object.defineProperty(Element.prototype, 'scrollTo', {
        configurable: true, writable: true,
        value(this: Element, to: unknown) { scrolledTo.push({ to, first: this.querySelector('a')?.getAttribute('href') ?? null }); },
    });
});
afterEach(() => {
    vi.restoreAllMocks();
    delete (Element.prototype as { scrollTo?: unknown }).scrollTo;
});
```

```tsx
    it("puts the row back at its first card at once, when the chosen country's cards are in it", async () => {
        renderWithIntl(<GolfCourseCards courses={catalogue} />);
        expect(scrolledTo).toEqual([]);
        await userEvent.setup().click(screen.getByRole('button', { name: 'Malaysia' }));
        // Moved before they are drawn, the row would move the old country's cards; moved smoothly, the
        // new country's cards would run past from wherever it was.
        expect(scrolledTo).toEqual([{ to: { left: 0, behavior: 'instant' }, first: '/golf/m-0' }]);
    });
```

It failed with `expected [] to deeply equal [ { to: { left: +0, …(1) }, …(1) } ]`. Then, in the component, `choose` goes and the chips call `setPicked(c)`. The reset is a layout effect (`useIsomorphicLayoutEffect`, as in `step-search.tsx`, imported with `useLayoutEffect`):

```tsx
/** A layout effect in the browser; on the server, where React only warns about one, a plain effect. */
const useIsomorphicLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;
```

```tsx
    // Another country's row starts at its first card: put there once that country's cards are drawn,
    // and at once. Moved before, the row would move the old country's cards; moved smoothly, the new
    // country's cards would run past from wherever it was.
    const drawn = useRef(country);
    useIsomorphicLayoutEffect(() => {
        if (drawn.current === country) return;
        drawn.current = country;
        rowRef.current?.scrollTo({ left: 0, behavior: 'instant' });
    }, [country]);
```

In the browser after the fix: at the far end, Malaysia puts the row at 0 with its first course first, and so does All countries. Pressing the chip already chosen leaves the row where it is.

- [ ] **Step 3: At 390 × 844**

Check:
- the chips row swipes;
- no arrows are drawn when the pointer is coarse (emulate touch, or check the rule's presence);
- the cards are smaller;
- nothing runs past the screen's edge (`document.documentElement.scrollWidth <= innerWidth`).

- [ ] **Step 4: Clean up**

Stop both preview servers by their task ids. Run `git checkout -- tsconfig.json` (Next adds an include) and delete `.next-preview-golf`.

## After the plan

The rest of the earlier approval (2026-12-29) then goes ahead:
- fast-forward `feat/airport-lounges` in `cheapestgo-app-v2-nearby` to `feat/golf-deemples`;
- add the 4 approved lines to api-v2's `.env`, and clear the `golf:partner:*` Redis keys;
- restart the user's API by touching `src/server.ts`;
- check :4000 and :3002.
