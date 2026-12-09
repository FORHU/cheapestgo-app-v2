'use client';

import { useQuery } from '@tanstack/react-query';
import { fetchRecommendations, type RecommendationsRequest, type RecommendedPick } from '../api/recommendations.api';

/** api-v2 caches a Grok answer for ten minutes; asking again sooner would get the same picks. */
const STALE_MS = 10 * 60 * 1000;

/**
 * Grokbot's picks for a page's request: an empty list until they arrive, and for good if the
 * recommender is off (`ranker: 'disabled'`) or the call fails. The picks are an extra beside
 * the page's own results, so nothing here shows an error or retries; a 429 from the
 * endpoint's rate limit stays quiet. `null` asks nothing; pages pass it until their own
 * results are in.
 *
 * Keyed on the request body itself, so two renders that build an equal body share one call.
 */
export function useRecommendations(request: RecommendationsRequest | null): RecommendedPick[] {
    const { data } = useQuery({
        queryKey: ['recommendations', request],
        queryFn: () => fetchRecommendations(request as RecommendationsRequest),
        enabled: request !== null,
        staleTime: STALE_MS,
        retry: false,
    });
    return data?.picks ?? [];
}
