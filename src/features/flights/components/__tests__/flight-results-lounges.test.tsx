import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { renderWithIntl } from '@/shared/testing/renderWithIntl';
import type { FlightOffer } from '@/shared/types';
import { answer, loungeAt } from '@/features/referrals/__tests__/lounge-fixtures';
import { ROUND_TRIP } from './fixtures';

/**
 * The lounges in each flight result's card: a row at its foot, "3 lounges in Terminal 1 from $35",
 * that opens LoungePair's lounges in the terminal the flight leaves from, cheapest first, as
 * ticket stubs that each open LoungePair through our redirect page, and a link to the page that
 * compares the airport's. One open at a time; no row where the airline names no terminal or there
 * are no lounges in it.
 */

const api = vi.hoisted(() => ({ post: vi.fn() }));
vi.mock('@/i18n/navigation', () => ({
    useRouter: () => ({ push: vi.fn() }),
    getPathname: ({ href, locale }: { href: string; locale: string }) => (locale === 'en' ? '' : `/${locale}`) + href,
    Link: ({ href, children, ...rest }: { href: string; children: React.ReactNode } & Record<string, unknown>) => (
        <a href={href} {...rest}>{children}</a>
    ),
}));
vi.mock('@/shared/auth/store', () => ({ useAuthStore: () => ({ user: null }) }));
vi.mock('@/shared/lib/http', () => ({ http: { get: vi.fn(async () => ({})), post: api.post, delete: vi.fn() } }));
vi.mock('@/shared/stores/search.store', () => ({ useUserCurrency: () => 'USD' }));
vi.mock('next/image', () => ({
    // eslint-disable-next-line @next/next/no-img-element
    default: ({ src, alt }: { src: string; alt: string }) => <img src={src} alt={alt} />,
}));

import { FlightResults } from '../flight-results';

/** A flight out of `origin`, from the terminal the airline names (none: `undefined`). */
const flight = (id: string, origin: string, terminal?: string): FlightOffer => {
    const [first] = ROUND_TRIP.segments;
    return {
        ...ROUND_TRIP,
        offerId: id,
        physicalFlightId: id,
        segments: [{ ...first, origin, departure: { ...first.departure, airport: origin, terminal } }],
    };
};

const SIN = {
    airport: 'SIN',
    city: 'Singapore',
    lounges: [
        loungeAt('SIN', 2, { name: 'Garden Lounge', terminal: 'Terminal 3', location: null, price: { amount: 32, currency: 'USD' } }),
        loungeAt('SIN', 1, { name: 'Plaza Lounge', terminal: 'Terminal 1', location: 'Airside (after security) · International Departures', price: { amount: 35, currency: 'USD' } }),
        loungeAt('SIN', 3, { name: 'Wellness Spa', kind: 'spa', terminal: 'Terminal 1', price: { amount: 38, currency: 'USD' } }),
        loungeAt('SIN', 4, { name: 'Marhaba Lounge', terminal: 'Terminal 1', location: 'Landside (before security)', price: { amount: 40, currency: 'USD' } }),
        loungeAt('SIN', 5, { name: 'Sats Lounge', terminal: 'Terminal 1', location: 'Near gate 7', price: { amount: 40, currency: 'USD' } }),
    ],
};

const OFFERS = [flight('t1', 'SIN', '1'), flight('t3', 'SIN', 'T3'), flight('none', 'SIN'), flight('t2', 'SIN', '2')];
const ROUTE = { origin: 'SIN', destination: 'MNL' };
const SEARCH = 'origin=SIN&destination=MNL&departure=2027-01-20&adults=1';

/** Lets React Query hand its answer over (it notifies on the next task). */
const settle = () => act(() => new Promise(resolve => setTimeout(resolve, 20)));

const rows = () => screen.queryAllByRole('button', { name: /lounges? in Terminal/ });
/** The lounges drawn, each a link to LoungePair in a new tab; not the link to the compare page. */
const lounges = () => screen.queryAllByRole('link', { name: /opens in a new tab/ });

let warn: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
    api.post.mockReset();
    api.post.mockResolvedValue(answer(SIN));
    window.dataLayer = [];
    warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => warn.mockRestore());

