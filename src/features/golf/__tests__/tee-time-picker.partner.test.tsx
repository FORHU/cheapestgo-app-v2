import React from 'react';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderWithIntl } from '@/shared/testing/renderWithIntl';
import { useSearchStore } from '@/shared/stores/search.store';
import type { GolfCourse, PartnerOfferDetails, TeeTimeDay, TeeTimeOffer } from '@/features/golf/types';

const api = vi.hoisted(() => ({ fetchTeeTimes: vi.fn(), fetchTeeTimeQuote: vi.fn() }));
const nav = vi.hoisted(() => ({ replace: vi.fn(), push: vi.fn() }));
vi.mock('@/features/golf/api/golf.api', () => api);
vi.mock('@/i18n/navigation', () => ({
    useRouter: () => nav,
    Link: ({ children, href, ...rest }: { children: React.ReactNode; href: string }) => <a href={href} {...rest}>{children}</a>,
    getPathname: ({ href, locale }: { href: string; locale: string }) => (locale === 'en' ? href : `/${locale}${href}`),
}));

import { TeeTimePicker } from '@/features/golf/components/tee-time-picker';

/**
 * The booking band on a partner's course (spec 2026-12-23-golf-deemples-partner §7.4): its closed
 * days and its minimum party greyed, nothing quoted, the partner's price summed up, and Book sending
 * the golfer to the partner's site through our redirect page.
 */

const BOOK_URL = 'https://site.example/my/course/palm-ridge-golf-club';
const BOOK_HREF = `/go/deemples?to=${encodeURIComponent(BOOK_URL)}&from=course_page`;

const course: GolfCourse = {
    id: 'deemples:c-1', slug: 'palm-ridge-golf-club', name: 'Palm Ridge Golf Club', country: 'Malaysia', city: '',
    address: null, description: '', holes: null, par: null, greenFeeFrom: 230, currency: 'MYR', imageUrls: [], amenities: [],
    status: 'published', createdAt: '', updatedAt: '', timezone: 'Etc/GMT-8', bookingWindowDays: 60, freeCancelHours: 0,
    scheduleCount: 0, bookable: true, venue: 'course',
    partner: { id: 'deemples', name: 'Deemples', bookUrl: BOOK_URL },
};

const details = (over: Partial<PartnerOfferDetails> = {}): PartnerOfferDetails => ({
    minPlayers: 2, holes: 18, partyTotal: 460, local: { currency: 'MYR', partyTotal: 460 }, priceGroups: [],
    payAtCourse: [{ label: 'Caddy', amount: 90, currency: 'MYR', sharedBy: 2 }], note: null, ...over,
});

const offer = (over: Partial<TeeTimeOffer> = {}): TeeTimeOffer => ({
    id: 'dm-101', startsAt: '2026-12-24T00:50:00Z', localTime: '08:50', spotsLeft: 4, allInPerPlayer: 230, currency: 'MYR',
    partner: details(), ...over,
});

const day = (over: Partial<TeeTimeDay> = {}): TeeTimeDay => ({
    timezone: 'Etc/GMT-8', date: '2026-12-24', firstDate: '2026-12-24', lastDate: '2026-12-27', players: 2,
    openDates: ['2026-12-24', '2026-12-26', '2026-12-27'], teeTimes: [offer()], ...over,
});

/** api-v2 answers the day asked (the first open day when none is), for the party asked, with these times. */
const answer = (teeTimes: TeeTimeOffer[]) =>
    api.fetchTeeTimes.mockImplementation(async (_slug: string, opts: { date?: string; players: number }) =>
        day({ date: opts.date ?? '2026-12-24', players: opts.players, teeTimes }));

beforeEach(() => {
    vi.clearAllMocks();
    useSearchStore.setState({ userCurrency: 'MYR' });
    answer([offer()]);
});

const time = (label: string) => screen.findByRole('button', { name: new RegExp(`^${label}`) });

