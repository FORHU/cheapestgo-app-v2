import React from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, it, expect, vi, beforeEach } from 'vitest';

const post = vi.hoisted(() => vi.fn());
vi.mock('@/shared/lib/http', () => ({ http: { post } }));

import { useRecommendations } from '../hooks/useRecommendations';
import type { RecommendationsRequest } from '../api/recommendations.api';
import { REQUEST, partnerPick } from './fixtures';

/** One client per render: a wrapper that built its own would lose the cache on every re-render. */
function renderRecs(request: RecommendationsRequest | null) {
    const client = new QueryClient();
    return renderHook(() => useRecommendations(request), {
        wrapper: ({ children }: { children: React.ReactNode }) => (
            <QueryClientProvider client={client}>{children}</QueryClientProvider>
        ),
    });
}

beforeEach(() => { post.mockReset(); });

describe('useRecommendations', () => {
    it('returns the picks the API answers with', async () => {
        post.mockResolvedValue({ requestId: 'r1', picks: [partnerPick()] });
        const { result } = renderRecs(REQUEST);
        await waitFor(() => expect(result.current).toHaveLength(1));
        expect(post).toHaveBeenCalledWith('/recommendations', REQUEST);
    });

    it('asks nothing while the page has no request', () => {
        const { result } = renderRecs(null);
        expect(result.current).toEqual([]);
        expect(post).not.toHaveBeenCalled();
    });

    it('shows nothing when the recommender is off', async () => {
        post.mockResolvedValue({ requestId: 'r2', picks: [] });
        const { result } = renderRecs(REQUEST);
        await waitFor(() => expect(post).toHaveBeenCalledTimes(1));
        expect(result.current).toEqual([]);
    });

    it('shows nothing when the answer has no list of picks, such as a proxy error page', async () => {
        post.mockResolvedValue({ requestId: 'r3', picks: 'Bad gateway' });
        const { result } = renderRecs(REQUEST);
        await waitFor(() => expect(post).toHaveBeenCalledTimes(1));
        // Let the answer land and the hook render with it, rather than checking the empty start.
        await act(async () => { await post.mock.results[0].value; });
        expect(result.current).toEqual([]);
    });

    it('shows nothing when the API fails', async () => {
        post.mockRejectedValue(Object.assign(new Error('Too many requests'), { status: 429 }));
        const { result } = renderRecs(REQUEST);
        await waitFor(() => expect(post).toHaveBeenCalledTimes(1));
        expect(result.current).toEqual([]);
    });
});
