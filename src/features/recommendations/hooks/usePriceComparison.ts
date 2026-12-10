'use client';

import { useQuery } from '@tanstack/react-query';
import { fetchComparison, type ComparedOffer, type CompareRequest } from '../api/compare.api';
import type { RecommendedPick } from '../api/recommendations.api';

/** Aviasales' fares are a day or two old already; asking again within ten minutes adds nothing. */
const STALE_MS = 10 * 60 * 1000;

export interface PriceComparisonData {
    offers: ComparedOffer[];
    compare: RecommendedPick[];
}

const EMPTY: PriceComparisonData = { offers: [], compare: [] };

/**
 * The price comparison for a search page's request: empty until it arrives, and for good if
 * nothing is configured or the call fails. It is an extra beside the page's own results, so
 * nothing here shows an error or retries. `null` asks nothing; pages pass it until their own
 * results are in. Keyed on the body, so two renders that build an equal body share one call.
 * An answer without the two lists (an older API, a proxy's error page) reads as empty: the
 * section must never take the search page down with it.
 */
export function usePriceComparison(request: CompareRequest | null): PriceComparisonData {
    const { data } = useQuery({
        queryKey: ['price-comparison', request],
        queryFn: () => fetchComparison(request as CompareRequest),
        enabled: request !== null,
        staleTime: STALE_MS,
        retry: false,
    });
    if (!data) return EMPTY;
    return {
        offers: Array.isArray(data.offers) ? data.offers : [],
        compare: Array.isArray(data.compare) ? data.compare : [],
    };
}
