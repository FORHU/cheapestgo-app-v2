/**
 * Golf in the landing search, asked as Stays and Flights are: which course, then which day, then how
 * many players. The last step opens the course page's tee-time picker on that day for that party.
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
import { lastBookableDay } from '@/features/golf/lib/booking-window';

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

const NEXT_DATES = 'Next: dates';
const NEXT_PLAYERS = 'Next: players';
const FIND = 'Find tee times';

beforeEach(() => {
    push.mockReset();
    api.fetchGolfCatalogue.mockReset();
    sessionStorage.clear();
    useSearchStore.setState({ userCurrency: 'KRW' });
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 10, 10, 9, 0));
});
afterEach(() => vi.useRealTimers());

describe('golf — course, then when, then players', () => {
    it('asks for the course first, with the courses as tiles and the way to the rest', () => {
        renderWithIntl(<StepSearch mode="golf" courses={[course(), sky]} />);
        expect(screen.getByRole('heading', { name: 'Where do you want to play?' })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /Wack Wack/ })).toHaveTextContent(`from ${formatCurrency(120000, 'KRW')}`);
        expect(screen.getByRole('button', { name: /Sky72/ })).toBeInTheDocument();
        expect(screen.getByRole('link', { name: 'All courses →' })).toHaveAttribute('href', '/golf');
    });

    it('will not move on without a course', async () => {
        const user = userEvent.setup();
        renderWithIntl(<StepSearch mode="golf" courses={[course()]} />);
        await user.click(screen.getByRole('button', { name: NEXT_DATES }));
        expect(screen.getByRole('heading', { name: 'Where do you want to play?' })).toBeInTheDocument();
    });

    it('narrows the courses as the visitor types, and says when none match', async () => {
        const user = userEvent.setup();
        renderWithIntl(<StepSearch mode="golf" courses={[course(), sky]} />);
        const field = screen.getByRole('combobox', { name: 'Where do you want to play?' });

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

    it('opens a picked course for the party, and lets the course choose its first day', async () => {
        const user = userEvent.setup();
        renderWithIntl(<StepSearch mode="golf" courses={[course(), sky]} />);

        await user.click(screen.getByRole('button', { name: /Wack Wack/ }));
        await user.click(screen.getByRole('button', { name: NEXT_DATES }));
        expect(screen.getByRole('heading', { name: 'When do you want to play?' })).toBeInTheDocument();
        await user.click(screen.getByRole('button', { name: NEXT_PLAYERS }));
        await user.click(screen.getByRole('button', { name: FIND }));

        expect(push).toHaveBeenCalledWith('/golf/wack-wack?players=2');
        expect(lastGolfSearch()).toBe(GOLF_FACE);
    });

    it('puts a picked day and party size in the address, as the calendar shows the day', async () => {
        const user = userEvent.setup();
        renderWithIntl(<StepSearch mode="golf" courses={[course()]} />);

        await user.type(screen.getByRole('combobox', { name: 'Where do you want to play?' }), 'wack');
        await user.click(screen.getByRole('option', { name: /Wack Wack/ }));
        await user.click(screen.getByRole('button', { name: NEXT_DATES }));
        await user.click(screen.getByText('20'));
        await user.click(screen.getByRole('button', { name: NEXT_PLAYERS }));
        await user.click(screen.getByRole('button', { name: 'More players' }));
        await user.click(screen.getByRole('button', { name: FIND }));

        expect(push).toHaveBeenCalledWith('/golf/wack-wack?date=2026-11-20&players=3');
    });

    it('keeps the party to what the course page can price: one to four', async () => {
        const user = userEvent.setup();
        renderWithIntl(<StepSearch mode="golf" courses={[course()]} />);
        await user.click(screen.getByRole('button', { name: /Wack Wack/ }));
        await user.click(screen.getByRole('button', { name: NEXT_DATES }));
        await user.click(screen.getByRole('button', { name: NEXT_PLAYERS }));

        await user.click(screen.getByRole('button', { name: 'Fewer players' }));
        expect(screen.getByRole('button', { name: 'Fewer players' })).toBeDisabled();
        for (let i = 0; i < 4; i++) await user.click(screen.getByRole('button', { name: 'More players' }));
        expect(screen.getByRole('button', { name: 'More players' })).toBeDisabled();
    });

    it('stops the calendar at the last day the course lists', async () => {
        const user = userEvent.setup();
        renderWithIntl(<StepSearch mode="golf" courses={[sky]} />);
        await user.click(screen.getByRole('button', { name: /Sky72/ }));
        await user.click(screen.getByRole('button', { name: NEXT_DATES }));
        // Today is the 10th and the window five days: the 14th is the last day it lists.
        expect(screen.getByText('14')).not.toHaveAttribute('aria-disabled');
        expect(screen.getByText('15')).toHaveAttribute('aria-disabled', 'true');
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

describe('lastBookableDay', () => {
    it('is today and the window\'s other days after it, as api-v2 lists them', () => {
        const last = lastBookableDay(course({ bookingWindowDays: 60 }), new Date(2026, 10, 5, 9));
        expect([last.getFullYear(), last.getMonth(), last.getDate()]).toEqual([2027, 0, 3]);
    });
});
