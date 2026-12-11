import { describe, it, expect } from 'vitest';
import en from '../en.json';
import ko from '../ko.json';
import ja from '../ja.json';
import zh from '../zh.json';

/**
 * The strip, the price comparison and the partner banners, in every language the storefront
 * serves.
 *
 * Every placeholder must survive translation: a Korean line that dropped `{brand}` would name
 * no partner at all, and one that dropped `{price}` would show no price.
 */

type Messages = Record<string, unknown>;
const LANGS: Array<[string, Messages]> = [['ko', ko], ['ja', ja], ['zh', zh]];

const read = (messages: Messages, path: string): unknown =>
    path.split('.').reduce<unknown>(
        (node, key) => (node && typeof node === 'object' ? (node as Record<string, unknown>)[key] : undefined),
        messages,
    );

const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort();

const KINDS = ['hotel', 'flight', 'activity', 'esim', 'insurance', 'transfer', 'airport_service'];

const USED = [
    'recommendations.title',
    'recommendations.disclosure',
    'recommendations.sponsored',
    'recommendations.price.nightly',
    'recommendations.price.total',
    'recommendations.price.from',
    'recommendations.fromHint',
    'recommendations.cta.hotel',
    'recommendations.cta.flight',
    'recommendations.cta.partner',
    'recommendations.opensNewTab',
    'recommendations.deal.ends',
    'recommendations.deal.code',
    'recommendations.deal.copy',
    'recommendations.deal.copied',
    ...KINDS.map(k => `recommendations.partnerLine.${k}`),
    'recommendations.compare.title',
    'recommendations.compare.cheapest',
    'recommendations.compare.perNight',
    'recommendations.compare.perTraveller',
    'recommendations.compare.alsoCheck',
    'recommendations.compare.seePrice',
    'recommendations.compare.showMore',
    'recommendations.compare.showLess',
    'recommendations.flightDeals.title',
    'recommendations.flightDeals.subtitle',
    'partners.bannerLabel',
    'partners.bannerRegion',
];

describe('Partner offer and banner messages', () => {
    it.each(USED)('%s is in English', key => {
        expect(typeof read(en, key)).toBe('string');
    });

    for (const [lang, messages] of LANGS) {
        it.each(USED)(`%s is in ${lang}, with the same placeholders`, key => {
            const value = read(messages, key);
            expect(typeof value).toBe('string');
            expect((value as string).trim()).not.toBe('');
            expect(placeholders(value as string)).toEqual(placeholders(read(en, key) as string));
        });
    }
});
