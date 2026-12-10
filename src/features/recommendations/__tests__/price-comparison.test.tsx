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
const onFlightPick = vi.fn();
/** The ranked rows: list items of the ordered list, not of the links row. */
const rows = () => screen.getAllByRole('listitem').filter(li => li.closest('ol') !== null);

beforeEach(() => { post.mockReset(); onFlightPick.mockReset(); });

describe('PriceComparison', () => {
    it('renders nothing when only our own offer is there: the page already lists it', () => {
        const { container } = renderWithIntl(<PriceComparison offers={[ownFlight]} compare={[]} onFlightPick={onFlightPick} />);
        expect(container).toBeEmptyDOMElement();
    });

    it('lists the offers in the order ranked, and marks the first the cheapest', () => {
        renderWithIntl(<PriceComparison offers={[ownFlight, aviasales]} compare={[]} onFlightPick={onFlightPick} />);
        expect(screen.getByRole('heading', { name: 'Compare prices' })).toBeInTheDocument();
        const [first, second] = rows();
        expect(within(first).getByText('CheapestGo')).toBeInTheDocument();
        expect(within(first).getByText('Cheapest')).toBeInTheDocument();
        expect(within(second).getByText('Aviasales')).toBeInTheDocument();
        expect(within(second).queryByText('Cheapest')).not.toBeInTheDocument();
    });

    it("shows our fare per traveller with the party's total, and selects it through the page", () => {
        renderWithIntl(<PriceComparison offers={[ownFlight, aviasales]} compare={[]} onFlightPick={onFlightPick} />);
        const [ours] = rows();
        expect(within(ours).getByText('$95 per traveller')).toBeInTheDocument();
        expect(within(ours).getByText('$190 total')).toBeInTheDocument();
        fireEvent.click(within(ours).getByRole('button', { name: 'Select flight' }));
        expect(onFlightPick).toHaveBeenCalledWith('o11');
    });

    it("shows a partner's indicative fare, and links out as sponsored in a new tab", () => {
        renderWithIntl(<PriceComparison offers={[ownFlight, aviasales]} compare={[]} onFlightPick={onFlightPick} />);
        const [, theirs] = rows();
        expect(within(theirs).getByText('from $182 per traveller')).toBeInTheDocument();
        // the note that it is indicative, once under the list rather than on each fare
        expect(within(theirs).queryByText(/Indicative price/)).not.toBeInTheDocument();
        expect(screen.getAllByText(/Indicative price/)).toHaveLength(1);
        expect(within(theirs).getByText('Sponsored')).toBeInTheDocument();
        const link = within(theirs).getByRole('link', { name: /Open Aviasales/ });
        expect(link).toHaveAttribute('href', AVIASALES_URL);
        expect(link).toHaveAttribute('target', '_blank');
        expect(link).toHaveAttribute('rel', 'sponsored noopener');
    });

    it("shows each fare's departure time, stops and length", () => {
        const theirs: ComparedOffer = { ...aviasales, flight: { departAt: '2027-01-10T00:35:00+08:00', stops: 0, durationMinutes: 255 } };
        const ours: ComparedOffer = { ...ownFlight, flight: { departAt: '2027-01-10T09:00', stops: 1, durationMinutes: 45 } };
        renderWithIntl(<PriceComparison offers={[ours, theirs]} compare={[]} onFlightPick={onFlightPick} />);
        const [first, second] = rows();
        // the airport's local time as given, never moved to the browser's zone
        expect(within(first).getByText('09:00 · 1 stop · 45m')).toBeInTheDocument();
        expect(within(second).getByText('00:35 · Nonstop · 4h 15m')).toBeInTheDocument();
    });

    it('leaves out a length the source did not give', () => {
        const theirs: ComparedOffer = { ...aviasales, flight: { departAt: '2027-01-10T23:35:00+08:00', stops: 2, durationMinutes: null } };
        renderWithIntl(<PriceComparison offers={[theirs]} compare={[]} />);
        expect(screen.getByText('23:35 · 2 stops')).toBeInTheDocument();
    });

    it('lists several fares from one partner, each a row of its own', () => {
        const later: ComparedOffer = {
            ...aviasales, title: '7C2302 MNL → SEL', target: { type: 'external', url: `${AVIASALES_URL}-7C` },
            rankPrice: { amount: 214, currency: 'USD', per: 'traveller' },
        };
        renderWithIntl(<PriceComparison offers={[ownFlight, aviasales, later]} compare={[]} onFlightPick={onFlightPick} />);
        const [, second, third] = rows();
        expect(rows()).toHaveLength(3);
        expect(within(second).getByText('5J MNL → SEL')).toBeInTheDocument();
        expect(within(third).getByText('7C2302 MNL → SEL')).toBeInTheDocument();
        expect(within(third).getByRole('link', { name: /Open Aviasales/ })).toHaveAttribute('href', `${AVIASALES_URL}-7C`);
    });

    describe('with more than five rows', () => {
        // Ten Aviasales flights from $60 to $105, and our fare at $95 ranked eighth
        const fares: ComparedOffer[] = Array.from({ length: 10 }, (_, i) => ({
            ...aviasales,
            title: `5J${500 + i} MNL → SEL`,
            target: { type: 'external', url: `${AVIASALES_URL}-${i}` },
            rankPrice: { amount: 60 + i * 5, currency: 'USD', per: 'traveller' },
        }));
        const ranked = [...fares.slice(0, 7), ownFlight, ...fares.slice(7)];
        const titles = () => rows().map(li => within(li).queryByText(/MNL → SEL$/)?.textContent ?? 'ours');

        it('shows the five cheapest and our own fare, the rest behind "Show all"', () => {
            renderWithIntl(<PriceComparison offers={ranked} compare={[]} onFlightPick={onFlightPick} />);
            expect(titles()).toEqual(['5J500 MNL → SEL', '5J501 MNL → SEL', '5J502 MNL → SEL', '5J503 MNL → SEL', '5J504 MNL → SEL', 'Cebu Pacific MNL → SEL']);
            const toggle = screen.getByRole('button', { name: 'Show all 11 prices' });
            expect(toggle).toHaveAttribute('aria-expanded', 'false');

            fireEvent.click(toggle);
            expect(rows()).toHaveLength(11);
            expect(screen.getByRole('button', { name: 'Show fewer' })).toHaveAttribute('aria-expanded', 'true');

            fireEvent.click(screen.getByRole('button', { name: 'Show fewer' }));
            expect(rows()).toHaveLength(6);
        });

        it('keeps the Cheapest badge on the first row only', () => {
            renderWithIntl(<PriceComparison offers={ranked} compare={[]} onFlightPick={onFlightPick} />);
            expect(screen.getAllByText('Cheapest')).toHaveLength(1);
            expect(within(rows()[0]).getByText('Cheapest')).toBeInTheDocument();
        });
    });

    it('needs no "Show all" with five rows or fewer', () => {
        renderWithIntl(<PriceComparison offers={[ownFlight, aviasales]} compare={[]} onFlightPick={onFlightPick} />);
        expect(screen.queryByRole('button', { name: /Show all/ })).not.toBeInTheDocument();
    });

    it('gives a single priced row no Cheapest badge', () => {
        renderWithIntl(<PriceComparison offers={[ownHotel]} compare={[traveloka]} hotelHref={id => `/property/${id}`} />);
        expect(screen.queryByText('Cheapest')).not.toBeInTheDocument();
        expect(screen.getByText('$60 / night')).toBeInTheDocument();
        expect(screen.getByRole('link', { name: 'View stay' })).toHaveAttribute('href', '/property/h-cheap');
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
    it("shows the API's comparison for the page's request", async () => {
        post.mockResolvedValue({ requestId: 'r', kind: 'flight', offers: [ownFlight, aviasales], compare: [traveloka] });
        const request: CompareRequest = {
            surface: 'flight_search', trip: { destination: { city: 'Seoul' }, adults: 2, currency: 'USD', locale: 'en' },
        };
        renderWithIntl(<TripPriceComparison request={request} onFlightPick={onFlightPick} />);
        await waitFor(() => expect(screen.getByRole('heading', { name: 'Compare prices' })).toBeInTheDocument());
        expect(post).toHaveBeenCalledWith('/recommendations/compare', request);
    });
});
