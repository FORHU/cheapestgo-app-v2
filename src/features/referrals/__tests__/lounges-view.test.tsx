import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { renderWithIntl } from '@/shared/testing/renderWithIntl';
import { airport, answer, loungeAt } from './lounge-fixtures';

/**
 * The lounges page: one airport's lounges, sorted and filtered, one of them picked, and a way on to
 * LoungePair with it. Nothing on it says more than LoungePair told us, or than the search knows: not
 * the traveller's terminal, not what is inside a lounge.
 */

const api = vi.hoisted(() => ({ post: vi.fn() }));
vi.mock('@/shared/lib/http', () => ({ http: { get: vi.fn(async () => ({})), post: api.post, delete: vi.fn() } }));
vi.mock('@/shared/stores/search.store', () => ({ useUserCurrency: () => 'USD' }));
vi.mock('@/shared/components/ThemeContext', () => ({ useTheme: () => ({ theme: 'dark', toggleTheme: vi.fn() }) }));
vi.mock('@/features/landing/components/landing-header', () => ({ LandingHeader: () => null }));
vi.mock('@/i18n/navigation', () => ({
    getPathname: ({ href, locale }: { href: string; locale: string }) => (locale === 'en' ? '' : `/${locale}`) + href,
    Link: ({ href, children, ...rest }: { href: string; children: React.ReactNode } & Record<string, unknown>) => (
        <a href={href} {...rest}>{children}</a>
    ),
}));
vi.mock('next/image', () => ({
    // eslint-disable-next-line @next/next/no-img-element
    default: ({ src, alt }: { src: string; alt: string }) => <img src={src} alt={alt} />,
}));

import { LoungesView } from '../components/lounges-view';
import { loungesTrip } from '../lib/lounges-page';

const DEPART = new Date(Date.now() + 60 * 86_400_000).toISOString().slice(0, 10);
const SEARCH = `origin=Manila+%28MNL%29&destination=ICN&depart=${DEPART}&adults=2&children=1&airport=MNL`;

/** Cheapest first, as api-v2 answers: $32 T2, $35 T1, $37 T3, $40 T1. */
const MNL = {
    ...airport('MNL', 'Manila', 0),
    lounges: [
        loungeAt('MNL', 1, { name: 'Garden Lounge', terminal: 'Terminal 2', location: 'Airside (after security) · International Departures', price: { amount: 32, currency: 'USD' } }),
        loungeAt('MNL', 2, { name: 'Harbour Lounge', terminal: 'Terminal 1', price: { amount: 35, currency: 'USD' } }),
        loungeAt('MNL', 3, { name: 'Skyline Lounge', terminal: 'Terminal 3', price: { amount: 37, currency: 'USD' } }),
        loungeAt('MNL', 4, { name: 'Runway Lounge', terminal: 'Terminal 1', price: { amount: 40, currency: 'USD' } }),
    ],
};

const cards = () => screen.getAllByRole('article').map(a => within(a).getByRole('heading').textContent);
const card = (name: string) => screen.getAllByRole('article').find(a => within(a).queryByRole('heading', { name }))!;
const pick = (name: string) => within(card(name)).getByRole('button');
const sidebar = () => screen.getByRole('complementary', { name: 'Filters' });
const bar = () => screen.getByRole('region', { name: 'Selected' });
const go = () => within(bar()).getByRole('link');

async function open() {
    const view = renderWithIntl(<LoungesView trip={loungesTrip(SEARCH)!} />);
    await screen.findAllByRole('article');
    return view;
}

let warn: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
    api.post.mockReset();
    api.post.mockResolvedValue(answer(MNL));
    window.dataLayer = [];
    warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => warn.mockRestore());

