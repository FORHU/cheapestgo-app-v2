import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { renderWithIntl } from '@/shared/testing/renderWithIntl';
import { airport, answer, loungeAt } from './lounge-fixtures';

/**
 * "Airport lounges" under the flight results: LoungePair's offers at each airport the trip leaves
 * from and lands at, a row per kind, every one as a photo card, each opening LoungePair through our redirect page
 * (which adds the brand's tag). Not there at all while loading, without lounges, or when api-v2
 * fails.
 */

const api = vi.hoisted(() => ({ post: vi.fn() }));
vi.mock('@/shared/lib/http', () => ({ http: { get: vi.fn(async () => ({})), post: api.post, delete: vi.fn() } }));
vi.mock('@/shared/stores/search.store', () => ({ useUserCurrency: () => 'USD' }));
vi.mock('@/i18n/navigation', () => ({
    // next-intl's own, for `localePrefix: 'as-needed'`: English unprefixed, the rest under theirs.
    getPathname: ({ href, locale }: { href: string; locale: string }) => (locale === 'en' ? '' : `/${locale}`) + href,
    Link: ({ href, children, ...rest }: { href: string; children: React.ReactNode } & Record<string, unknown>) => (
        <a href={href} {...rest}>{children}</a>
    ),
}));
vi.mock('next/image', () => ({
    // eslint-disable-next-line @next/next/no-img-element
    default: ({ src, alt }: { src: string; alt: string }) => <img src={src} alt={alt} />,
}));

import { AirportLounges } from '../components/airport-lounges';

const ONE_WAY = {
    origin: 'MNL', destination: 'ICN', departureDate: '2027-01-12', returnDate: null,
    adults: 1, children: 0, infants: 0, cabinClass: 'economy', currency: 'USD',
};
const ROUND_TRIP = { ...ONE_WAY, returnDate: '2027-01-20' };

/** Lets React Query hand its answer to the component (it notifies on the next task). */
const settle = () => act(() => new Promise(resolve => setTimeout(resolve, 20)));

let warn: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
    api.post.mockReset();
    window.dataLayer = [];
    warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => warn.mockRestore());

