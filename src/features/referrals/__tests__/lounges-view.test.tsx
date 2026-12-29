import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import en from '@/locales/en.json';
import { renderWithIntl } from '@/shared/testing/renderWithIntl';
import { airport, answer, loungeAt } from './lounge-fixtures';

/**
 * The lounges page: one airport's lounges, sorted and filtered, one of them picked, and a way on to
 * LoungePair with it. Nothing on it says more than LoungePair told us, or than the search knows: not
 * the traveller's terminal, not what is inside a lounge.
 *
 * Two ways in: a flight card's "Compare lounges", for that flight, and the Lounges tab's search, for
 * an airport on its own. A bar at the top changes the search either way.
 */

const api = vi.hoisted(() => ({ post: vi.fn() }));
vi.mock('@/shared/lib/http', () => ({ http: { get: vi.fn(async () => ({})), post: api.post, delete: vi.fn() } }));
vi.mock('@/shared/stores/search.store', () => ({ useUserCurrency: () => 'USD' }));
vi.mock('@/shared/components/ThemeContext', () => ({ useTheme: () => ({ theme: 'dark', toggleTheme: vi.fn() }) }));
vi.mock('@/features/landing/components/landing-header', () => ({ LandingHeader: () => null }));
const push = vi.hoisted(() => vi.fn());
vi.mock('@/i18n/navigation', () => ({
    getPathname: ({ href, locale }: { href: string; locale: string }) => (locale === 'en' ? '' : `/${locale}`) + href,
    Link: ({ href, children, ...rest }: { href: string; children: React.ReactNode } & Record<string, unknown>) => (
        <a href={href} {...rest}>{children}</a>
    ),
    useRouter: () => ({ push }),
}));
const autocompleteDestinations = vi.hoisted(() => vi.fn());
vi.mock('@/features/search/api/destinations.api', () => ({ autocompleteDestinations }));
vi.mock('next/image', () => ({
    // eslint-disable-next-line @next/next/no-img-element
    default: ({ src, alt }: { src: string; alt: string }) => <img src={src} alt={alt} />,
}));

import { LoungesView } from '../components/lounges-view';
import { loungesPage } from '../lib/lounges-page';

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

/** From a flight card: the flight search, and the airport. */
async function open() {
    const view = renderWithIntl(<LoungesView page={loungesPage(SEARCH)} />);
    await screen.findAllByRole('article');
    return view;
}

/** From the Lounges tab: an airport, a way and a number of people. */
async function openSearch(query = 'airport=MNL&way=out&people=2') {
    const view = renderWithIntl(<LoungesView page={loungesPage(query)} />);
    await screen.findAllByRole('article');
    return view;
}

const searchBar = () => screen.getByRole('search', { name: 'Lounge search' });
const barButton = (name: string) => within(searchBar()).getByRole('button', { name });

let warn: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
    api.post.mockReset();
    api.post.mockResolvedValue(answer(MNL));
    push.mockReset();
    autocompleteDestinations.mockReset();
    autocompleteDestinations.mockResolvedValue([]);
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
        renderWithIntl(<LoungesView page={loungesPage(SEARCH)} />);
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

describe('from a flight', () => {
    it('says nothing of the kind of flight a lounge is for: api-v2 has left out the wrong kind', async () => {
        api.post.mockResolvedValue(answer({ ...MNL, lounges: [{ ...MNL.lounges[0], serves: 'international' }, MNL.lounges[1]] }));
        await open();
        expect(screen.queryByText('International flights only')).toBeNull();
    });
});

describe('a lounge search, from the Lounges tab', () => {
    it('asks for the airport on the way out, for no flight in particular', async () => {
        await openSearch();
        expect(api.post).toHaveBeenCalledWith('/referrals/lounges', { airports: ['MNL'] }, expect.anything());
    });

    it('says where, which way and for how many, and has no way back to flights', async () => {
        await openSearch();
        expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Airport lounges in Manila (MNL)');
        expect(screen.getByText('Flying out · 2 people')).toBeInTheDocument();
        expect(screen.queryByRole('link', { name: 'Back to flights' })).toBeNull();
    });

    it('says which kind of flight a lounge is only for', async () => {
        api.post.mockResolvedValue(answer({
            ...MNL,
            lounges: [
                { ...MNL.lounges[0], serves: 'international' },
                { ...MNL.lounges[1], serves: 'domestic' },
                { ...MNL.lounges[2], serves: null },
            ],
        }));
        await openSearch();
        expect(within(card('Garden Lounge')).getByText('International flights only')).toBeInTheDocument();
        expect(within(card('Harbour Lounge')).getByText('Domestic flights only')).toBeInTheDocument();
        expect(card('Skyline Lounge')).not.toHaveTextContent(/flights only/);
    });

    it('adds up a pass for each person', async () => {
        await openSearch('airport=MNL&people=3');
        expect(bar()).toHaveTextContent('From $96');
        expect(bar()).toHaveTextContent('3 adult passes');
    });

    it('reports that the lounge was found by a lounge search', async () => {
        await openSearch();
        fireEvent.click(go());
        expect(window.dataLayer).toEqual([expect.objectContaining({ placement: 'lounge_search', leg: 'outbound', airport: 'MNL' })]);
    });
});

