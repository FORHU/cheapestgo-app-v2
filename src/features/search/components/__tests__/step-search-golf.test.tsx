/**
 * Golf in the landing search (spec 2026-12-29-golf-deemples-only §4): it asks only which course. GO
 * sends a partner course's golfer straight to the partner, through our redirect page, and opens one
 * of our own courses' page, where the day and party are picked. The partner's site cannot take
 * either from a link, so the search asks for neither.
 */
import React from 'react';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderWithIntl } from '@/shared/testing/renderWithIntl';
import { useSearchStore } from '@/shared/stores/search.store';
import { formatCurrency } from '@/shared/lib/format';
import type { GolfCourse } from '@/features/golf/types';
import { GOLF_FACE, lastGolfSearch } from '@/features/golf/lib/last-search';

const push = vi.hoisted(() => vi.fn());
const api = vi.hoisted(() => ({ fetchGolfCatalogue: vi.fn() }));
vi.mock('@/features/search/api/destinations.api', () => ({ autocompleteDestinations: vi.fn() }));
vi.mock('@/features/golf/api/golf.api', () => api);
vi.mock('@/i18n/navigation', () => ({
    useRouter: () => ({ push }),
    Link: ({ children, href, ...rest }: { children: React.ReactNode; href: string }) => <a href={href} {...rest}>{children}</a>,
}));

import { StepSearch } from '../step-search';

const course = (over: Partial<GolfCourse> = {}): GolfCourse => ({
    id: '1', slug: 'wack-wack', name: 'Wack Wack', country: 'Philippines', city: 'Mandaluyong', address: null,
    description: '', holes: 36, par: 72, greenFeeFrom: 120000, currency: 'KRW', imageUrls: [],
    amenities: [], status: 'published', createdAt: '', updatedAt: '', timezone: 'Asia/Manila', bookingWindowDays: 60, freeCancelHours: 48,
    scheduleCount: 1, bookable: true, ...over,
});
const sky = course({ id: '2', slug: 'sky72', name: 'Sky72', city: 'Incheon', country: 'South Korea', greenFeeFrom: null, bookingWindowDays: 5 });
const BOOK_URL = 'https://deemples.com/my/course/palm-ridge-golf-club';
const palm = course({
    id: '3', slug: 'palm-ridge-golf-club', name: 'Palm Ridge', city: 'Kuala Lumpur', country: 'Malaysia',
    partner: { id: 'deemples', name: 'Deemples', bookUrl: BOOK_URL },
});

const FIND = 'Find tee times';
const ASK = 'Where do you want to play?';

beforeEach(() => {
    push.mockReset();
    api.fetchGolfCatalogue.mockReset();
    sessionStorage.clear();
    window.dataLayer = [];
    useSearchStore.setState({ userCurrency: 'KRW' });
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 10, 10, 9, 0));
});
afterEach(() => vi.useRealTimers());

