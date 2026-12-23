import { describe, it, expect } from 'vitest';
import { createTranslator } from 'next-intl';
import en from '../en.json';
import ko from '../ko.json';
import ja from '../ja.json';
import zh from '../zh.json';

/**
 * The "Airport lounges" section under the flight results and on the flight confirmation, the
 * page that compares one airport's, and the Lounges tab on the home page (its sentence and its
 * face), in every language the storefront serves. A missing key falls
 * back to English mid-page; a translation that drops `{partner}` names no one, where the point is
 * to say whose site the pass is bought on. Wording not yet
 * checked by a speaker is listed in NEEDS_NATIVE_REVIEW.md.
 */

type Messages = Record<string, unknown>;
const LANGS: Array<[string, Messages]> = [['en', en], ['ko', ko], ['ja', ja], ['zh', zh]];

const read = (messages: Messages, path: string): unknown =>
    path.split('.').reduce<unknown>(
        (node, key) => (node && typeof node === 'object' ? (node as Record<string, unknown>)[key] : undefined),
        messages,
    );

/** Every key they ask for, with its placeholders. */
const USED: Record<string, string[]> = {
    'flights.lounges.title': [],
    'flights.lounges.disclaimer': ['partner'],
    'flights.lounges.flyingOut': ['airport'],
    'flights.lounges.flyingHome': ['airport'],
    'flights.lounges.fromPrice': ['price'],
    'flights.lounges.compare': [],
    'flights.lounges.compareAt': ['airport'],
    'flights.lounges.leavesFrom': ['terminal'],
    'flights.lounges.leavesFromFirst': ['terminal'],
    'flights.lounges.page.titleIn': ['airport'],
    'flights.lounges.page.titleInShort': ['airport'],
    'flights.lounges.page.backToFlights': [],
    'flights.lounges.page.outOn': ['date'],
    'flights.lounges.page.homeOn': ['date'],
    'flights.lounges.page.travellers': ['count'],
    'flights.lounges.page.found': ['count'],
    'flights.lounges.page.cheapest': [],
    'flights.lounges.page.byTerminal': [],
    'flights.lounges.page.terminal': [],
    'flights.lounges.page.pricePerPerson': [],
    'flights.lounges.page.upTo': [],
    'flights.lounges.page.upToEach': [],
    'flights.lounges.page.leadAirport': [],
    'flights.lounges.page.leadTerminal': ['terminal'],
    'flights.lounges.page.terminalTip': [],
    'flights.lounges.page.priceEach': ['price'],
    'flights.lounges.page.selected': [],
    'flights.lounges.page.passes': ['count'],
    'flights.lounges.page.continue': [],
    'flights.lounges.page.continueOn': ['partner'],
    'flights.lounges.page.noMatch': [],
    'flights.lounges.page.noneTitle': [],
    'flights.lounges.page.noneBody': [],
    'flights.lounges.landingIn': ['airport'],
    'flights.lounges.titleMore': [],
    'flights.lounges.kinds.lounge': [],
    'flights.lounges.kinds.spa': [],
    'flights.lounges.kinds.sleep': [],
    'flights.lounges.kinds.dining': [],
    'flights.lounges.kinds.activity': [],
    'flights.lounges.page.titleInMore': ['airport'],
    'flights.lounges.page.titleInShortMore': ['airport'],
    'flights.lounges.page.foundMore': ['count'],
    'flights.lounges.page.kind': [],
    'flights.lounges.inCard.count': ['count', 'terminal'],
    'flights.lounges.inCard.from': ['price'],
    'flights.lounges.inCard.fromPrice': ['price'],
    'flights.lounges.inCard.afterSecurity': [],
    'flights.lounges.inCard.beforeSecurity': [],
    'flights.lounges.inCard.notInFare': ['partner'],
    // Lounges as a service of their own (2026-12-23): the home page's tab, face and sentence, and
    // the /lounges page's bar and states.
    'landing.search.searchMode.lounges': [],
    'landing.journey.stages.lounges.titleLead': [],
    'landing.journey.stages.lounges.titleRest': [],
    'landing.journey.stages.lounges.caption': [],
    'search.lounges.lead': [],
    'search.lounges.wayOut': [],
    'search.lounges.wayIn': [],
    'search.lounges.people': ['count'],
    'search.lounges.wayQuestion': [],
    'search.lounges.flyingOut': [],
    'search.lounges.justLanded': [],
    'search.lounges.flyingOutNote': [],
    'search.lounges.justLandedNote': [],
    'search.lounges.airport': [],
    'search.lounges.howMany': [],
    'search.lounges.peopleLabel': [],
    'search.lounges.peopleNote': [],
    'search.lounges.fewer': [],
    'search.lounges.more': [],
    'search.lounges.searching': [],
    'flights.lounges.page.searchBar': [],
    'flights.lounges.page.pickBody': [],
    'flights.lounges.page.pickAirport': [],
    'flights.lounges.page.changeAirport': [],
    'flights.lounges.page.noneBodySearch': [],
    'flights.lounges.page.terminalTipLanded': [],
    'flights.lounges.serves.international': [],
    'flights.lounges.serves.domestic': [],
};

