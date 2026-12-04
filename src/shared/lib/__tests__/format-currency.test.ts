import { describe, it, expect } from 'vitest';

import { formatCurrency } from '../format';

/**
 * A currency code the page could not resolve must cost the page its symbol, not its results.
 *
 * On 2026-12-04 dev's search page rendered nothing but "Something went wrong". The deploy
 * workflow passes `NEXT_PUBLIC_DEFAULT_CURRENCY=${{ vars.NEXT_PUBLIC_DEFAULT_CURRENCY }}` as a
 * build arg, that variable was set on the `production` environment only, and an unset Actions
 * variable expands to the empty string rather than to nothing. So the bundle was built with
 * `""`, the store's `??` fallback kept it, and `Intl.NumberFormat` threw `RangeError: Invalid
 * currency code` inside a `useMemo` — during render, where React has nowhere to put it but the
 * error boundary.
 *
 * The store no longer produces an empty code. This is the second line of defence: the formatter
 * itself, which the search page calls per card, never throws.
 */
describe('formatCurrency', () => {
    it('formats a currency Intl knows', () => {
        expect(formatCurrency(1234.4, 'USD')).toBe('$1,234');
    });

    it('does not throw on the empty code that took the search page down', () => {
        expect(() => formatCurrency(1234, '')).not.toThrow();
        expect(formatCurrency(1234, '')).toBe('1,234');
    });

    it('falls back to the code itself when Intl rejects it', () => {
        expect(formatCurrency(1234, 'NOTACODE')).toBe('NOTACODE 1,234');
    });
});