describe('golf — the course, then straight to it', () => {
    it('asks for the course first, with the courses as tiles and the way to the rest', () => {
        renderWithIntl(<StepSearch mode="golf" courses={[course(), sky]} />);
        expect(screen.getByRole('heading', { name: ASK })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /Wack Wack/ })).toHaveTextContent(`from ${formatCurrency(120000, 'KRW')}`);
        expect(screen.getByRole('button', { name: /Sky72/ })).toBeInTheDocument();
        expect(screen.getByRole('link', { name: 'All courses →' })).toHaveAttribute('href', '/golf');
    });

    it('asks nothing after the course: no day, no players', () => {
        renderWithIntl(<StepSearch mode="golf" courses={[course()]} />);
        expect(screen.getByRole('button', { name: FIND })).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Next: dates' })).toBeNull();
        // The steps along the top name only the course.
        expect(screen.getByRole('button', { name: /Course/ })).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: /When/ })).toBeNull();
        expect(screen.queryByRole('button', { name: /Who/ })).toBeNull();
    });

    it('will not go anywhere without a course', async () => {
        const user = userEvent.setup();
        renderWithIntl(<StepSearch mode="golf" courses={[course()]} />);
        await user.click(screen.getByRole('button', { name: FIND }));
        expect(screen.getByRole('heading', { name: ASK })).toBeInTheDocument();
        expect(push).not.toHaveBeenCalled();
    });

    it('narrows the courses as the visitor types, and says when none match', async () => {
        const user = userEvent.setup();
        renderWithIntl(<StepSearch mode="golf" courses={[course(), sky]} />);
        const field = screen.getByRole('combobox', { name: ASK });

        await user.type(field, 'korea');
        expect(screen.getByRole('option', { name: /Sky72/ })).toBeInTheDocument();
        expect(screen.queryByRole('option', { name: /Wack Wack/ })).toBeNull();

        await user.clear(field);
        await user.type(field, 'zzz');
        expect(screen.getByText('No course matches “zzz”.')).toBeInTheDocument();
    });

    it('finds courses by country with a typo, and offers the countries there are when nothing fits', async () => {
        const user = userEvent.setup();
        renderWithIntl(<StepSearch mode="golf" courses={[course(), sky]} />);
        const field = screen.getByRole('combobox');

        await user.type(field, 'phillipines');
        expect(screen.getByRole('option', { name: /Wack Wack/ })).toBeInTheDocument();
        expect(screen.queryByRole('option', { name: /Sky72/ })).not.toBeInTheDocument();
        expect(screen.getByText('Close matches for “phillipines”')).toBeInTheDocument();

        await user.clear(field);
        await user.type(field, 'indonisia');
        expect(screen.getByText('No course matches “indonisia”.')).toBeInTheDocument();
        expect(screen.getByText('Where you can play')).toBeInTheDocument();
        await user.click(screen.getByRole('button', { name: /South Korea/ }));
        expect(field).toHaveValue('South Korea');
        expect(screen.getByRole('option', { name: /Sky72/ })).toBeInTheDocument();
    });

    it("sends a partner course's golfer straight to the partner, through our redirect page, and counts the click", async () => {
        const user = userEvent.setup();
        renderWithIntl(<StepSearch mode="golf" courses={[palm, course()]} />);

        await user.click(screen.getByRole('button', { name: /Palm Ridge/ }));
        await user.click(screen.getByRole('button', { name: FIND }));

        expect(push).toHaveBeenCalledWith(`/go/deemples?to=${encodeURIComponent(BOOK_URL)}&from=golf_search`);
        expect(window.dataLayer).toEqual([{
            event: 'referral_link_clicked', referral_partner: 'deemples', category: 'golf_tee_time', placement: 'golf_search',
            city: 'Kuala Lumpur',
        }]);
        expect(lastGolfSearch()).toBe(GOLF_FACE);
    });

    it("opens one of our own courses' page, where the day and party are picked", async () => {
        const user = userEvent.setup();
        renderWithIntl(<StepSearch mode="golf" courses={[course(), sky]} />);

        await user.click(screen.getByRole('button', { name: /Wack Wack/ }));
        await user.click(screen.getByRole('button', { name: FIND }));

        expect(push).toHaveBeenCalledWith('/golf/wack-wack');
        expect(window.dataLayer).toEqual([]);
        expect(lastGolfSearch()).toBe(GOLF_FACE);
    });

    it('asks for the catalogue itself, in the visitor\'s currency, when it was not handed one', async () => {
        api.fetchGolfCatalogue.mockResolvedValue({ courses: [course()], countries: [] });
        renderWithIntl(<StepSearch mode="golf" />);
        await waitFor(() => expect(api.fetchGolfCatalogue).toHaveBeenCalledWith({ currency: 'KRW' }));
        expect(await screen.findByRole('button', { name: /Wack Wack/ })).toBeInTheDocument();
    });

    it('says when the courses are still coming, and when there are none', () => {
        const { unmount } = renderWithIntl(<StepSearch mode="golf" courses={null} />);
        expect(screen.getByText('Loading courses…')).toBeInTheDocument();
        unmount();
        renderWithIntl(<StepSearch mode="golf" courses={[]} />);
        expect(screen.getByText('No courses are open for booking yet.')).toBeInTheDocument();
    });
});
