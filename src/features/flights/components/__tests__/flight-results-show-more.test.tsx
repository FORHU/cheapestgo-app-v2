import React from 'react';
import { screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { renderWithIntl, withIntl } from '@/shared/testing/renderWithIntl';
import type { FlightOffer } from '@/shared/types';
import { ROUND_TRIP } from './fixtures';

/**
 * The flight offers show ten at a time: "Show More" adds the next ten, and the list ends, so what
 * is under it (the "Recommended Referrals") can be reached. It used to load fifteen more each time
 * the bottom came into view, which meant the bottom never came.
 */

vi.mock('@/i18n/navigation', () => ({ useRouter: () => ({ push: vi.fn() }), Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a> }));
vi.mock('@/shared/auth/store', () => ({ useAuthStore: () => ({ user: null }) }));
vi.mock('@/shared/lib/http', () => ({ http: { get: vi.fn(async () => ({})), post: vi.fn(), delete: vi.fn() } }));
vi.mock('@/shared/stores/search.store', () => ({ useUserCurrency: () => 'USD' }));

import { FlightResults } from '../flight-results';

const offers = (n: number, tag = 'off'): FlightOffer[] =>
    Array.from({ length: n }, (_, i) => ({ ...ROUND_TRIP, offerId: `${tag}_${i}`, physicalFlightId: `${tag}_${i}` }));

const cards = () => screen.queryAllByRole('article');

describe('the flight offers\' "Show More"', () => {
    it('shows ten, then ten more a click, until every offer is in', () => {
        renderWithIntl(<FlightResults offers={offers(25)} loading={false} />);
        expect(cards()).toHaveLength(10);

        fireEvent.click(screen.getByRole('button', { name: 'Show More (15 remaining)' }));
        expect(cards()).toHaveLength(20);

        fireEvent.click(screen.getByRole('button', { name: 'Show More (5 remaining)' }));
        expect(cards()).toHaveLength(25);
        expect(screen.queryByRole('button', { name: /Show More/ })).not.toBeInTheDocument();
        expect(screen.getByText('All 25 flights shown')).toBeInTheDocument();
    });

    it('has no button for ten or fewer', () => {
        renderWithIntl(<FlightResults offers={offers(10)} loading={false} />);
        expect(cards()).toHaveLength(10);
        expect(screen.queryByRole('button', { name: /Show More/ })).not.toBeInTheDocument();
    });

    it('takes focus to the first card it added', async () => {
        renderWithIntl(<FlightResults offers={offers(25)} loading={false} />);
        fireEvent.click(screen.getByRole('button', { name: /Show More/ }));
        await waitFor(() => expect(document.activeElement).toBe(cards()[10]));
    });

    it('starts again at ten for a new list (a new search, sort or filter)', () => {
        const list = offers(25);
        const { rerender } = renderWithIntl(<FlightResults offers={list} loading={false} />);
        fireEvent.click(screen.getByRole('button', { name: /Show More/ }));
        expect(cards()).toHaveLength(20);

        // The same list drawn again (the page re-rendering for something else) keeps its twenty.
        rerender(withIntl(<FlightResults offers={list} loading={false} />));
        expect(cards()).toHaveLength(20);

        rerender(withIntl(<FlightResults offers={offers(30, 'sorted')} loading={false} />));
        expect(cards()).toHaveLength(10);
        expect(screen.getByRole('button', { name: 'Show More (20 remaining)' })).toBeInTheDocument();
    });
});