describe('TeeTimePicker on a partner course', () => {
    it('greys the days the partner has no tee times on', async () => {
        renderWithIntl(<TeeTimePicker course={course} />);
        await time('8:50');
        expect(screen.getByRole('button', { name: '25 December 2026' })).toBeDisabled();
        expect(screen.getByRole('button', { name: '26 December 2026' })).toBeEnabled();
    });

    it('greys a time the party is too small for, and says the minimum', async () => {
        const user = userEvent.setup();
        renderWithIntl(<TeeTimePicker course={course} />);
        expect(await time('8:50')).toBeEnabled();
        await user.click(screen.getByRole('button', { name: '1' }));
        await waitFor(() => expect(api.fetchTeeTimes).toHaveBeenLastCalledWith('palm-ridge-golf-club', { date: '2026-12-24', players: 1, currency: 'MYR' }));
        const chip = await time('8:50');
        await waitFor(() => expect(chip).toBeDisabled());
        expect(within(chip).getByText('2 players minimum')).toBeInTheDocument();
    });

    it("names each time's holes when a day mixes them", async () => {
        answer([offer(), offer({ id: 'dm-102', localTime: '09:00', startsAt: '2026-12-24T01:00:00Z', partner: details({ holes: 9 }) })]);
        renderWithIntl(<TeeTimePicker course={course} />);
        expect(within(await time('8:50')).getByText('18 holes')).toBeInTheDocument();
        expect(within(await time('9:00')).getByText('9 holes')).toBeInTheDocument();
    });

    it('does not name the holes when every time has the same', async () => {
        renderWithIntl(<TeeTimePicker course={course} />);
        expect(within(await time('8:50')).queryByText(/holes/)).toBeNull();
    });

    it('quotes nothing, and sums up the picked time as the partner charges it', async () => {
        const user = userEvent.setup();
        renderWithIntl(<TeeTimePicker course={course} />);
        await time('8:50');
        expect(screen.getByText(/^Price per player as Deemples charges it/)).toBeInTheDocument();

        await user.click(await time('8:50'));
        expect(screen.getByText(/8:50 AM · 2 players · 18 holes$/)).toBeInTheDocument();
        expect(screen.getByText('Paid at the course: Caddy MYR 90.00 (shared by 2)')).toBeInTheDocument();
        expect(screen.getByText('Total for 2 players')).toBeInTheDocument();
        expect(screen.getByText('MYR 460.00')).toBeInTheDocument();
        expect(screen.getByText("You'll pick this time again on Deemples and pay there, in MYR.")).toBeInTheDocument();
        expect(screen.queryByText(/Deemples charges/)).toBeNull();
        expect(screen.queryByText(/only charged once the course confirms/)).toBeNull();
        expect(api.fetchTeeTimeQuote).not.toHaveBeenCalled();
    });

    it('says what the partner charges when the page shows another currency', async () => {
        useSearchStore.setState({ userCurrency: 'KRW' });
        answer([offer({ allInPerPlayer: 245000, currency: 'KRW', partner: details({ partyTotal: 490000 }) })]);
        const user = userEvent.setup();
        renderWithIntl(<TeeTimePicker course={course} />);
        await user.click(await time('8:50'));
        expect(screen.getByText('₩490,000')).toBeInTheDocument();
        expect(screen.getByText('Deemples charges MYR 460.00')).toBeInTheDocument();
        expect(screen.getByText("You'll pick this time again on Deemples and pay there, in MYR.")).toBeInTheDocument();
    });

    it("shows the partner's price groups and its note", async () => {
        answer([offer({ partner: details({ priceGroups: [{ label: 'Resident', perPlayer: 200 }, { label: 'Visitor', perPlayer: 230 }], note: 'Soft spikes only.' }) })]);
        const user = userEvent.setup();
        renderWithIntl(<TeeTimePicker course={course} />);
        await user.click(await time('8:50'));
        expect(screen.getByText('Per player: Resident MYR 200.00 · Visitor MYR 230.00')).toBeInTheDocument();
        expect(screen.getByText('Soft spikes only.')).toBeInTheDocument();
    });

    it("books on the partner's site, in a new tab, through our redirect page", async () => {
        const user = userEvent.setup();
        renderWithIntl(<TeeTimePicker course={course} />);
        await user.click(await time('8:50'));
        const book = screen.getByRole('link', { name: /^Book on Deemples/ });
        expect(book).toHaveAttribute('href', BOOK_HREF);
        expect(book).toHaveAttribute('target', '_blank');
        expect(book).toHaveAttribute('rel', 'sponsored noopener');
    });

    it("keeps the partner's tee time in the address", async () => {
        const user = userEvent.setup();
        renderWithIntl(<TeeTimePicker course={course} />);
        await user.click(await time('8:50'));
        await waitFor(() => expect(nav.replace).toHaveBeenLastCalledWith(
            '/golf/palm-ridge-golf-club?date=2026-12-24&players=2&time=dm-101', { scroll: false },
        ));
    });

    it("still offers the partner's site when its tee times do not load", async () => {
        api.fetchTeeTimes.mockRejectedValue(new Error('503'));
        renderWithIntl(<TeeTimePicker course={course} />);
        expect(await screen.findByText("Tee times didn't load.")).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
        expect(screen.getByRole('link', { name: /^Book on Deemples/ })).toHaveAttribute('href', BOOK_HREF);
    });

    it('offers every day of its window when nothing came back, to try another', async () => {
        vi.useFakeTimers({ toFake: ['Date'] });
        vi.setSystemTime(new Date('2026-12-24T02:00:00Z'));
        try {
            api.fetchTeeTimes.mockRejectedValue(new Error('503'));
            const user = userEvent.setup();
            renderWithIntl(<TeeTimePicker course={{ ...course, bookingWindowDays: 3 }} />);
            await screen.findByText("Tee times didn't load.");
            expect(screen.getByRole('button', { name: '24 December 2026' })).toBeEnabled();
            expect(screen.getByRole('button', { name: '26 December 2026' })).toBeEnabled();
            expect(screen.queryByRole('button', { name: '27 December 2026' })).toBeNull();

            await user.click(screen.getByRole('button', { name: '26 December 2026' }));
            await waitFor(() => expect(api.fetchTeeTimes).toHaveBeenLastCalledWith('palm-ridge-golf-club', { date: '2026-12-26', players: 2, currency: 'MYR' }));
        } finally {
            vi.useRealTimers();
        }
    });
});
