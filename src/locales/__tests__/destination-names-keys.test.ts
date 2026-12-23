import { describe, it, expect } from 'vitest';
import en from '../en.json';
import ko from '../ko.json';
import ja from '../ja.json';
import zh from '../zh.json';
import { POPULAR_DESTINATIONS, destinationName } from '@/shared/lib/destinations';

/**
 * Each destination page's title, heading and links name the place in the page's language, because
 * that is the word a traveller searches for (보라카이 호텔, not Boracay 호텔). A missing name would
 * fall back to English through next-intl and quietly put the English word back in the title.
 */

type Messages = { destinationNames?: Record<string, unknown> };

describe.each([['en', en], ['ko', ko], ['ja', ja], ['zh', zh]] as Array<[string, Messages]>)('%s', (_lang, messages) => {
    it.each(POPULAR_DESTINATIONS.map((place) => place.id))('names %s', (id) => {
        const name = messages.destinationNames?.[id];
        expect(name).toBeTypeOf('string');
        expect((name as string).trim()).not.toBe('');
    });
});

describe('destinationName', () => {
    const t = (key: string) => `[${key}]`;

    it('reads a popular destination from the locale file', () => {
        expect(destinationName(t, 'boracay', 'Boracay')).toBe('[destinationNames.boracay]');
    });

    it('falls back for a page that is not a popular destination', () => {
        expect(destinationName(t, 'nowhere-town', 'Nowhere Town')).toBe('Nowhere Town');
    });

    it('names Boracay in Korean for AirangGo', () => {
        expect((ko as Messages).destinationNames?.boracay).toBe('보라카이');
    });
});
