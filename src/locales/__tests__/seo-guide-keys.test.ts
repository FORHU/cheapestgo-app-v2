import { describe, it, expect } from 'vitest';
import en from '../en.json';
import ko from '../ko.json';
import ja from '../ja.json';
import zh from '../zh.json';

/**
 * The copy under the landing, flights, hotels and destination pages' search (`SeoGuide`), in
 * every language the storefront serves. It is the text search engines index those pages by, so a
 * missing key does not fail quietly: next-intl falls back to English, and a Japanese page tells a
 * crawler it is half English. The wording is listed in NEEDS_NATIVE_REVIEW.md.
 */

type Messages = Record<string, unknown>;

const read = (messages: Messages, path: string): unknown =>
    path.split('.').reduce<unknown>(
        (node, key) => (node && typeof node === 'object' ? (node as Record<string, unknown>)[key] : undefined),
        messages,
    );

const SECTIONS: Record<string, string[]> = {
    home:    ['flights', 'hotels', 'bundle', 'ai'],
    flights: ['compare', 'flexible', 'nearby', 'bundle'],
    stays:   ['compare', 'area', 'cancel', 'bundle'],
};

const KEYS = [
    'seoGuide.faqTitle',
    ...Object.entries(SECTIONS).flatMap(([topic, sections]) => [
        `seoGuide.${topic}.heading`,
        `seoGuide.${topic}.intro`,
        ...sections.flatMap((s) => [`seoGuide.${topic}.sections.${s}.title`, `seoGuide.${topic}.sections.${s}.body`]),
    ]),
    ...['flights', 'stays'].flatMap((topic) => ['1', '2', '3'].flatMap((n) => [`seoGuide.${topic}.faq.q${n}`, `seoGuide.${topic}.faq.a${n}`])),
    ...['1', '2', '3', '4', '5'].flatMap((n) => [`seo.faq.q${n}`, `seo.faq.a${n}`]),
    'seo.aiDescription',
    'seoGuide.destination.heading',
    'seoGuide.destination.body',
    'seoGuide.destination.flightsLink',
    ...['title', 'flights', 'hotels', 'deals', 'ai', 'destinationsTitle', 'destination'].map((k) => `seoGuide.links.${k}`),
];

describe.each([['en', en], ['ko', ko], ['ja', ja], ['zh', zh]] as Array<[string, Messages]>)('%s', (_lang, messages) => {
    it.each(KEYS)('%s', (path) => {
        expect(read(messages, path)).toBeTypeOf('string');
    });
});
