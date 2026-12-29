/**
 * The landing page's Golf tab (spec 2026-12-29-golf-landing-course-cards): a chip per country and
 * one sideways row of course cards, each opening our page for the course.
 */
import React from 'react';
import { fireEvent, screen, within } from '@testing-library/react';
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

/** jsdom has no element scrolling: each call to `scrollTo`, with the first card in the row as it was made. */
let scrolledTo: { to: unknown; first: string | null }[] = [];

beforeEach(() => {
    api.fetchGolfCatalogue.mockReset();
    sessionStorage.clear();
    useSearchStore.setState({ userCurrency: 'USD' });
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

    it("puts the row back at its first card at once, when the chosen country's cards are in it", async () => {
        renderWithIntl(<GolfCourseCards courses={catalogue} />);
        expect(scrolledTo).toEqual([]);
        await userEvent.setup().click(screen.getByRole('button', { name: 'Malaysia' }));
        // Moved before they are drawn, the row would move the old country's cards; moved smoothly, the
        // new country's cards would run past from wherever it was.
        expect(scrolledTo).toEqual([{ to: { left: 0, behavior: 'instant' }, first: '/golf/m-0' }]);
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
