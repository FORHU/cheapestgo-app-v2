'use client';

import { useLocale } from 'next-intl';
import { convertForDisplay } from '@/shared/lib/currency';
import { useLiveRates } from '@/shared/lib/use-live-rates';
import { useUserCurrency } from '@/shared/stores/search.store';
import type { Lounge } from '../api/lounges.api';

/**
 * A lounge's price as our pages print it: in the currency the page prints once the rates are live,
 * LoungePair's until then, and in whole amounts.
 */
export function useLoungePrices() {
    const locale = useLocale();
    const userCurrency = useUserCurrency();
    // Its answer is not needed: asking has the prices drawn again when the rates land.
    useLiveRates();

    return {
        shown: (lounge: Lounge): { amount: number; currency: string } | null =>
            lounge.price && convertForDisplay(lounge.price.amount, lounge.price.currency, userCurrency),
        format: (amount: number, currency: string): string =>
            new Intl.NumberFormat(locale, {
                style: 'currency', currency, minimumFractionDigits: 0, maximumFractionDigits: 0,
            }).format(amount),
    };
}
