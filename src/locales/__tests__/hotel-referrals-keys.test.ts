import { describe, it, expect } from 'vitest';
import { createTranslator } from 'next-intl';
import en from '../en.json';
import ko from '../ko.json';
import ja from '../ja.json';
import zh from '../zh.json';

/**
 * The Klook menu on the hotel map and the "Recommended Referrals" section under the hotel list, in
 * every language the storefront serves. A missing key falls back to English mid-page; a translation
 * that drops `{partner}` names no one, where the point is to say whose site the booking is on.
 * Wording not yet checked by a speaker is listed in NEEDS_NATIVE_REVIEW.md.
 */

type Messages = Record<string, unknown>;
const LANGS: Array<[string, Messages]> = [['en', en], ['ko', ko], ['ja', ja], ['zh', zh]];

const read = (messages: Messages, path: string): unknown =>
    path.split('.').reduce<unknown>(
        (node, key) => (node && typeof node === 'object' ? (node as Record<string, unknown>)[key] : undefined),
        messages,
    );

/** Every key the menu and the section ask for, but the stay line, with its placeholders. */
const USED: Record<string, string[]> = {
    'hotels.referrals.menuLabel': ['partner'],
    'hotels.referrals.menuTitle': ['city', 'partner'],
    'hotels.referrals.menuTitleNoCity': ['partner'],
    'hotels.referrals.sectionTitle': [],
    'hotels.referrals.hotels': [],
    'hotels.referrals.thingsToDo': [],
    'hotels.referrals.transport': [],
    'hotels.referrals.disclaimer': ['partner'],
};

const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort();

describe.each(LANGS)('the hotel referral strings in %s', (locale, messages) => {
    it.each(Object.entries(USED))('has %s, with its placeholders', (key, wanted) => {
        const text = read(messages, key);
        expect(typeof text, key).toBe('string');
        expect((text as string).trim(), key).not.toBe('');
        expect(placeholders(text as string), key).toEqual([...wanted].sort());
    });

    it('says the stay with its dates and how many guests', () => {
        const t = createTranslator({ locale, messages: messages as typeof en, namespace: 'hotels.referrals' });
        const said = t('stay', { dates: 'DATES', count: 3 });
        expect(said).toContain('DATES');
        expect(said).toContain('3');
    });
});

describe('the hotel referral strings in English', () => {
    it('count one guest and several', () => {
        const t = createTranslator({ locale: 'en', messages: en, namespace: 'hotels.referrals' });
        expect(t('stay', { dates: 'Jan 12 – 15', count: 1 })).toBe('Jan 12 – 15 · 1 guest');
        expect(t('stay', { dates: 'Jan 12 – 15', count: 2 })).toBe('Jan 12 – 15 · 2 guests');
        expect(t('menuTitle', { city: 'Seoul', partner: 'Klook' })).toBe('Seoul on Klook');
    });
});
