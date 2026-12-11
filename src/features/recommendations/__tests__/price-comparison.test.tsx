import React from 'react';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderWithIntl } from '@/shared/testing/renderWithIntl';

vi.mock('@/i18n/navigation', () => ({
    Link: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
        <a href={href} {...rest}>{children}</a>
    ),
}));
vi.mock('@/shared/components/BrandProvider', () => ({ useBrandName: () => 'CheapestGo' }));
const post = vi.hoisted(() => vi.fn());
vi.mock('@/shared/lib/http', () => ({ http: { post } }));

import { PriceComparison } from '../components/price-comparison';
import { TripPriceComparison } from '../components/trip-price-comparison';
import type { ComparedOffer, CompareRequest } from '../api/compare.api';
import { DEAL_URL, ownFlightPick, ownHotelPick, partnerPick } from './fixtures';

const AVIASALES_URL = 'https://tp.media/r?u=https%3A%2F%2Fwww.aviasales.com%2Fsearch%2FMNL1001SEL17011';
const TRAVELOKA_URL = 'https://prf.hn/click/camref:1100lTest/pubref:grok_flight_search/destination:https%3A%2F%2Fwww.traveloka.com%2Fen-id%2Fflight';

const aviasales: ComparedOffer = {
    ...partnerPick({
        kind: 'flight', title: '5J MNL → SEL', brand: 'Aviasales',
        price: { amount: 182, currency: 'USD', basis: 'from' }, target: { type: 'external', url: AVIASALES_URL },
    }),
    rankPrice: { amount: 182, currency: 'USD', per: 'traveller' },
};
// ownFlightPick is $190 for the party; for two travellers that is $95 each
const ownFlight: ComparedOffer = { ...ownFlightPick, rankPrice: { amount: 95, currency: 'USD', per: 'traveller' } };
const ownHotel: ComparedOffer = { ...ownHotelPick, rankPrice: { amount: 60, currency: 'USD', per: 'night' } };
const traveloka = partnerPick({
    kind: 'flight', title: 'Traveloka', brand: 'Traveloka', target: { type: 'external', url: TRAVELOKA_URL },
});
const TRIP: CompareRequest['trip'] = {
    origin: { city: 'Manila', iata: 'MNL' }, destination: { city: 'Seoul', iata: 'ICN' },
    adults: 2, currency: 'USD', locale: 'en',
};
const HOTEL_TRIP: CompareRequest['trip'] = { destination: { city: 'Seoul' }, adults: 2, currency: 'USD', locale: 'en' };
const onFlightPick = vi.fn();

/** The cards, in the order shown: the items of the list the heading names, not of the links below. */
const cards = () => within(screen.getByRole('list', { name: 'Compare prices' })).getAllByRole('listitem');
/** The photo a card shows: decorative, so it has no name; null when the card shows its placeholder. */
const photo = (card: HTMLElement) => {
    const src = card.querySelector('img')?.getAttribute('src');
    return src ? decodeURIComponent(src) : null;
};

beforeEach(() => { post.mockReset(); onFlightPick.mockReset(); });

