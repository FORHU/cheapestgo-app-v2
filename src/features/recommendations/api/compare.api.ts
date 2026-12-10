import { http } from '@/shared/lib/http';
import type { RecommendationsRequest, RecommendedPick } from './recommendations.api';

/**
 * POST /api/v2/recommendations/compare — the price comparison on the hotel and flight search
 * pages. These types mirror api-v2 `src/lib/recommendations/types.ts` (CompareRequest,
 * CompareResponse); keep the two in step.
 * Spec: docs/superpowers/specs/2026-12-10-price-comparison-design.md.
 */

export type CompareRequest = Omit<RecommendationsRequest, 'surface' | 'want' | 'limit'> & {
    surface: 'hotel_search' | 'flight_search';
};

/** The figure an offer was ranked on: one night's stay, or one traveller's fare. */
export interface RankPrice {
    amount: number;
    currency: string;
    per: 'night' | 'traveller';
}

export type ComparedOffer = RecommendedPick & { rankPrice: RankPrice };

export interface CompareResponse {
    requestId: string;
    kind: 'hotel' | 'flight';
    /** Priced, cheapest first: our cheapest offer, and each partner fare (every Aviasales fare for the date). */
    offers: ComparedOffer[];
    /** Partners with no price, one per brand, in api-v2's brand order. */
    compare: RecommendedPick[];
}

export function fetchComparison(body: CompareRequest): Promise<CompareResponse> {
    return http.post<CompareResponse>('/recommendations/compare', body);
}