describe('a lounge search, just landed', () => {
    const LANDED = {
        ...airport('MNL', 'Manila', 0),
        lounges: [loungeAt('MNL', 7, { name: 'Arrivals Lounge', terminal: 'Terminal 3', price: { amount: 30, currency: 'USD' } })],
    };
    beforeEach(() => api.post.mockResolvedValue({ ...answer(MNL), arrivals: [LANDED] }));

    it("asks for the airport's offers for arriving travellers, and shows only those", async () => {
        await openSearch('airport=MNL&way=in&people=1');
        expect(api.post).toHaveBeenCalledWith('/referrals/lounges', { airports: ['MNL'], arrivals: ['MNL'] }, expect.anything());
        expect(cards()).toEqual(['Arrivals Lounge']);
        expect(screen.getByText('Just landed · 1 person')).toBeInTheDocument();
    });

    it('asks the traveller to check the terminal they land at', async () => {
        await openSearch('airport=MNL&way=in&people=1');
        expect(screen.getAllByText('Check which terminal you land at before you buy a pass.').length).toBeGreaterThan(0);
        expect(screen.queryByText('Check which terminal your flight leaves from before you buy a pass.')).toBeNull();
    });

    it('reports a lounge found on landing as one for arrivals', async () => {
        await openSearch('airport=MNL&way=in&people=1');
        fireEvent.click(go());
        expect(window.dataLayer).toEqual([expect.objectContaining({ placement: 'lounge_search', leg: 'arrival' })]);
    });
});

describe('the search bar', () => {
    it('says what is being searched', async () => {
        await openSearch();
        expect(barButton('Flying out')).toBeInTheDocument();
        expect(barButton('Manila (MNL)')).toBeInTheDocument();
        expect(barButton('2 people')).toBeInTheDocument();
    });

    // A 360px phone has room for the way in words, the airport's code and the people's number,
    // beside the back arrow when there is one; a screen reader still hears each in full.
    it('gives a phone the short forms, and a screen reader the full ones', async () => {
        await openSearch();
        const short = (name: string) =>
            [...barButton(name).querySelectorAll('[aria-hidden="true"]')].map(el => el.textContent).filter(Boolean);
        expect(short('Manila (MNL)')).toEqual(['MNL']);
        expect(short('2 people')).toEqual(['2']);
    });

    it('searches again for having just landed', async () => {
        await openSearch();
        fireEvent.click(barButton('Flying out'));
        fireEvent.click(screen.getByRole('radio', { name: /Just landed/ }));
        expect(push).toHaveBeenCalledWith('/lounges?airport=MNL&way=in&people=2');
    });

    it('searches another airport, from the popular ones', async () => {
        await openSearch();
        fireEvent.click(barButton('Manila (MNL)'));
        expect(screen.getByText('Popular airports')).toBeInTheDocument();
        fireEvent.click(screen.getByRole('option', { name: /Seoul \(ICN\)/ }));
        expect(push).toHaveBeenCalledWith('/lounges?airport=ICN&way=out&people=2');
    });

    it('searches an airport typed in, from the airport index', async () => {
        autocompleteDestinations.mockResolvedValue([
            { type: 'airport', title: 'Cebu (CEB)', subtitle: 'Mactan-Cebu International Airport · Philippines', code: 'CEB', countryCode: '' },
        ]);
        await openSearch();
        fireEvent.click(barButton('Manila (MNL)'));
        fireEvent.change(screen.getByRole('combobox', { name: 'Airport' }), { target: { value: 'cebu' } });
        fireEvent.click(await screen.findByRole('option', { name: /Cebu \(CEB\)/ }));
        expect(autocompleteDestinations).toHaveBeenCalledWith('cebu', 'flights', undefined, expect.any(AbortSignal));
        expect(push).toHaveBeenCalledWith('/lounges?airport=CEB&way=out&people=2');
    });

    it('picks an airport with the keyboard', async () => {
        await openSearch();
        fireEvent.click(barButton('Manila (MNL)'));
        const field = screen.getByRole('combobox', { name: 'Airport' });
        fireEvent.keyDown(field, { key: 'ArrowDown' });
        fireEvent.keyDown(field, { key: 'ArrowDown' });
        expect(screen.getByRole('option', { name: /Seoul \(ICN\)/ })).toHaveAttribute('aria-selected', 'true');
        fireEvent.keyDown(field, { key: 'Enter' });
        expect(push).toHaveBeenCalledWith('/lounges?airport=ICN&way=out&people=2');
    });

    it('searches again for more people once they are done, and no further than nine', async () => {
        await openSearch('airport=MNL&people=8');
        fireEvent.click(barButton('8 people'));
        fireEvent.click(screen.getByRole('button', { name: 'More people' }));
        expect(screen.getByRole('button', { name: 'More people' })).toBeDisabled();
        expect(push).not.toHaveBeenCalled();
        fireEvent.click(screen.getByRole('button', { name: 'Done' }));
        expect(push).toHaveBeenCalledWith('/lounges?airport=MNL&way=out&people=9');
    });

    it('closes on Escape without searching', async () => {
        await openSearch();
        fireEvent.click(barButton('Flying out'));
        expect(screen.getByRole('radio', { name: /Just landed/ })).toBeInTheDocument();
        fireEvent.keyDown(document, { key: 'Escape' });
        expect(screen.queryByRole('radio', { name: /Just landed/ })).toBeNull();
        expect(push).not.toHaveBeenCalled();
    });

    it("starts a flight's page as flying out with its adults, and makes a change a lounge search of its own", async () => {
        await open();
        expect(barButton('Flying out')).toBeInTheDocument();
        expect(barButton('2 people')).toBeInTheDocument();
        fireEvent.click(barButton('Flying out'));
        fireEvent.click(screen.getByRole('radio', { name: /Just landed/ }));
        expect(push).toHaveBeenCalledWith('/lounges?airport=MNL&way=in&people=2');
    });
});