describe('PriceComparison', () => {
    it('renders nothing when only our own offer is there: the page already lists it', () => {
        const { container } = renderWithIntl(<PriceComparison offers={[ownFlight]} compare={[]} onFlightPick={onFlightPick} />);
        expect(container).toBeEmptyDOMElement();
    });

    it('says once, right under the heading, that partner fares are indicative', () => {
        renderWithIntl(<PriceComparison offers={[ownFlight, aviasales]} compare={[]} trip={TRIP} onFlightPick={onFlightPick} />);
        const heading = screen.getByRole('heading', { name: 'Compare prices' });
        const notes = screen.getAllByText(/Indicative price/);
        expect(notes).toHaveLength(1);
        expect(heading.compareDocumentPosition(notes[0]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        expect(notes[0].compareDocumentPosition(cards()[0]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    it('shows our own fare first, and marks the cheapest wherever it is', () => {
        const cheaper: ComparedOffer = { ...aviasales, rankPrice: { amount: 80, currency: 'USD', per: 'traveller' } };
        renderWithIntl(<PriceComparison offers={[cheaper, ownFlight]} compare={[]} trip={TRIP} onFlightPick={onFlightPick} />);
        const [first, second] = cards();
        expect(within(first).getByText('CheapestGo')).toBeInTheDocument();
        expect(within(first).queryByText('Cheapest')).not.toBeInTheDocument();
        expect(within(second).getByText('Aviasales')).toBeInTheDocument();
        expect(within(second).getByText('Cheapest')).toBeInTheDocument();
    });

    it("shows our fare per traveler with the party's total, unsponsored, and selects it through the page", () => {
        renderWithIntl(<PriceComparison offers={[ownFlight, aviasales]} compare={[]} trip={TRIP} onFlightPick={onFlightPick} />);
        const [ours] = cards();
        expect(within(ours).getByText('$95 / traveler')).toBeInTheDocument();
        expect(within(ours).getByText('$190 total')).toBeInTheDocument();
        expect(within(ours).getByText('Cheapest')).toBeInTheDocument();
        expect(within(ours).queryByText('Sponsored')).not.toBeInTheDocument();
        fireEvent.click(within(ours).getByRole('button', { name: 'Select flight' }));
        expect(onFlightPick).toHaveBeenCalledWith('o11');
    });

    it("shows a partner's fare, marked sponsored, with a button that opens it in a new tab", () => {
        renderWithIntl(<PriceComparison offers={[ownFlight, aviasales]} compare={[]} trip={TRIP} onFlightPick={onFlightPick} />);
        const [, theirs] = cards();
        expect(within(theirs).getByText('$182 / traveler')).toBeInTheDocument();
        expect(within(theirs).getByText('Sponsored')).toBeInTheDocument();
        const link = within(theirs).getByRole('link', { name: /^Open Aviasales/ });
        expect(within(link).getByText('(opens in a new tab)')).toBeInTheDocument();
        expect(link).toHaveAttribute('href', AVIASALES_URL);
        expect(link).toHaveAttribute('target', '_blank');
        expect(link).toHaveAttribute('rel', 'sponsored noopener');
    });

    it("names the route by the trip's cities and codes, and shows the destination's photo", () => {
        renderWithIntl(<PriceComparison offers={[ownFlight, aviasales]} compare={[]} trip={TRIP} onFlightPick={onFlightPick} />);
        for (const card of cards()) {
            expect(card).toHaveTextContent('Manila (MNL) → Seoul (ICN)');
            expect(photo(card)).toContain('/images/destinations/seoul.jpg');
        }
    });

    it('names a place by its code alone when the trip gives no city', () => {
        const trip = { ...TRIP, origin: { iata: 'MNL' } };
        renderWithIntl(<PriceComparison offers={[ownFlight, aviasales]} compare={[]} trip={trip} onFlightPick={onFlightPick} />);
        expect(cards()[0]).toHaveTextContent('MNL → Seoul (ICN)');
    });

    it("falls back to the fare's own title, and a placeholder photo, without the trip", () => {
        renderWithIntl(<PriceComparison offers={[ownFlight, aviasales]} compare={[]} onFlightPick={onFlightPick} />);
        const [, theirs] = cards();
        expect(within(theirs).getByText('5J MNL → SEL')).toBeInTheDocument();
        expect(photo(theirs)).toBeNull();
    });

    it("shows each fare's airline, departure time, stops and length", () => {
        const theirs: ComparedOffer = { ...aviasales, flight: { departAt: '2027-01-10T00:35:00+08:00', stops: 0, durationMinutes: 255 } };
        const ours: ComparedOffer = { ...ownFlight, flight: { departAt: '2027-01-10T09:00', stops: 1, durationMinutes: 45 } };
        renderWithIntl(<PriceComparison offers={[ours, theirs]} compare={[]} trip={TRIP} onFlightPick={onFlightPick} />);
        const [first, second] = cards();
        // the airport's local time as given, never moved to the browser's zone
        expect(within(first).getByText('Cebu Pacific · 09:00 · 1 stop · 45m')).toBeInTheDocument();
        expect(within(second).getByText('5J · 00:35 · Nonstop · 4h 15m')).toBeInTheDocument();
    });

    it('leaves out a length the source did not give', () => {
        const theirs: ComparedOffer = { ...aviasales, flight: { departAt: '2027-01-10T23:35:00+08:00', stops: 2, durationMinutes: null } };
        renderWithIntl(<PriceComparison offers={[theirs]} compare={[]} trip={TRIP} />);
        expect(screen.getByText('5J · 23:35 · 2 stops')).toBeInTheDocument();
    });

    it('shows several fares from one partner, each a card of its own', () => {
        const later: ComparedOffer = {
            ...aviasales, title: '7C2302 MNL → SEL', target: { type: 'external', url: `${AVIASALES_URL}-7C` },
            rankPrice: { amount: 214, currency: 'USD', per: 'traveller' },
        };
        renderWithIntl(<PriceComparison offers={[ownFlight, aviasales, later]} compare={[]} trip={TRIP} onFlightPick={onFlightPick} />);
        const [, second, third] = cards();
        expect(cards()).toHaveLength(3);
        expect(within(second).getByText('5J')).toBeInTheDocument();
        expect(within(third).getByText('7C2302')).toBeInTheDocument();
        expect(within(third).getByRole('link', { name: /Open Aviasales/ })).toHaveAttribute('href', `${AVIASALES_URL}-7C`);
    });

    /** Ten Aviasales flights from $60 to $105, and our fare at $95 ranked eighth. */
    const ELEVEN: ComparedOffer[] = (() => {
        const fares: ComparedOffer[] = Array.from({ length: 10 }, (_, i) => ({
            ...aviasales,
            title: `5J${500 + i} MNL → SEL`,
            target: { type: 'external', url: `${AVIASALES_URL}-${i}` },
            rankPrice: { amount: 60 + i * 5, currency: 'USD', per: 'traveller' },
        }));
        return [...fares.slice(0, 7), ownFlight, ...fares.slice(7)];
    })();

    it('shows our fare and the three cheapest partner fares, and the rest behind "Show more"', () => {
        renderWithIntl(<PriceComparison offers={ELEVEN} compare={[]} trip={TRIP} onFlightPick={onFlightPick} />);
        expect(cards()).toHaveLength(4);
        expect(within(cards()[0]).getByText('CheapestGo')).toBeInTheDocument();
        ['5J500', '5J501', '5J502'].forEach((flight, i) => {
            expect(within(cards()[i + 1]).getByText(flight)).toBeInTheDocument();
        });

        const more = screen.getByRole('button', { name: 'Show more' });
        expect(more).toHaveAttribute('aria-expanded', 'false');
        expect(more).toHaveAttribute('aria-controls', screen.getByRole('list', { name: 'Compare prices' }).id);
        fireEvent.click(more);
        expect(cards()).toHaveLength(11);
        expect(within(cards()[10]).getByText('5J509')).toBeInTheDocument();

        const less = screen.getByRole('button', { name: 'Show less' });
        expect(less).toHaveAttribute('aria-expanded', 'true');
        fireEvent.click(less);
        expect(cards()).toHaveLength(4);
    });

    it('gives one Cheapest badge, among the cards shown first', () => {
        renderWithIntl(<PriceComparison offers={ELEVEN} compare={[]} trip={TRIP} onFlightPick={onFlightPick} />);
        expect(within(cards()[1]).getByText('Cheapest')).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Show more' }));
        expect(screen.getAllByText('Cheapest')).toHaveLength(1);
    });

    it('has no "Show more" when every card already shows', () => {
        // four cards: ours and three fares
        const four = ELEVEN.filter(o => o.source === 'cheapestgo' || o.rankPrice.amount < 75);
        renderWithIntl(<PriceComparison offers={four} compare={[]} trip={TRIP} onFlightPick={onFlightPick} />);
        expect(cards()).toHaveLength(4);
        expect(screen.queryByRole('button', { name: /Show/ })).not.toBeInTheDocument();
    });

    it("flies the flight card's plane along a flight's route on hover, and draws no route for a stay", () => {
        // `.group` is what the hover is on, and `.route-flight` what flies (globals.css)
        const { unmount } = renderWithIntl(<PriceComparison offers={[ownFlight, aviasales]} compare={[]} trip={TRIP} onFlightPick={onFlightPick} />);
        for (const card of cards()) {
            expect(card).toHaveClass('group');
            expect(card.querySelector('.route-flight')).not.toBeNull();
        }
        unmount();
        renderWithIntl(<PriceComparison offers={[ownHotel]} compare={[traveloka]} trip={HOTEL_TRIP} hotelHref={id => `/property/${id}`} />);
        expect(cards()[0].querySelector('.route-flight')).toBeNull();
    });

    it('shows our cheapest stay by name, per night, with its page, and no Cheapest badge on its own', () => {
        renderWithIntl(<PriceComparison offers={[ownHotel]} compare={[traveloka]} trip={HOTEL_TRIP} hotelHref={id => `/property/${id}`} />);
        const [stay] = cards();
        expect(within(stay).getByText('Cheap Hotel')).toBeInTheDocument();
        expect(within(stay).getByText('$60 / night')).toBeInTheDocument();
        expect(within(stay).queryByText('Cheapest')).not.toBeInTheDocument();
        expect(within(stay).getByRole('link', { name: 'View stay' })).toHaveAttribute('href', '/property/h-cheap');
        expect(photo(stay)).toContain('/images/destinations/seoul.jpg');
    });

    it('offers partners without a price as links to check, with the disclosure', () => {
        renderWithIntl(<PriceComparison offers={[ownFlight]} compare={[traveloka]} onFlightPick={onFlightPick} />);
        expect(screen.getByText('Also check prices on')).toBeInTheDocument();
        const link = screen.getByRole('link', { name: /Check Traveloka/ });
        expect(link).toHaveAttribute('href', TRAVELOKA_URL);
        expect(link).toHaveAttribute('rel', 'sponsored noopener');
        expect(screen.getByText(/may earn a commission/i)).toBeInTheDocument();
    });

    it("shows a deal's title, terms and code", () => {
        const deal = partnerPick({
            kind: 'flight', title: 'Seoul fares, 10% off', brand: 'Traveloka', target: { type: 'external', url: DEAL_URL },
            deal: { endsOn: null, code: 'CG10', terms: 'New users only' },
        });
        renderWithIntl(<PriceComparison offers={[]} compare={[deal]} />);
        expect(screen.getByText('Seoul fares, 10% off')).toBeInTheDocument();
        expect(screen.getByText('New users only')).toBeInTheDocument();
        expect(screen.getByText('CG10')).toBeInTheDocument();
        expect(screen.getByRole('link', { name: /Open Traveloka/ })).toHaveAttribute('href', DEAL_URL);
    });

    it('drops what the page cannot act on, and renders nothing when none is left', () => {
        // no hotelHref, so our stay links nowhere; and a link that is not https is never rendered
        const insecure = partnerPick({
            kind: 'hotel', title: 'Booking.com', brand: 'Booking.com', target: { type: 'external', url: 'http://booking.example' },
        });
        const { container } = renderWithIntl(<PriceComparison offers={[ownHotel]} compare={[insecure]} />);
        expect(container).toBeEmptyDOMElement();
    });
});

describe('TripPriceComparison', () => {
    it("shows the API's comparison for the page's request, on the request's route", async () => {
        post.mockResolvedValue({ requestId: 'r', kind: 'flight', offers: [ownFlight, aviasales], compare: [traveloka] });
        const request: CompareRequest = { surface: 'flight_search', trip: TRIP };
        renderWithIntl(<TripPriceComparison request={request} onFlightPick={onFlightPick} />);
        await waitFor(() => expect(screen.getByRole('heading', { name: 'Compare prices' })).toBeInTheDocument());
        expect(post).toHaveBeenCalledWith('/recommendations/compare', request);
        expect(cards()[1]).toHaveTextContent('Manila (MNL) → Seoul (ICN)');
    });
});
