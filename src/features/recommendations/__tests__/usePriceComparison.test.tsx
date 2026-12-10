import React from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, it, expect, vi, beforeEach } from 'vitest';

const post = vi.hoisted(() => vi.fn());
vi.mock('@/shared/lib/http', () => ({ http: { post } }));

import { usePriceComparison } from '../hooks/usePriceComparison';
import type { ComparedOffer, CompareRequest } from '../api/compare.api';
import { partnerPick } from './fixtures';

const REQUEST: CompareRequest = {
    surface: 'flight_search',
    trip: {
        destination: { city: 'Seoul', iata: 'SEL' }, origin: { iata: 'MNL' },
        departDate: '2027-01-10', adults: 1, currency: 'USD', locale: 'en',
    },
};
const OFFER: ComparedOffer = {
    ...partnerPick({
        kind: 'flight', title: '5J MNL → SEL', brand: 'Aviasales', price: { amount: 182, currency: 'USD', basis: 'from' },
    }),
    rankPrice: { amount: 182, currency: 'USD', per: 'traveller' },
};

/** One client per render: a wrapper that built its own would lose the cache on every re-render. */
function renderComparison(request: CompareRequest | null) {
    const client = new QueryClient();
    return renderHook(() => usePriceComparison(request), {
        wrapper: ({ children }: { children: React.ReactNode }) => (
            <QueryClientProvider client={client}>{children}</QueryClientProvider>
        ),
    });
}

beforeEach(() => { post.mockReset(); });

describe('usePriceComparison', () => {
    it('returns the offers and links the API answers with', async () => {
        const link = partnerPick({ kind: 'flight', title: 'Traveloka', brand: 'Traveloka' });
        post.mockResolvedValue({ requestId: 'r1', kind: 'flight', offers: [OFFER], compare: [link] });
        const { result } = renderComparison(REQUEST);
        await waitFor(() => expect(result.current.offers).toHaveLength(1));
        expect(result.current.compare).toEqual([link]);
        expect(post).toHaveBeenCalledWith('/recommendations/compare', REQUEST);
    });

    it('asks nothing while the page has no request', () => {
        const { result } = renderComparison(null);
        expect(result.current).toEqual({ offers: [], compare: [] });
        expect(post).not.toHaveBeenCalled();
    });

    it('shows nothing when the answer is not a comparison, such as an older API answering for the strip', async () => {
        post.mockResolvedValue({ requestId: 'r1', ranker: 'grok', picks: [] });
        const { result } = renderComparison(REQUEST);
        await waitFor(() => expect(post).toHaveBeenCalledTimes(1));
        // Let the answer land and the hook render with it, rather than checking the empty start.
        await act(async () => { await post.mock.results[0].value; });
        expect(result.current).toEqual({ offers: [], compare: [] });
    });

    it('shows nothing when the API fails', async () => {
        post.mockRejectedValue(Object.assign(new Error('Too many requests'), { status: 429 }));
        const { result } = renderComparison(REQUEST);
        await waitFor(() => expect(post).toHaveBeenCalledTimes(1));
        expect(result.current).toEqual({ offers: [], compare: [] });
    });
});
