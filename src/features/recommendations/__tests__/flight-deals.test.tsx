import React from 'react';
import { screen, waitFor, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderWithIntl } from '@/shared/testing/renderWithIntl';

const get = vi.hoisted(() => vi.fn());
vi.mock('@/shared/lib/http', () => ({ http: { get } }));

import { FlightDealsView, LandingFlightDeals } from '../components/flight-deals';
import type { FlightDeal, FlightDealsResponse } from '../api/flight-deals.api';
import { useSearchStore } from '@/shared/stores/search.store';

const BKK: FlightDeal = {
    destination: { iata: 'BKK', name: 'Bangkok' },
    airline: { code: '5J', name: 'Cebu Pacific' },
    flightNumber: '929',
    departAt: '2026-12-31T19:20:00+08:00',
    durationMinutes: 215,
    price: { amount: 80, currency: 'USD', basis: 'from' },
    url: 'https://tpo.li/bkk929',
};
const OSA: FlightDeal = {
    ...BKK, destination: { iata: 'OSA', name: 'Osaka' }, airline: { code: 'GK', name: 'Jetstar Japan' },
    departAt: '2027-01-19T02:40:00+08:00', durationMinutes: 260, price: { amount: 120, currency: 'USD', basis: 'from' },
    url: 'https://tpo.li/osa56',
};
const MANILA = { iata: 'MNL', name: 'Manila' };
const ANSWER: FlightDealsResponse = { origin: MANILA, deals: [BKK, OSA] };

/** The deals' cards, in the order shown. */
const dealCards = () => within(screen.getByRole('list')).getAllByRole('listitem');
/** The photo a card shows: decorative, so it has no name; null when the card shows its placeholder. */
const photo = (card: HTMLElement) => {
    const src = card.querySelector('img[alt=""]')?.getAttribute('src');
    return src ? decodeURIComponent(src) : null;
};

/** What the row asked api-v2 for: the path and the query. */
const asked = () => {
    const url = new URL(String(get.mock.calls[0][0]), 'https://api.test');
    return { path: url.pathname, query: Object.fromEntries(url.searchParams) };
};

const flightsFrom = (code: string | undefined) => {
    const state = useSearchStore.getState();
    const [first, ...rest] = state.flightState.flights;
    useSearchStore.setState({
        flightState: {
            ...state.flightState,
            flights: [{ ...first, origin: code ? { type: 'airport', title: code, subtitle: '', code } : null }, ...rest],
        },
    });
};

beforeEach(() => {
    get.mockReset();
    useSearchStore.setState({ userCurrency: 'USD' });
    flightsFrom(undefined);
});

describe('FlightDealsView', () => {
    it('renders nothing without deals', () => {
        const { container } = renderWithIntl(<FlightDealsView origin={MANILA} deals={[]} />);
        expect(container).toBeEmptyDOMElement();
    });

    it('names the city the deals leave from, and the site they were found on', () => {
        renderWithIntl(<FlightDealsView origin={MANILA} deals={[BKK]} />);
        expect(screen.getByRole('heading', { name: 'Flight deals from Manila' })).toBeInTheDocument();
        expect(screen.getByText('One-way fares found on Aviasales')).toBeInTheDocument();
    });

    it('names the city by its code when the feed gave no name', () => {
        renderWithIntl(<FlightDealsView origin={{ iata: 'MNL', name: null }} deals={[BKK]} />);
        expect(screen.getByRole('heading', { name: 'Flight deals from MNL' })).toBeInTheDocument();
    });

    it("shows each deal as a card: its price, the site, the route, the flight's day, airline and length", () => {
        renderWithIntl(<FlightDealsView origin={MANILA} deals={[BKK, OSA]} />);
        const [bangkok] = dealCards();
        const card = within(bangkok);
        expect(card.getByText('$80 / traveler')).toBeInTheDocument();
        expect(card.getByText('Aviasales')).toBeInTheDocument();
        expect(bangkok).toHaveTextContent('Manila (MNL) → Bangkok (BKK)');
        expect(card.getByText('Thu, Dec 31 · Cebu Pacific · 3h 35m')).toBeInTheDocument();
        expect(card.getByText('Sponsored')).toBeInTheDocument();
        expect(photo(bangkok)).toContain('/images/destinations/bangkok.jpg');
    });

    it("opens each deal's partner page in a new tab, marked sponsored, from the card's button", () => {
        renderWithIntl(<FlightDealsView origin={MANILA} deals={[BKK, OSA]} />);
        const links = screen.getAllByRole('link', { name: /^Open Aviasales/ });
        expect(links).toHaveLength(2);
        const [bangkok] = links;
        expect(within(bangkok).getByText('(opens in a new tab)')).toBeInTheDocument();
        expect(bangkok).toHaveAttribute('href', 'https://tpo.li/bkk929');
        expect(bangkok).toHaveAttribute('target', '_blank');
        expect(bangkok).toHaveAttribute('rel', 'sponsored noopener');
        expect(dealCards()[0]).toContainElement(bangkok);
    });

    it('shows a placeholder for a city with no photo, and names the city by its code when the feed gave no name', () => {
        const away: FlightDeal = { ...BKK, destination: { iata: 'XQZ', name: 'XQZ' } };
        renderWithIntl(<FlightDealsView origin={{ iata: 'MNL', name: null }} deals={[away]} />);
        const [card] = dealCards();
        expect(card).toHaveTextContent('MNL → XQZ');
        expect(photo(card)).toBeNull();
    });

    it('says once that the prices are indicative, and that partner links are sponsored', () => {
        renderWithIntl(<FlightDealsView origin={MANILA} deals={[BKK, OSA]} />);
        expect(screen.getAllByText(/^Indicative price from searches/)).toHaveLength(1);
        expect(screen.getAllByText(/^Prices and links from our partners are sponsored/)).toHaveLength(1);
    });

    it('leaves out a deal whose link is not https', () => {
        renderWithIntl(<FlightDealsView origin={MANILA} deals={[{ ...BKK, url: 'javascript:alert(1)' }, OSA]} />);
        expect(screen.getAllByRole('link').map(a => a.getAttribute('href'))).toEqual(['https://tpo.li/osa56']);
    });
});

describe('LandingFlightDeals', () => {
    it("asks for deals in the visitor's currency and language, from where their last flight search left", async () => {
        flightsFrom('CEB');
        useSearchStore.setState({ userCurrency: 'PHP' });
        get.mockResolvedValue(ANSWER);
        renderWithIntl(<LandingFlightDeals />);
        expect(await screen.findByRole('heading', { name: 'Flight deals from Manila' })).toBeInTheDocument();
        expect(asked()).toEqual({
            path: '/recommendations/flight-deals',
            query: { currency: 'PHP', locale: 'en', origin: 'CEB' },
        });
    });

    it("lets api-v2 pick the city by the visitor's country when they have not searched a flight", async () => {
        get.mockResolvedValue(ANSWER);
        renderWithIntl(<LandingFlightDeals />);
        await screen.findByRole('heading', { name: 'Flight deals from Manila' });
        expect(asked().query).toEqual({ currency: 'USD', locale: 'en' });
    });

    it('shows nothing when api-v2 fails or answers in another shape', async () => {
        for (const answer of [() => Promise.reject(new Error('down')), () => Promise.resolve({ error: 'Not Found' })]) {
            get.mockReset().mockImplementation(answer);
            const { container, unmount } = renderWithIntl(<LandingFlightDeals />);
            await waitFor(() => expect(get).toHaveBeenCalled());
            expect(container).toBeEmptyDOMElement();
            unmount();
        }
    });
});