describe('the Airport lounges section', () => {
    it('asks api-v2 for the airports the trip leaves from and lands at, saying where it goes', async () => {
        api.post.mockResolvedValue(answer(airport('MNL', 'Manila', 2)));
        renderWithIntl(<AirportLounges query={ROUND_TRIP} />);
        await screen.findByRole('region', { name: 'Airport lounges' });
        expect(api.post).toHaveBeenCalledWith(
            '/referrals/lounges',
            { airports: ['MNL', 'ICN'], arrivals: ['ICN'], route: { origin: 'MNL', destination: 'ICN' } },
            expect.anything(),
        );
    });

    it('puts what serves arrivals between the way out and the way home, with nothing to compare there', async () => {
        api.post.mockResolvedValue({ ...answer(airport('MNL', 'Manila', 2), airport('ICN', 'Seoul', 2)), arrivals: [airport('ICN', 'Seoul', 2)] });
        renderWithIntl(<AirportLounges query={ROUND_TRIP} search="origin=MNL&destination=ICN" />);
        await screen.findByRole('region', { name: 'Airport lounges' });
        expect(screen.getAllByRole('heading', { level: 3 }).map(h => h.textContent)).toEqual([
            'Flying out of Manila (MNL)', 'Landing in Seoul (ICN)', 'Flying home from Seoul (ICN)',
        ]);
        expect(screen.getAllByRole('link', { name: /^Compare lounges at/ }).map(l => l.getAttribute('aria-label'))).toEqual([
            'Compare lounges at Manila (MNL)', 'Compare lounges at Seoul (ICN)',
        ]);
    });

    it('shows where a one-way trip lands, and reports a click there as an arrival', async () => {
        api.post.mockResolvedValue({ ...answer(airport('MNL', 'Manila', 1)), arrivals: [{ ...airport('ICN', 'Seoul', 0), lounges: [loungeAt('ICN', 7)] }] });
        renderWithIntl(<AirportLounges query={ONE_WAY} />);
        await screen.findByRole('region', { name: 'Airport lounges' });
        expect(screen.getAllByRole('heading', { level: 3 }).map(h => h.textContent)).toEqual([
            'Flying out of Manila (MNL)', 'Landing in Seoul (ICN)',
        ]);
        fireEvent.click(screen.getByRole('link', { name: /Lounge 7/ }));
        expect(window.dataLayer).toEqual([expect.objectContaining({ airport: 'ICN', leg: 'arrival', kind: 'lounge', position: 1 })]);
    });

    it('splits an airport into a row per kind, lounges first, and calls the section "and more"', async () => {
        api.post.mockResolvedValue(answer({
            ...airport('MNL', 'Manila', 0),
            lounges: [loungeAt('MNL', 1, { kind: 'spa' }), loungeAt('MNL', 2), loungeAt('MNL', 3, { kind: 'sleep' }), loungeAt('MNL', 4)],
        }));
        renderWithIntl(<AirportLounges query={ONE_WAY} />);
        await screen.findByRole('region', { name: 'Airport lounges and more' });
        expect(screen.getAllByRole('heading', { level: 4 }).map(h => h.textContent)).toEqual(['Lounges', 'Spas', 'Sleep pods']);
        expect(screen.getAllByRole('link', { name: /Lounge \d/ }).map(a => a.getAttribute('title')))
            .toEqual(['Lounge 2', 'Lounge 4', 'Lounge 1', 'Lounge 3']);
    });

    it('has no kind headings where there are only lounges', async () => {
        api.post.mockResolvedValue(answer(airport('MNL', 'Manila', 2)));
        renderWithIntl(<AirportLounges query={ONE_WAY} />);
        await screen.findByRole('region', { name: 'Airport lounges' });
        expect(screen.queryAllByRole('heading', { level: 4 })).toEqual([]);
    });

    it('groups the lounges by airport, in trip order, saying which way the traveller is flying', async () => {
        api.post.mockResolvedValue(answer(airport('MNL', 'Manila', 2), airport('ICN', null, 1)));
        renderWithIntl(<AirportLounges query={ROUND_TRIP} />);
        await screen.findByRole('region', { name: 'Airport lounges' });
        expect(screen.getByText('Booked and paid on LoungePair. Prices are confirmed there.')).toBeInTheDocument();
        expect(screen.getAllByRole('heading', { level: 3 }).map(h => h.textContent)).toEqual([
            'Flying out of Manila (MNL)',
            'Flying home from ICN',
        ]);
    });

    it('shows every lounge LoungePair has at the airport, and no "See all"', async () => {
        api.post.mockResolvedValue(answer(airport('MNL', 'Manila', 9)));
        renderWithIntl(<AirportLounges query={ONE_WAY} />);
        await screen.findByRole('region', { name: 'Airport lounges' });
        expect(screen.getAllByRole('link', { name: /Lounge \d/ })).toHaveLength(9);
        expect(screen.getAllByRole('link')).toHaveLength(9);
    });

    it('draws a lounge as a photo card: its name, its price and its terminal on the photo, in that order', async () => {
        api.post.mockResolvedValue(answer(airport('MNL', 'Manila', 2)));
        renderWithIntl(<AirportLounges query={ONE_WAY} />);

        const first = await screen.findByRole('link', { name: /Lounge 1/ });
        const [name, price, terminal] = [
            within(first).getByText('Lounge 1'), within(first).getByText('From $31'), within(first).getByText('Terminal 1'),
        ];
        expect(name.compareDocumentPosition(price) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        expect(price.compareDocumentPosition(terminal) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        expect(name).not.toHaveClass('sr-only');
        expect(first).toHaveAttribute('title', 'Lounge 1');
        expect(first.querySelector('img')).toHaveAttribute('src', 'https://images.loungepair.com/1.jpg');

        // No photo: the card keeps its shape, with a sofa where the photo would be.
        const second = screen.getByRole('link', { name: /Lounge 2/ });
        expect(within(second).getByText('Lounge 2')).toBeInTheDocument();
        expect(within(second).getByText('Terminal 2')).toBeInTheDocument();
        expect(second.querySelector('img')).toBeNull();
    });

    it('names where the lounge is when LoungePair gives no terminal', async () => {
        api.post.mockResolvedValue(answer({ ...airport('MNL', 'Manila', 0), lounges: [loungeAt('MNL', 1, { terminal: null })] }));
        renderWithIntl(<AirportLounges query={ONE_WAY} />);
        const card = await screen.findByRole('link', { name: /Lounge 1/ });
        expect(within(card).getByText('Airside, near gate 11')).toBeInTheDocument();
    });

    it('shows the name and the place when LoungePair gives no price', async () => {
        api.post.mockResolvedValue(answer({ ...airport('MNL', 'Manila', 0), lounges: [loungeAt('MNL', 1, { price: null })] }));
        renderWithIntl(<AirportLounges query={ONE_WAY} />);
        const card = await screen.findByRole('link', { name: /Lounge 1/ });
        expect(within(card).queryByText(/^From /)).toBeNull();
        expect(within(card).getByText('Lounge 1', { selector: ':not(.sr-only)' })).toBeInTheDocument();
    });

    it('sends each lounge through our redirect page, in a new tab, marked sponsored', async () => {
        api.post.mockResolvedValue(answer(airport('MNL', 'Manila', 2)));
        renderWithIntl(<AirportLounges query={ONE_WAY} />);
        await screen.findByRole('region', { name: 'Airport lounges' });
        const links = screen.getAllByRole('link');
        expect(links).toHaveLength(2);
        links.forEach((link, i) => {
            const url = new URL(link.getAttribute('href')!, 'https://cheapestgo.com');
            expect(url.pathname).toBe('/go/loungepair');
            expect(url.searchParams.get('to')).toBe(`https://www.loungepair.com/at/MNL/lounge-${i + 1}/`);
            expect(link).toHaveAttribute('target', '_blank');
            expect(link).toHaveAttribute('rel', 'sponsored noopener');
            expect(link).toHaveTextContent('(opens in a new tab)');
        });
    });

    it('reports a click on a lounge, with where it stood', async () => {
        api.post.mockResolvedValue(answer(airport('MNL', 'Manila', 5)));
        renderWithIntl(<AirportLounges query={ONE_WAY} />);
        fireEvent.click(await screen.findByRole('link', { name: /Lounge 5/ }));
        expect(window.dataLayer).toEqual([{
            event: 'lounge_clicked', referral_partner: 'loungepair', placement: 'flight_results', airport: 'MNL', leg: 'outbound', kind: 'lounge',
            lounge_id: 'MNL-5', position: 5, price: 35, currency: 'USD',
        }]);
    });

    it("opens each airport's own page, carrying the search, where there are lounges to compare", async () => {
        api.post.mockResolvedValue(answer(airport('MNL', 'Manila', 2), airport('ICN', 'Seoul', 1)));
        renderWithIntl(<AirportLounges query={ROUND_TRIP} search="origin=MNL&destination=ICN&depart=2027-01-12" />);
        const link = await screen.findByRole('link', { name: 'Compare lounges at Manila (MNL)' });
        expect(link).toHaveAttribute('href', '/flights/lounges?origin=MNL&destination=ICN&depart=2027-01-12&airport=MNL');
        expect(link).not.toHaveAttribute('target');
        // Seoul has the one: nothing to compare it with.
        expect(screen.queryByRole('link', { name: /Seoul/ })).toBeNull();
    });

    it('is not there when no airport has lounges', async () => {
        api.post.mockResolvedValue(answer(airport('MNL', 'Manila', 0)));
        const { container } = renderWithIntl(<AirportLounges query={ONE_WAY} />);
        await waitFor(() => expect(api.post).toHaveBeenCalled());
        await settle();
        expect(container).toBeEmptyDOMElement();
    });

    it('is not there when api-v2 fails', async () => {
        api.post.mockRejectedValue(new Error('offline'));
        const { container } = renderWithIntl(<AirportLounges query={ONE_WAY} />);
        await waitFor(() => expect(api.post).toHaveBeenCalled());
        await settle();
        expect(container).toBeEmptyDOMElement();
    });

    it('asks nothing, and is not there, without a search', () => {
        const { container } = renderWithIntl(<AirportLounges query={null} />);
        expect(container).toBeEmptyDOMElement();
        expect(api.post).not.toHaveBeenCalled();
    });
});