/**
 * The words between the lounge sentence's choices. English needs only a space before the airport
 * ("before flying out of Manila"), so these may be blank to look at, but never missing.
 */
const JOINS = ['search.lounges.atAirport', 'search.lounges.forPeople'];

const placeholders = (text: string) => [...text.matchAll(/\{(\w+)[,}]/g)].map(m => m[1]).sort();

describe.each(LANGS)('the airport lounge strings in %s', (_locale, messages) => {
    it.each(Object.entries(USED))('has %s, with its placeholders', (key, wanted) => {
        const text = read(messages, key);
        expect(typeof text, key).toBe('string');
        expect((text as string).trim(), key).not.toBe('');
        expect(placeholders(text as string), key).toEqual([...wanted].sort());
    });

    it.each(JOINS)('has %s, if only a space, with no placeholders', (key) => {
        const text = read(messages, key);
        expect(typeof text, key).toBe('string');
        expect((text as string).length, key).toBeGreaterThan(0);
        expect(placeholders(text as string), key).toEqual([]);
    });

    // Whoever says the words on the button has to be saying part of its name.
    it.each([['compare', 'compareAt'], ['page.continue', 'page.continueOn']])('says %s inside %s', (shown, name) => {
        expect(read(messages, `flights.lounges.${name}`)).toContain(read(messages, `flights.lounges.${shown}`));
    });

    it('marks up the price the same way', () => {
        const text = read(messages, 'flights.lounges.page.priceEach') as string;
        expect(text).toMatch(/<big>\{price\}<\/big>/);
        expect(text).toMatch(/<unit>.+<\/unit>/);
        expect(read(messages, 'flights.lounges.inCard.fromPrice')).toMatch(/<big>\{price\}<\/big>/);
    });
});

describe('the airport lounge strings in English', () => {
    it('read as the design has them', () => {
        const t = createTranslator({ locale: 'en', messages: en, namespace: 'flights.lounges' });
        expect(t('title')).toBe('Airport lounges');
        expect(t('disclaimer', { partner: 'LoungePair' })).toBe('Booked and paid on LoungePair. Prices are confirmed there.');
        expect(t('flyingOut', { airport: 'Manila (MNL)' })).toBe('Flying out of Manila (MNL)');
        expect(t('flyingHome', { airport: 'Seoul (ICN)' })).toBe('Flying home from Seoul (ICN)');
        expect(t('fromPrice', { price: '$39' })).toBe('From $39');
    });

    it('read in the lounge sentence as the design has it', () => {
        const t = createTranslator({ locale: 'en', messages: en, namespace: 'search.lounges' });
        expect(`${t('lead')} ${t('wayOut')}${t('atAirport')}Manila (MNL)${t('forPeople')}${t('people', { count: 1 })}.`)
            .toBe('Lounges before flying out of Manila (MNL) for 1 person.');
        expect(t('people', { count: 2 })).toBe('2 people');
        expect(t('wayIn')).toBe('after landing at');
    });

    it('read on a flight card as the design has them, never "T1"', () => {
        const t = createTranslator({ locale: 'en', messages: en, namespace: 'flights.lounges.inCard' });
        expect(t('count', { count: 3, terminal: 'Terminal 1' })).toBe('3 lounges in Terminal 1');
        expect(t('count', { count: 1, terminal: 'Terminal 3' })).toBe('1 lounge in Terminal 3');
        expect(t('from', { price: '$35' })).toBe('from $35');
        expect(t('notInFare', { partner: 'LoungePair' })).toBe('Not part of your fare. Booked and paid on LoungePair. Prices are confirmed there.');
    });
});
