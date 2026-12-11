'use client';

import React from 'react';
import type { CompareRequest } from '../api/compare.api';
import { usePriceComparison } from '../hooks/usePriceComparison';
import { PriceComparison } from './price-comparison';
import type { PickActions } from './partner-actions';

/**
 * What a search page renders: its comparison request in, the section out. Pages build the request
 * with `lib/build-request.ts` and pass `null` until their own results are in.
 */
export function TripPriceComparison({ request, ...rest }: PickActions & {
    request: CompareRequest | null;
    className?: string;
}) {
    const { offers, compare } = usePriceComparison(request);
    return <PriceComparison offers={offers} compare={compare} trip={request?.trip} {...rest} />;
}
