import { describe, it, expect } from 'vitest';

import { migrateSearchState, SEARCH_STORE_VERSION } from '../search.store';

/**
 * `userCurrency` is persisted, which is what makes a bad value outlive the build that made it.
 *
 * On 2026-12-04 dev shipped a bundle with an empty default currency, and every browser that
 * loaded it wrote `''` to localStorage. Correcting the build does not help those browsers:
 * `partialize` merges the stored value back over the default on every load. This is the only
 * thing that reaches them.
 */
describe('migrateSearchState', () => {
    it('replaces a stored currency nothing can render', () => {
        const out = migrateSearchState({ userCurrency: '', userCountry: '' }, 1);
        expect(out.userCurrency).toBe('USD');
        expect(out.userCountry).toBe('US');
    });

    it('keeps a currency the visitor chose', () => {
        const out = migrateSearchState({ userCurrency: 'KRW', userCountry: 'KR' }, 1);
        expect(out.userCurrency).toBe('KRW');
        expect(out.userCountry).toBe('KR');
    });

    it('leaves the rest of the stored state alone', () => {
        const recentSearches = [{ title: 'Seoul' }];
        const out = migrateSearchState({ userCurrency: '', recentSearches }, 1);
        expect(out.recentSearches).toBe(recentSearches);
    });

    /** The original v1 hop: KRW/KR was hardcoded and wrong for CheapestGo. */
    it('still resets both fields coming from version 0', () => {
        const out = migrateSearchState({ userCurrency: 'KRW', userCountry: 'KR' }, 0);
        expect(out.userCurrency).toBe('USD');
        expect(out.userCountry).toBe('US');
    });

    it('survives nothing at all being stored', () => {
        expect(migrateSearchState(undefined, 0).userCurrency).toBe('USD');
        expect(migrateSearchState(null, 1).userCountry).toBe('US');
    });

    /**
     * The repair only runs when the stored version differs from this one, so the bump is as
     * much a part of the fix as the repair is. If this drops back to 1, every browser holding
     * the empty string keeps it.
     */
    it('is past the version that shipped the empty currency', () => {
        expect(SEARCH_STORE_VERSION).toBeGreaterThan(1);
    });
});
