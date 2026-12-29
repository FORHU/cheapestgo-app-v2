import React from 'react';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithIntl, withIntl } from '@/shared/testing/renderWithIntl';
import { formatCurrency } from '@/shared/lib/format';
import en from '@/locales/en.json';
import { useSearchStore } from '@/shared/stores/search.store';
import type { GolfCourse } from '@/features/golf/types';

const push = vi.hoisted(() => vi.fn());
vi.mock('@/i18n/navigation', () => ({
    Link: ({ children, href, ...rest }: { children: React.ReactNode; href: string }) => <a href={href} {...rest}>{children}</a>,
    useRouter: () => ({ push }),
}));
const api = vi.hoisted(() => ({ fetchGolfCatalogue: vi.fn() }));
vi.mock('@/features/golf/api/golf.api', () => api);

import { GolfSentence } from '@/features/golf/components/golf-sentence';
import { GOLF_FACE, lastGolfSearch } from '@/features/golf/lib/last-search';

/**
 * Golf's search sentence (spec 2026-12-29-golf-deemples-only §4): "Tee off at [course]." GO sends a
 * partner course's golfer straight to the partner, through our redirect page, and opens one of our
 * own courses' page. It asks for no day and no party: the partner's site cannot take either from a link.
 */

const course = (over: Partial<GolfCourse> = {}): GolfCourse => ({
    id: '1', slug: 'wack-wack', name: 'Wack Wack', country: 'Philippines', city: 'Mandaluyong', address: null,
    description: '', holes: 36, par: 72, greenFeeFrom: 120000, currency: 'KRW', imageUrls: [],
    amenities: [], status: 'published', createdAt: '', updatedAt: '', timezone: 'Asia/Manila', bookingWindowDays: 60, freeCancelHours: 48,
    scheduleCount: 1, bookable: true, ...over,
});
const sky = course({ id: '2', slug: 'sky72', name: 'Sky72', city: 'Incheon', country: 'South Korea', greenFeeFrom: null });
const BOOK_URL = 'https://deemples.com/my/course/palm-ridge-golf-club';
const palm = course({
    id: '3', slug: 'palm-ridge-golf-club', name: 'Palm Ridge', city: 'Kuala Lumpur', country: 'Malaysia',
    partner: { id: 'deemples', name: 'Deemples', bookUrl: BOOK_URL },
});

const G = en.search.golf;
const go = () => screen.getByRole('button', { name: en.landing.search.go });

beforeEach(() => {
    push.mockReset();
    api.fetchGolfCatalogue.mockReset();
    useSearchStore.setState({ userCurrency: 'KRW' });
    window.dataLayer = [];
});

