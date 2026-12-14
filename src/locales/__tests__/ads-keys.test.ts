import { describe, it, expect } from 'vitest';
import en from '../en.json';
import ko from '../ko.json';
import ja from '../ja.json';
import zh from '../zh.json';

/**
 * The ad slots' words, in every language the storefront serves: the label over every slot, the one
 * among results, the slot's name for screen readers, and our own promo.
 */

type Messages = Record<string, unknown>;
const LANGS: Array<[string, Messages]> = [['en', en], ['ko', ko], ['ja', ja], ['zh', zh]];

const read = (messages: Messages, path: string): unknown =>
    path.split('.').reduce<unknown>(
        (node, key) => (node && typeof node === 'object' ? (node as Record<string, unknown>)[key] : undefined),
        messages,
    );

const USED = ['ads.label', 'ads.sponsored', 'ads.region', 'ads.opensNewTab', 'ads.promo.title', 'ads.promo.cta'];

describe('Ad slot messages', () => {
    for (const [lang, messages] of LANGS) {
        it.each(USED)(`%s is in ${lang}`, key => {
            const value = read(messages, key);
            expect(typeof value).toBe('string');
            expect((value as string).trim()).not.toBe('');
        });
    }

    it('labels an ad "Ad", and "광고" in Korean, as the brief asks', () => {
        expect(read(en, 'ads.label')).toBe('Ad');
        expect(read(ko, 'ads.label')).toBe('광고');
    });
});