describe('the lounges in a flight card', () => {
    it('asks api-v2 once, for the airports the results leave from', async () => {
        renderWithIntl(<FlightResults offers={OFFERS} loading={false} loungeRoute={ROUTE} loungesSearch={SEARCH} />);
        await screen.findByRole('button', { name: /in Terminal 1/ });
        expect(api.post).toHaveBeenCalledTimes(1);
        expect(api.post).toHaveBeenCalledWith('/referrals/lounges', { airports: ['SIN'], route: ROUTE }, expect.anything());
    });

    it("says how many lounges the flight's terminal has, from the cheapest, closed", async () => {
        renderWithIntl(<FlightResults offers={OFFERS} loading={false} loungeRoute={ROUTE} loungesSearch={SEARCH} />);
        await screen.findByRole('button', { name: /in Terminal 1/ });
        // Lounges only: Terminal 1's spa is not counted. No row without a terminal, or in one without lounges.
        expect(rows().map(row => row.textContent)).toEqual([
            '3 lounges in Terminal 1 from $35',
            '1 lounge in Terminal 3 from $32',
        ]);
        rows().forEach(row => expect(row).toHaveAttribute('aria-expanded', 'false'));
        expect(lounges()).toEqual([]);
    });

    it('opens one flight at a time', async () => {
        renderWithIntl(<FlightResults offers={OFFERS} loading={false} loungeRoute={ROUTE} loungesSearch={SEARCH} />);
        const [first, second] = [await screen.findByRole('button', { name: /in Terminal 1/ }), screen.getByRole('button', { name: /in Terminal 3/ })];

        fireEvent.click(first);
        expect(first).toHaveAttribute('aria-expanded', 'true');
        expect(lounges().map(a => a.getAttribute('title'))).toEqual(['Plaza Lounge', 'Marhaba Lounge', 'Sats Lounge']);
        expect(screen.getByText('Not part of your fare. Booked and paid on LoungePair. Prices are confirmed there.')).toBeInTheDocument();

        fireEvent.click(second);
        expect(first).toHaveAttribute('aria-expanded', 'false');
        expect(second).toHaveAttribute('aria-expanded', 'true');
        await waitFor(() => expect(lounges().map(a => a.getAttribute('title'))).toEqual(['Garden Lounge']));

        fireEvent.click(second);
        expect(second).toHaveAttribute('aria-expanded', 'false');
        await waitFor(() => expect(lounges()).toEqual([]));
    });

    it('draws each lounge as a ticket: name, terminal, price, then which side of security', async () => {
        renderWithIntl(<FlightResults offers={OFFERS} loading={false} loungeRoute={ROUTE} loungesSearch={SEARCH} />);
        fireEvent.click(await screen.findByRole('button', { name: /in Terminal 1/ }));

        const [plaza, marhaba, sats] = lounges();
        expect(within(plaza).getByText('Plaza Lounge')).toBeInTheDocument();
        expect(within(plaza).getByText('Terminal 1')).toBeInTheDocument();
        expect(plaza).toHaveTextContent('From $35');
        expect(within(plaza).getByText('After security')).toBeInTheDocument();
        expect(within(marhaba).getByText('Before security')).toBeInTheDocument();
        // LoungePair does not say: the stub is the barcode alone.
        expect(within(sats).queryByText(/security/)).toBeNull();
        expect(sats.querySelector('svg[aria-hidden="true"]')).not.toBeNull();
    });

    it('opens LoungePair through our redirect page, in a new tab, marked sponsored', async () => {
        renderWithIntl(<FlightResults offers={OFFERS} loading={false} loungeRoute={ROUTE} loungesSearch={SEARCH} />);
        fireEvent.click(await screen.findByRole('button', { name: /in Terminal 1/ }));

        const link = screen.getByRole('link', { name: /Plaza Lounge/ });
        const url = new URL(link.getAttribute('href')!, 'https://cheapestgo.com');
        expect(url.pathname).toBe('/go/loungepair');
        expect(url.searchParams.get('to')).toBe('https://www.loungepair.com/at/SIN/lounge-1/');
        expect(link).toHaveAttribute('target', '_blank');
        expect(link).toHaveAttribute('rel', 'sponsored noopener');
        expect(link).toHaveTextContent('(opens in a new tab)');
    });

    it('reports a click, with where the lounge stands among the airport\'s offers', async () => {
        renderWithIntl(<FlightResults offers={OFFERS} loading={false} loungeRoute={ROUTE} loungesSearch={SEARCH} />);
        fireEvent.click(await screen.findByRole('button', { name: /in Terminal 1/ }));
        fireEvent.click(screen.getByRole('link', { name: /Marhaba Lounge/ }));
        expect(window.dataLayer).toEqual([{
            event: 'lounge_clicked', referral_partner: 'loungepair', placement: 'flight_card', airport: 'SIN', leg: 'outbound', kind: 'lounge',
            lounge_id: 'SIN-4', position: 4, price: 40, currency: 'USD',
        }]);
    });

    it("links to the page that compares the airport's offers, carrying the search, in this tab", async () => {
        renderWithIntl(<FlightResults offers={OFFERS} loading={false} loungeRoute={ROUTE} loungesSearch={SEARCH} />);
        fireEvent.click(await screen.findByRole('button', { name: /in Terminal 1/ }));
        const compare = screen.getByRole('link', { name: 'Compare lounges at Singapore (SIN)' });
        expect(compare).toHaveTextContent('Compare lounges');
        expect(compare).toHaveAttribute('href', `/flights/lounges?${SEARCH}&airport=SIN`);
        expect(compare).not.toHaveAttribute('target');
    });

    it('has no compare link for an airport the search does not leave from', async () => {
        // A search for a city's code: the page would not open for one of its airports.
        renderWithIntl(<FlightResults offers={OFFERS} loading={false} loungeRoute={{ origin: 'XSP', destination: 'MNL' }} loungesSearch={SEARCH} />);
        fireEvent.click(await screen.findByRole('button', { name: /in Terminal 1/ }));
        expect(lounges()).toHaveLength(3);
        expect(screen.queryByRole('link', { name: /Compare lounges/ })).toBeNull();
    });

    it('draws no row when api-v2 fails', async () => {
        api.post.mockRejectedValue(new Error('offline'));
        renderWithIntl(<FlightResults offers={OFFERS} loading={false} loungeRoute={ROUTE} loungesSearch={SEARCH} />);
        await waitFor(() => expect(api.post).toHaveBeenCalled());
        await settle();
        expect(rows()).toEqual([]);
        expect(screen.getAllByRole('article')).toHaveLength(4);
    });

    it('asks nothing without the trip', async () => {
        renderWithIntl(<FlightResults offers={OFFERS} loading={false} />);
        await settle();
        expect(api.post).not.toHaveBeenCalled();
        expect(rows()).toEqual([]);
    });
});
