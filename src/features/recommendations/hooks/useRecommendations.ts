'use client';

import { useQuery } from '@tanstack/react-query';
import { fetchRecommendations, type RecommendationsRequest, type RecommendedPick } from '../api/recommendations.api';

/** Aviasales' fares are a day or two old already; asking again within ten minutes adds nothing. */
const STALE_MS = 10 * 60 * 1000;

/**
 * The strip's picks for a page's request: an empty list until they arrive, and for good if
 * nothing is configured or the call fails. The picks are an extra beside the page's own results,
 * so nothing here shows an error or retries; a 429 from the endpoint's rate limit stays quiet.
 * `null` asks nothing; pages pass it until their own results are in. An answer without a list of
 * picks (an older API, a proxy's error page) reads as empty: the strip must never take the page
 * down with it.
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
    const picks = data?.picks;
    return Array.isArray(picks) ? picks : [];
}
