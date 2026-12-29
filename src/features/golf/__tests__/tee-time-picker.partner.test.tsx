import React from 'react';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderWithIntl } from '@/shared/testing/renderWithIntl';
import { useSearchStore } from '@/shared/stores/search.store';
import en from '@/locales/en.json';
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
 * The booking band on a partner's course (spec 2026-12-29-golf-deemples-only §5): its days and its
 * tee times with their prices, shown and not picked, since the golfer picks the time and pays on the
 * partner's site; and one Book on Deemples, always there, through our redirect page.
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

/** A tee time's box, by its clock time. */
const slot = async (time: RegExp) => (await screen.findByText(time)).closest('[data-key]') as HTMLElement;
const book = () => screen.getAllByRole('link', { name: /^Book on Deemples/ });

describe('TeeTimePicker on a partner course', () => {
    it('greys the days the partner has no tee times on', async () => {
        renderWithIntl(<TeeTimePicker course={course} />);
        await slot(/^8:50/);
        expect(screen.getByRole('button', { name: '25 December 2026, no tee times' })).toBeDisabled();
        expect(screen.getByRole('button', { name: '26 December 2026' })).toBeEnabled();
    });

    it('shows the one price once when every time shares it, and lets none be picked', async () => {
        renderWithIntl(<TeeTimePicker course={course} />);
        expect(within(await slot(/^8:50/)).queryByText('MYR 230.00')).toBeNull();
        expect(screen.getByText(/^MYR 230.00 per player as Deemples charges it/)).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: /^8:50/ })).toBeNull();
        expect(screen.queryByText(en.golf.teeTimes.pickHint)).toBeNull();
        expect(screen.queryByText(/Total for/)).toBeNull();
        expect(api.fetchTeeTimeQuote).not.toHaveBeenCalled();
    });

    it('puts the price on each time when prices differ', async () => {
        answer([offer(), offer({ id: 'dm-102', localTime: '09:00', startsAt: '2026-12-24T01:00:00Z', allInPerPlayer: 250 })]);
        renderWithIntl(<TeeTimePicker course={course} />);
        expect(within(await slot(/^8:50/)).getByText('MYR 230.00')).toBeInTheDocument();
        expect(within(await slot(/^9:00/)).getByText('MYR 250.00')).toBeInTheDocument();
        expect(screen.getByText(/^Price per player as Deemples charges it/)).toBeInTheDocument();
    });

    it('says nothing of our own free cancellation or charging, which Deemples sets', async () => {
        renderWithIntl(<TeeTimePicker course={course} />);
        await slot(/^8:50/);
        expect(screen.queryByText(/Free cancellation/)).toBeNull();
        expect(screen.queryByText(en.golf.teeTimes.chargedAfter)).toBeNull();
    });

    it('marks a time the party is too small for, and says the minimum', async () => {
        const user = userEvent.setup();
        renderWithIntl(<TeeTimePicker course={course} />);
        expect(await slot(/^8:50/)).not.toHaveAttribute('aria-disabled');
        await user.click(screen.getByRole('button', { name: '1' }));
        await waitFor(() => expect(api.fetchTeeTimes).toHaveBeenLastCalledWith('palm-ridge-golf-club', { date: '2026-12-24', players: 1, currency: 'MYR' }));
        await waitFor(() => expect(screen.getByText(/^8:50/).closest('[data-key]')).toHaveAttribute('aria-disabled', 'true'));
        expect(within(await slot(/^8:50/)).getByText('2 players minimum')).toBeInTheDocument();
    });

    it("names each time's holes when a day mixes them", async () => {
        answer([offer(), offer({ id: 'dm-102', localTime: '09:00', startsAt: '2026-12-24T01:00:00Z', partner: details({ holes: 9 }) })]);
        renderWithIntl(<TeeTimePicker course={course} />);
        expect(within(await slot(/^8:50/)).getByText('18 holes')).toBeInTheDocument();
        expect(within(await slot(/^9:00/)).getByText('9 holes')).toBeInTheDocument();
    });

    it('does not name the holes when every time has the same', async () => {
        renderWithIntl(<TeeTimePicker course={course} />);
        expect(within(await slot(/^8:50/)).queryByText(/holes/)).toBeNull();
    });

    it("offers the partner's site before any time is picked, in a new tab, through our redirect page", async () => {
        renderWithIntl(<TeeTimePicker course={course} />);
        await slot(/^8:50/);
        expect(book()).toHaveLength(1);
        expect(book()[0]).toHaveAttribute('href', BOOK_HREF);
        expect(book()[0]).toHaveAttribute('target', '_blank');
        expect(book()[0]).toHaveAttribute('rel', 'sponsored noopener');
        expect(screen.getByText("You'll pick your tee time and pay on Deemples.")).toBeInTheDocument();
    });

    it('keeps the day and the party in the address, and no time, even from a link that had one', async () => {
        const user = userEvent.setup();
        renderWithIntl(<TeeTimePicker course={course} initial={{ date: '2026-12-24', players: 2, time: 'dm-101' }} />);
        await slot(/^8:50/);
        await waitFor(() => expect(nav.replace).toHaveBeenLastCalledWith('/golf/palm-ridge-golf-club?date=2026-12-24&players=2', { scroll: false }));
        await user.click(screen.getByRole('button', { name: '3' }));
        await waitFor(() => expect(nav.replace).toHaveBeenLastCalledWith('/golf/palm-ridge-golf-club?date=2026-12-24&players=3', { scroll: false }));
    });

    it("offers the partner's site and its next day with tee times on a day without, and no request to our team", async () => {
        answer([]);
        renderWithIntl(<TeeTimePicker course={course} />);
        expect(await screen.findByText(en.golf.teeTimes.none)).toBeInTheDocument();
        expect(book()[0]).toHaveAttribute('href', BOOK_HREF);
        expect(screen.getByRole('button', { name: /^Next tee times: Sat 26 Dec/ })).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: en.golf.teeTimes.request })).toBeNull();
        expect(screen.queryByText(en.golf.teeTimes.requestLead)).toBeNull();
    });

    it("still offers the partner's site, once, when its tee times do not load", async () => {
        api.fetchTeeTimes.mockRejectedValue(new Error('503'));
        renderWithIntl(<TeeTimePicker course={course} />);
        expect(await screen.findByText("Tee times didn't load.")).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
        expect(book()).toHaveLength(1);
        expect(book()[0]).toHaveAttribute('href', BOOK_HREF);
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