describe('the filters, as the search changes', () => {
    const ICN = {
        ...airport('ICN', 'Seoul', 0),
        lounges: [
            loungeAt('ICN', 1, { name: 'Han Lounge', terminal: 'Terminal 1', price: { amount: 33, currency: 'USD' } }),
            loungeAt('ICN', 2, { name: 'Sky Hub', terminal: 'Terminal 2', price: { amount: 36, currency: 'USD' } }),
            loungeAt('ICN', 3, { name: 'Matina', terminal: 'Terminal 1', price: { amount: 38, currency: 'USD' } }),
        ],
    };

    /** One query client for the whole test, so an airport looked at before is answered at once. */
    function renderKept(query: string) {
        const client = new QueryClient({ defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } } });
        const wrapper = ({ children }: { children: React.ReactNode }) => (
            <QueryClientProvider client={client}>
                <NextIntlClientProvider locale="en" messages={en}>{children}</NextIntlClientProvider>
            </QueryClientProvider>
        );
        return render(<LoungesView page={loungesPage(query)} />, { wrapper });
    }

    beforeEach(() => {
        api.post.mockImplementation(async (_path: string, body: { airports: string[] }) => answer(body.airports[0] === 'ICN' ? ICN : MNL));
    });

    it('keeps them when only the people change', async () => {
        const view = renderKept('airport=MNL&people=2');
        await screen.findAllByRole('article');
        fireEvent.click(within(sidebar()).getByRole('button', { name: /^Terminal 1/ }));
        expect(cards()).toEqual(['Harbour Lounge', 'Runway Lounge']);

        view.rerender(<LoungesView page={loungesPage('airport=MNL&people=3')} />);
        expect(cards()).toEqual(['Harbour Lounge', 'Runway Lounge']);
    });

    it('starts them over at another airport, even one already looked at', async () => {
        const view = renderKept('airport=ICN');
        await screen.findAllByRole('article');
        view.rerender(<LoungesView page={loungesPage('airport=MNL')} />);
        await screen.findByRole('heading', { level: 1, name: /Manila/ });
        fireEvent.click(within(sidebar()).getByRole('button', { name: /^Terminal 2/ }));
        expect(cards()).toEqual(['Garden Lounge']);

        view.rerender(<LoungesView page={loungesPage('airport=ICN')} />);
        expect(cards()).toEqual(['Han Lounge', 'Sky Hub', 'Matina']);
    });
});

describe('a lounge search with no airport', () => {
    it('asks for one, and asks nothing of api-v2', async () => {
        renderWithIntl(<LoungesView page={loungesPage('')} />);
        expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Airport lounges');
        expect(screen.getByText('Pick an airport to see its lounges.')).toBeInTheDocument();
        expect(barButton('Airport')).toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: 'Pick an airport' }));
        expect(screen.getByRole('combobox', { name: 'Airport' })).toBeInTheDocument();
        expect(api.post).not.toHaveBeenCalled();
    });

    it('keeps the way and the people chosen first for the airport picked after', async () => {
        renderWithIntl(<LoungesView page={loungesPage('way=in&people=2')} />);
        fireEvent.click(screen.getByRole('button', { name: 'Pick an airport' }));
        fireEvent.click(screen.getByRole('option', { name: /Seoul \(ICN\)/ }));
        expect(push).toHaveBeenCalledWith('/lounges?airport=ICN&way=in&people=2');
    });
});

describe('a lounge search without lounges', () => {
    it('says so, asks again on request, and offers another airport rather than the flights', async () => {
        api.post.mockResolvedValue(answer(airport('MNL', 'Manila', 0)));
        renderWithIntl(<LoungesView page={loungesPage('airport=MNL')} />);
        expect(await screen.findByText('No lounges to show right now')).toBeInTheDocument();
        expect(screen.getByText("We couldn't find lounge passes at this airport. Try again, or pick another airport.")).toBeInTheDocument();
        expect(screen.queryByRole('link', { name: 'Back to flights' })).toBeNull();

        fireEvent.click(screen.getByRole('button', { name: 'Change airport' }));
        expect(screen.getByRole('combobox', { name: 'Airport' })).toBeInTheDocument();
    });
});
