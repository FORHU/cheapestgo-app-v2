import { describe, it, expect } from 'vitest';
import en from '../en.json';
import ko from '../ko.json';
import ja from '../ja.json';
import zh from '../zh.json';

/**
 * The consent screen, in every language the storefront serves.
 *
 * A missing key here does not degrade politely. This is the one screen in the whole partner
 * sign-in where a person is asked to agree to something, and next-intl falls back to English —
 * so a Korean customer would be asked, in English, to hand their account to a third party. That
 * is a consent they did not meaningfully give.
 *
 * These assertions are about coverage, not wording; the wording is listed in
 * NEEDS_NATIVE_REVIEW.md for a speaker.
 */

type Messages = Record<string, unknown>;
const LANGS: Array<[string, Messages]> = [['ko', ko], ['ja', ja], ['zh', zh]];

const read = (messages: Messages, path: string): unknown =>
    path.split('.').reduce<unknown>(
        (node, key) => (node && typeof node === 'object' ? (node as Record<string, unknown>)[key] : undefined),
        messages,
    );

/** Every key the consent page asks for. */
const USED = [
    'oauth.consentMetaTitle',
    'oauth.consentTitle',
    'oauth.consentSubtitle',
    'oauth.consentPitch',
    'oauth.signedInAs',
    'oauth.willShare',
    'oauth.scopeOpenid',
    'oauth.scopeEmail',
    'oauth.scopeProfile',
    'oauth.noPassword',
    'oauth.allow',
    'oauth.continuing',
    'oauth.deny',
    'oauth.onceOnly',
    'oauth.failed',
    'oauth.invalidTitle',
    'oauth.invalidSubtitle',
    'oauth.goHome',
];

/** Keys whose text names the partner or the brand, and would read as a bug without it. */
const PLACEHOLDERS: Record<string, string[]> = {
    'oauth.consentTitle':    ['partner'],
    'oauth.consentSubtitle': ['partner', 'brand'],
    'oauth.noPassword':      ['partner'],
    'oauth.allow':           ['partner'],
    'oauth.onceOnly':        ['partner'],
};

describe('consent screen messages', () => {
    it('English has every key the page asks for', () => {
        for (const key of USED) expect(read(en, key), key).toBeTypeOf('string');
    });

    for (const [lang, messages] of LANGS) {
        it(`${lang} covers every key`, () => {
            const missing = USED.filter((key) => typeof read(messages, key) !== 'string');
            expect(missing, `${lang} is missing`).toEqual([]);
        });

        it(`${lang} keeps the placeholders, so no sentence names an empty partner`, () => {
            for (const [key, names] of Object.entries(PLACEHOLDERS)) {
                const value = read(messages, key) as string;
                for (const name of names) {
                    expect(value, `${lang} ${key}`).toContain(`{${name}}`);
                }
            }
        });
    }
});
