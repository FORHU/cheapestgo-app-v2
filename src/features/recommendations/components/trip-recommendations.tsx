'use client';

import React from 'react';
import type { RecommendationsRequest } from '../api/recommendations.api';
import { useRecommendations } from '../hooks/useRecommendations';
import { RecommendationsStrip } from './recommendations-strip';
import type { PickActions } from './recommendation-card';

/**
 * What a page renders: its request in, the strip out. Pages build the request with
 * `lib/build-request.ts` and pass `null` until their own results are in.
 */
export function TripRecommendations({ request, ...rest }: PickActions & {
    request: RecommendationsRequest | null;
    className?: string;
}) {
    const picks = useRecommendations(request);
    return <RecommendationsStrip picks={picks} {...rest} />;
}
