import { describe, it, expect } from 'vitest';
import en from '../en.json';
import ko from '../ko.json';
import ja from '../ja.json';
import zh from '../zh.json';

/**
 * The "Recommended Referrals" section and the "Taking you to Aviasales" page, in every language the
 * storefront serves. A missing key falls back to English mid-page; a translation that drops
 * `{partner}` names no one, on the one screen whose job is to say whose site the booking is on.
 * Wording that has not been checked by a speaker is listed in NEEDS_NATIVE_REVIEW.md.
 */

type Messages = Record<string, unknown>;
const LANGS: Array<[string, Messages]> = [['en', en], ['ko', ko], ['ja', ja], ['zh', zh]];

const read = (messages: Messages, path: string): unknown =>
    path.split('.').reduce<unknown>(
        (node, key) => (node && typeof node === 'object' ? (node as Record<string, unknown>)[key] : undefined),
        messages,
    );

/** Every key the section, the card's referral parts and the redirect page ask for. */
const USED: Record<string, string[]> = {
    'flights.referrals.title': [],
    'flights.referrals.disclaimer': ['partner'],
    'flights.referrals.bookOn': ['partner'],
    'flights.referrals.recentlyFound': [],
    'flights.referrals.opensNewTab': [],
    'flights.referrals.loading': [],
    'flights.referrals.redirect.title': ['partner'],
    'flights.referrals.redirect.body': ['partner'],
    'flights.referrals.redirect.continue': ['partner'],
    'flights.referrals.redirect.invalid': [],
    'flights.referrals.redirect.home': [],
    // "Show More" under the flight offers and under this section.
    'flights.results.showMore': ['count'],
};

const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort();

describe.each(LANGS)('the referral strings in %s', (_, messages) => {
    it.each(Object.entries(USED))('has %s, with its placeholders', (key, wanted) => {
        const text = read(messages, key);
        expect(typeof text, key).toBe('string');
        expect((text as string).trim(), key).not.toBe('');
        expect(placeholders(text as string), key).toEqual([...wanted].sort());
    });
});

describe('the referral strings', () => {
    it('are the ones the brief names, in English and Korean', () => {
        expect(read(en, 'flights.referrals.title')).toBe('Recommended Referrals');
        expect(read(ko, 'flights.referrals.title')).toBe('추천 제휴 항공권');
        expect(read(en, 'flights.referrals.disclaimer')).toBe(
            'These deals are booked on {partner}. Prices may change and are confirmed on the partner\'s site.',
        );
    });

    it('leave nothing of the removed price comparison behind', () => {
        for (const [lang, messages] of LANGS) expect(read(messages, 'recommendations'), lang).toBeUndefined();
    });
});