describe('GolfSentence', () => {
    it('reads as a sentence with one blank, the course', () => {
        renderWithIntl(<GolfSentence courses={[course()]} />);
        expect(screen.getByText('the course')).toBeInTheDocument();
        expect(screen.queryByText('the first open day')).toBeNull();
        expect(screen.queryByText('2 players')).toBeNull();
    });

    it('will not go anywhere without a course: it shakes and opens the course list', async () => {
        renderWithIntl(<GolfSentence courses={[course()]} />);
        await userEvent.setup().click(go());
        expect(screen.getByRole('textbox', { name: G.findCourse })).toBeInTheDocument();
        expect(push).not.toHaveBeenCalled();
    });

    it("sends a partner course's golfer straight to the partner, through our redirect page, and counts the click", async () => {
        const user = userEvent.setup();
        renderWithIntl(<GolfSentence courses={[palm]} />);
        await user.click(screen.getByText('the course'));
        await user.click(screen.getByRole('button', { name: /Palm Ridge/ }));
        // Picking the course closes the list: there is nothing else to ask.
        expect(screen.queryByRole('textbox', { name: G.findCourse })).toBeNull();
        expect(screen.getByText('Palm Ridge')).toBeInTheDocument();

        await user.click(go());
        expect(push).toHaveBeenCalledWith(`/go/deemples?to=${encodeURIComponent(BOOK_URL)}&from=golf_search`);
        expect(window.dataLayer).toEqual([{
            event: 'referral_link_clicked', referral_partner: 'deemples', category: 'golf_tee_time', placement: 'golf_search',
            city: 'Kuala Lumpur',
        }]);
    });

    it("opens one of our own courses' page, where the day and party are picked", async () => {
        const user = userEvent.setup();
        renderWithIntl(<GolfSentence courses={[course(), sky]} />);
        await user.click(screen.getByText('the course'));
        const row = screen.getByRole('button', { name: /Wack Wack/ });
        expect(row).toHaveTextContent(`from ${formatCurrency(120000, 'KRW')}`);
        await user.click(row);

        await user.click(go());
        expect(push).toHaveBeenCalledWith('/golf/wack-wack');
        expect(window.dataLayer).toEqual([]);
    });

    it('is the search the course page goes back to', async () => {
        sessionStorage.clear();
        renderWithIntl(<GolfSentence courses={[course()]} coursePick={{ slug: 'wack-wack' }} />);
        expect(lastGolfSearch()).toBe('/golf');

        await userEvent.setup().click(go());
        expect(lastGolfSearch()).toBe(GOLF_FACE);
    });

    it('takes a course picked outside it, and says which course it holds', async () => {
        const onCourseChange = vi.fn();
        renderWithIntl(<GolfSentence courses={[course()]} coursePick={{ slug: 'wack-wack' }} onCourseChange={onCourseChange} />);
        expect(screen.getByText('Wack Wack')).toBeInTheDocument();
        await waitFor(() => expect(onCourseChange).toHaveBeenLastCalledWith('wack-wack'));
    });

    it('narrows the list as the visitor types', async () => {
        const user = userEvent.setup();
        renderWithIntl(<GolfSentence courses={[course(), sky]} />);
        await user.click(screen.getByText('the course'));
        await user.type(screen.getByRole('textbox', { name: G.findCourse }), 'korea');
        expect(screen.getByRole('button', { name: /Sky72/ })).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: /Wack Wack/ })).toBeNull();

        await user.clear(screen.getByRole('textbox', { name: G.findCourse }));
        await user.type(screen.getByRole('textbox', { name: G.findCourse }), 'zzz');
        expect(screen.getByText('No course matches “zzz”.')).toBeInTheDocument();
    });

    it('names a course with no city by its country alone', async () => {
        const user = userEvent.setup();
        renderWithIntl(<GolfSentence courses={[course({ id: '4', slug: 'palm-hills', name: 'Palm Hills', city: '', country: 'Malaysia' })]} />);
        await user.click(screen.getByText('the course'));
        const row = screen.getByRole('button', { name: /Palm Hills/ });
        expect(within(row).getByText('Malaysia')).toBeInTheDocument();
        expect(row).not.toHaveTextContent('·');
    });

    it('says when the courses are still coming, and when there are none, and always offers the catalogue', async () => {
        const user = userEvent.setup();
        const { rerender } = renderWithIntl(<GolfSentence courses={null} />);
        await user.click(screen.getByText('the course'));
        expect(screen.getByText(G.loading)).toBeInTheDocument();
        expect(screen.getByRole('link', { name: G.allCourses })).toHaveAttribute('href', '/golf');

        rerender(withIntl(<GolfSentence courses={[]} />));
        expect(screen.getByText(G.none)).toBeInTheDocument();
        expect(screen.getByRole('link', { name: G.allCourses })).toBeInTheDocument();
    });

    it("asks for the catalogue itself, in the visitor's currency, when it was not handed one", async () => {
        api.fetchGolfCatalogue.mockResolvedValue({ courses: [course()], countries: [] });
        const user = userEvent.setup();
        renderWithIntl(<GolfSentence />);
        await waitFor(() => expect(api.fetchGolfCatalogue).toHaveBeenCalledWith({ currency: 'KRW' }));
        await user.click(screen.getByText('the course'));
        expect(await screen.findByRole('button', { name: /Wack Wack/ })).toBeInTheDocument();
    });
});
