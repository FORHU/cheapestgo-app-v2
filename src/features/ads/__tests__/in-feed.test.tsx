import React from 'react';
import { screen } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderWithIntl } from '@/shared/testing/renderWithIntl';
import type { FlightOffer } from '@/shared/types';
import type { HotelResult } from '@/features/hotels/components/hotel-card';

// The lists are what is under test: their cards and the banner stand in as markers.
vi.mock('@/features/flights/components/flight-card', () => ({
    FlightCard: ({ offer }: { offer: FlightOffer }) => <div data-testid="item">{offer.offerId}</div>,
}));
vi.mock('@/features/hotels/components/hotel-card', () => ({
    HotelCard: ({ hotel }: { hotel: HotelResult }) => <div data-testid="item">{hotel.id}</div>,
    HotelCardSkeleton: () => null,
}));
vi.mock('@/features/hotels/components/hotel-filters', () => ({ HotelFilters: () => null }));
vi.mock('@/features/ads/components/ad-banner', () => ({
    AdBanner: ({ slot, position }: { slot: string; position?: number }) =>
        <div data-testid="item">{`ad:${slot}:${position}`}</div>,
}));

import { FlightResults } from '@/features/flights/components/flight-results';
import { HotelResults } from '@/features/hotels/components/hotel-results';

const offers = (n: number) => Array.from({ length: n }, (_, i) => ({ offerId: `f${i + 1}` }) as FlightOffer);
const hotels = (n: number): HotelResult[] =>
    Array.from({ length: n }, (_, i) => ({ id: `h${i + 1}`, name: `Hotel ${i + 1}`, price: 100, currency: 'USD' }));
const order = () => screen.getAllByTestId('item').map(el => el.textContent);

beforeEach(() => {
    vi.stubGlobal('IntersectionObserver', class {
        observe() {}
        unobserve() {}
        disconnect() {}
    });
});

describe('the flight results, on the search page', () => {
    it('take a sponsored banner after every 5th flight, never after the last', () => {
        renderWithIntl(<FlightResults offers={offers(12)} loading={false} inFeedAds />);
        expect(order()).toEqual([
            'f1', 'f2', 'f3', 'f4', 'f5', 'ad:flight_results_infeed:1',
            'f6', 'f7', 'f8', 'f9', 'f10', 'ad:flight_results_infeed:2',
            'f11', 'f12',
        ]);
    });

    it('take none after a 5th flight that is the last shown', () => {
        renderWithIntl(<FlightResults offers={offers(10)} loading={false} inFeedAds />);
        expect(order().filter(t => t?.startsWith('ad:'))).toEqual(['ad:flight_results_infeed:1']);
    });

    it('take none where the page has not asked for them', () => {
        renderWithIntl(<FlightResults offers={offers(12)} loading={false} />);
        expect(order().some(t => t?.startsWith('ad:'))).toBe(false);
    });
});

describe('the hotel list, on the search page', () => {
    const list = (n: number, inFeedAds: boolean) => (
        <HotelResults
            hotels={hotels(n)} loading={false} error={null} destination="Seoul" searchQs=""
            onFiltersChange={() => {}} inFeedAds={inFeedAds}
        />
    );

    it('takes a sponsored banner after every 5th hotel, never after the last: three on a first page of 20', () => {
        renderWithIntl(list(20, true));
        const ads = order().flatMap((t, i) => (t?.startsWith('ad:') ? [[t, order()[i - 1]]] : []));
        expect(ads).toEqual([
            ['ad:hotel_results_infeed:1', 'h5'],
            ['ad:hotel_results_infeed:2', 'h10'],
            ['ad:hotel_results_infeed:3', 'h15'],
        ]);
    });

    it('takes none where the page has not asked for them: the destination pages', () => {
        renderWithIntl(list(12, false));
        expect(order().some(t => t?.startsWith('ad:'))).toBe(false);
    });
});