describe('the lounges page', () => {
    it("asks for this airport's lounges, on this trip", async () => {
        await open();
        expect(api.post).toHaveBeenCalledWith(
            '/referrals/lounges', { airports: ['MNL'], route: { origin: 'MNL', destination: 'ICN' } }, expect.anything(),
        );
    });

    it('says where, when and for how many, and who sells the passes', async () => {
        await open();
        expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Airport lounges in Manila (MNL)');
        const day = new Intl.DateTimeFormat('en', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' }).format(new Date(DEPART));
        expect(screen.getByText(`Flying out ${day} · 3 travellers`)).toBeInTheDocument();
        expect(screen.getByText('4 lounges found')).toBeInTheDocument();
        expect(screen.getByText('Booked and paid on LoungePair. Prices are confirmed there.')).toBeInTheDocument();
    });

    it('goes back to the search it was opened from', async () => {
        await open();
        expect(screen.getByRole('link', { name: 'Back to flights' }))
            .toHaveAttribute('href', `/flights/search?origin=Manila+%28MNL%29&destination=ICN&depart=${DEPART}&adults=2&children=1`);
    });

    it('leads with the cheapest, and lists the rest under it', async () => {
        await open();
        expect(cards()).toEqual(['Garden Lounge', 'Harbour Lounge', 'Skyline Lounge', 'Runway Lounge']);
        const lead = card('Garden Lounge');
        expect(within(lead).getByText('Lowest price at this airport')).toBeInTheDocument();
        expect(within(lead).getByText('Terminal 2')).toBeInTheDocument();
        expect(within(lead).getByText('Airside (after security)')).toBeInTheDocument();
        expect(lead).toHaveTextContent('From $32 / person');
        expect(within(card('Harbour Lounge')).queryByText(/Lowest price/)).toBeNull();
    });

    it('has the first one picked, and another once it is chosen', async () => {
        await open();
        expect(pick('Garden Lounge')).toHaveAttribute('aria-pressed', 'true');
        expect(pick('Garden Lounge')).toHaveTextContent('Selected');
        expect(within(bar()).getByText('Garden Lounge')).toBeInTheDocument();

        fireEvent.click(pick('Runway Lounge'));
        expect(pick('Garden Lounge')).toHaveAttribute('aria-pressed', 'false');
        expect(pick('Garden Lounge')).toHaveTextContent('Select Now');
        expect(pick('Runway Lounge')).toHaveAttribute('aria-pressed', 'true');
        expect(within(bar()).getByText('Runway Lounge')).toBeInTheDocument();
    });

    it("adds up the adults' passes only: the price is an adult's", async () => {
        await open();
        expect(bar()).toHaveTextContent('From $64');
        expect(bar()).toHaveTextContent('Terminal 2 · 2 adult passes');
    });

    it('goes on to LoungePair through our redirect page, in a new tab, marked sponsored', async () => {
        await open();
        fireEvent.click(pick('Harbour Lounge'));
        const url = new URL(go().getAttribute('href')!, 'https://cheapestgo.com');
        expect(url.pathname).toBe('/go/loungepair');
        expect(url.searchParams.get('to')).toBe('https://www.loungepair.com/at/MNL/lounge-2/');
        expect(go()).toHaveAttribute('target', '_blank');
        expect(go()).toHaveAttribute('rel', 'sponsored noopener');
        expect(go()).toHaveAccessibleName('Continue on LoungePair (opens in a new tab)');
    });

    it('reports the lounge it went on with, and that it was from this page', async () => {
        await open();
        fireEvent.click(pick('Skyline Lounge'));
        expect(window.dataLayer).toEqual([]);
        fireEvent.click(go());
        expect(window.dataLayer).toEqual([{
            event: 'lounge_clicked', referral_partner: 'loungepair', placement: 'lounges_page', airport: 'MNL', leg: 'outbound', kind: 'lounge',
            lounge_id: 'MNL-3', position: 3, price: 37, currency: 'USD',
        }]);
    });

    it('has a sofa where a lounge has no photo, and says nothing of a price or terminal it does not have', async () => {
        api.post.mockResolvedValue(answer({ ...MNL, lounges: [MNL.lounges[0], loungeAt('MNL', 9, { name: 'Quiet Lounge', price: null, terminal: null, location: null })] }));
        await open();
        const quiet = card('Quiet Lounge');
        expect(quiet.querySelector('img')).toBeNull();
        expect(quiet).not.toHaveTextContent('From');
        fireEvent.click(pick('Quiet Lounge'));
        expect(bar()).not.toHaveTextContent('From');
        expect(within(bar()).getByText('2 adult passes')).toBeInTheDocument();
    });
});

describe('sorting and filtering', () => {
    it('sorts by terminal, still leading with the cheapest', async () => {
        await open();
        expect(within(sidebar()).getByRole('button', { name: 'Cheapest' })).toHaveAttribute('aria-pressed', 'true');
        fireEvent.click(within(sidebar()).getByRole('button', { name: 'By terminal' }));
        expect(cards()).toEqual(['Garden Lounge', 'Harbour Lounge', 'Runway Lounge', 'Skyline Lounge']);
        fireEvent.click(within(sidebar()).getByRole('button', { name: 'Cheapest' }));
        expect(cards()).toEqual(['Garden Lounge', 'Harbour Lounge', 'Skyline Lounge', 'Runway Lounge']);
    });

    it("keeps one terminal's, says whose lowest price leads, and keeps what was picked", async () => {
        await open();
        fireEvent.click(within(sidebar()).getByRole('button', { name: /^Terminal 1/ }));
        expect(cards()).toEqual(['Harbour Lounge', 'Runway Lounge']);
        expect(screen.getByText('2 lounges found')).toBeInTheDocument();
        expect(within(card('Harbour Lounge')).getByText('Lowest price in Terminal 1')).toBeInTheDocument();
        expect(within(bar()).getByText('Garden Lounge')).toBeInTheDocument();
    });

    it('keeps passes up to a price', async () => {
        await open();
        const slider = within(sidebar()).getByRole('slider', { name: 'Up to' });
        expect(slider).toHaveAttribute('min', '32');
        expect(slider).toHaveAttribute('max', '40');
        expect(slider).toHaveAttribute('aria-valuetext', '$40');
        fireEvent.change(slider, { target: { value: '35' } });
        expect(cards()).toEqual(['Garden Lounge', 'Harbour Lounge']);
        expect(within(sidebar()).getByText('$35')).toBeInTheDocument();
    });

    it('says when nothing is left, and puts everything back', async () => {
        await open();
        fireEvent.click(within(sidebar()).getByRole('button', { name: /^Terminal 3/ }));
        fireEvent.change(within(sidebar()).getByRole('slider'), { target: { value: '35' } });
        expect(screen.queryAllByRole('article')).toHaveLength(0);
        expect(screen.getByText('Nothing matches these filters')).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
        expect(cards()).toHaveLength(4);
    });

    it('has the terminals as chips on a phone, and the rest behind Filters', async () => {
        await open();
        const chips = screen.getByRole('group', { name: 'Filters' });
        const more = within(chips).getByRole('button', { name: 'Filters' });
        expect(more).toHaveAttribute('aria-expanded', 'false');
        expect(within(chips).queryByRole('slider')).toBeNull();
        fireEvent.click(more);
        expect(more).toHaveAttribute('aria-expanded', 'true');
        expect(within(chips).getByRole('slider', { name: 'Up to, per person' })).toBeInTheDocument();
        fireEvent.click(within(chips).getByRole('button', { name: 'Terminal 3' }));
        expect(cards()).toEqual(['Skyline Lounge']);
    });

    it('offers no filters where there is nothing to choose between', async () => {
        api.post.mockResolvedValue(answer({ ...MNL, lounges: [MNL.lounges[0]] }));
        await open();
        expect(screen.queryByRole('complementary')).toBeNull();
        expect(screen.queryByRole('group', { name: 'Filters' })).toBeNull();
    });
});

describe('without lounges', () => {
    it.each([
        ['none are found', () => api.post.mockResolvedValue(answer(airport('MNL', 'Manila', 0)))],
        ['api-v2 fails', () => api.post.mockRejectedValue(new Error('offline'))],
    ])('says so when %s, asks again on request, and offers the way back', async (_what, arrange) => {
        arrange();
        renderWithIntl(<LoungesView trip={loungesTrip(SEARCH)!} />);
        expect(await screen.findByText('No lounges to show right now')).toBeInTheDocument();
        expect(screen.getAllByRole('link', { name: 'Back to flights' }).length).toBeGreaterThan(0);

        api.post.mockResolvedValue(answer(MNL));
        fireEvent.click(screen.getByRole('button', { name: 'Try Again' }));
        expect(await screen.findAllByRole('article')).toHaveLength(4);
    });
});

describe('the bar at the foot', () => {
    it('has the floating buttons make room while it is there', async () => {
        const { unmount } = await open();
        await waitFor(() => expect(document.documentElement).toHaveAttribute('data-foot-bar'));
        unmount();
        expect(document.documentElement).not.toHaveAttribute('data-foot-bar');
    });
});

describe('an airport with more than lounges', () => {
    const SPA = loungeAt('MNL', 5, { name: 'Calm Spa', kind: 'spa', terminal: 'Terminal 2', price: { amount: 45, currency: 'USD' } });

    it('says so in its title and count, and filters by type', async () => {
        api.post.mockResolvedValue(answer({ ...MNL, lounges: [MNL.lounges[0], MNL.lounges[1], SPA] }));
        await open();
        expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Lounges and more in Manila (MNL)');
        expect(screen.getByText('3 found')).toBeInTheDocument();
        fireEvent.click(within(sidebar()).getByRole('button', { name: /^Spas/ }));
        expect(cards()).toEqual(['Calm Spa']);
        expect(screen.getByText('1 found')).toBeInTheDocument();
    });

    it('has the types as chips on a phone, before the terminals', async () => {
        api.post.mockResolvedValue(answer({ ...MNL, lounges: [MNL.lounges[0], SPA] }));
        await open();
        const chips = screen.getByRole('group', { name: 'Filters' });
        expect(within(chips).getAllByRole('button').map(b => b.textContent)).toEqual(['Filters', 'Lounges', 'Spas']);
        fireEvent.click(within(chips).getByRole('button', { name: 'Lounges' }));
        expect(cards()).toEqual(['Garden Lounge']);
    });

    it('offers no type filter where there are only lounges', async () => {
        await open();
        expect(within(sidebar()).queryByRole('button', { name: /^Lounges/ })).toBeNull();
    });
});
