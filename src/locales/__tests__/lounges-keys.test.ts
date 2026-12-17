import { describe, it, expect } from 'vitest';
import { createTranslator } from 'next-intl';
import en from '../en.json';
import ko from '../ko.json';
import ja from '../ja.json';
import zh from '../zh.json';

/**
 * The "Airport lounges" section under the flight results, in every language the storefront
 * serves. A missing key falls back to English mid-page; a translation that drops `{partner}`
 * names no one, where the point is to say whose site the pass is bought on. Wording not yet
 * checked by a speaker is listed in NEEDS_NATIVE_REVIEW.md.
 */

type Messages = Record<string, unknown>;
const LANGS: Array<[string, Messages]> = [['en', en], ['ko', ko], ['ja', ja], ['zh', zh]];

const read = (messages: Messages, path: string): unknown =>
    path.split('.').reduce<unknown>(
        (node, key) => (node && typeof node === 'object' ? (node as Record<string, unknown>)[key] : undefined),
        messages,
    );

/** Every key the section asks for, with its placeholders. */
const USED: Record<string, string[]> = {
    'flights.lounges.title': [],
    'flights.lounges.disclaimer': ['partner'],
    'flights.lounges.flyingOut': ['airport'],
    'flights.lounges.flyingHome': ['airport'],
    'flights.lounges.fromPrice': ['price'],
    'flights.lounges.seeAll': ['code', 'count'],
};

const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort();

describe.each(LANGS)('the airport lounge strings in %s', (_locale, messages) => {
    it.each(Object.entries(USED))('has %s, with its placeholders', (key, wanted) => {
        const text = read(messages, key);
        expect(typeof text, key).toBe('string');
        expect((text as string).trim(), key).not.toBe('');
        expect(placeholders(text as string), key).toEqual([...wanted].sort());
    });
});

describe('the airport lounge strings in English', () => {
    it('read as the design has them', () => {
        const t = createTranslator({ locale: 'en', messages: en, namespace: 'flights.lounges' });
        expect(t('title')).toBe('Airport lounges');
        expect(t('disclaimer', { partner: 'LoungePair' })).toBe('Booked and paid on LoungePair. Prices are confirmed there.');
        expect(t('flyingOut', { airport: 'Manila (MNL)' })).toBe('Flying out of Manila (MNL)');
        expect(t('flyingHome', { airport: 'Seoul (ICN)' })).toBe('Flying home from Seoul (ICN)');
        expect(t('fromPrice', { price: '$39' })).toBe('from $39');
        expect(t('seeAll', { count: 5, code: 'MNL' })).toBe('See all 5 lounges at MNL');
    });
});
