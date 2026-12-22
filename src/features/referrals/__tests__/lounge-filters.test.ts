import { describe, it, expect } from 'vitest';
import { loungeAt } from './lounge-fixtures';
import { arrangeLounges, loungeKinds, loungePriceScale, loungeTerminals, type ShownLounge } from '../lib/lounge-filters';
import type { LoungeKind } from '../api/lounges.api';

/** The lounges page's sorting and filters, on the prices the cards print. */

const lounge = (n: number, terminal: string | null, amount: number | null): ShownLounge =>
    ({ lounge: loungeAt('SIN', n, { terminal }), amount });

/** As api-v2 answers: cheapest first, unpriced last. */
const SIN: ShownLounge[] = [
    lounge(1, 'Terminal 2', 32),
    lounge(2, 'Terminal 10', 35),
    lounge(3, 'Terminal 1', 37),
    lounge(4, 'Terminal 2', 40),
    lounge(5, null, null),
];
const ids = (found: ShownLounge[]) => found.map(l => l.lounge.id);

describe('loungeTerminals', () => {
    it('lists each terminal once, in reading order, with how many lounges it has', () => {
        expect(loungeTerminals(SIN)).toEqual([
            { terminal: 'Terminal 1', count: 1 },
            { terminal: 'Terminal 2', count: 2 },
            { terminal: 'Terminal 10', count: 1 },
        ]);
    });
});

describe('loungeTerminals, where a lounge is in no terminal', () => {
    it('puts the terminals first, and the other parts of the airport after them', () => {
        const names = loungeTerminals([lounge(1, 'Jewel', 37), lounge(2, 'Terminal 4', 39), lounge(3, 'Terminal 1', 35)]);
        expect(names.map(n => n.terminal)).toEqual(['Terminal 1', 'Terminal 4', 'Jewel']);
    });
});

describe('loungePriceScale', () => {
    it('runs from the cheapest pass to the dearest, in whole amounts', () => {
        expect(loungePriceScale([lounge(1, null, 32.4), lounge(2, null, 39.2), lounge(3, null, null)]))
            .toEqual({ low: 33, high: 40, step: 1 });
    });

    it('takes bigger steps in a currency with bigger numbers, and still ends past the dearest', () => {
        const scale = loungePriceScale([lounge(1, null, 40_100), lounge(2, null, 58_333)])!;
        expect(scale.step).toBeGreaterThan(100);
        expect(scale.high).toBeGreaterThanOrEqual(58_333);
        expect((scale.high - scale.low) % scale.step).toBe(0);
    });

    it('is not there when every pass costs the same, or none has a price', () => {
        expect(loungePriceScale([lounge(1, null, 35), lounge(2, null, 35)])).toBeNull();
        expect(loungePriceScale([lounge(1, null, null)])).toBeNull();
        expect(loungePriceScale([])).toBeNull();
    });
});

describe('arrangeLounges', () => {
    it('leaves them cheapest first until asked otherwise', () => {
        expect(ids(arrangeLounges(SIN, { sort: 'price', terminals: [], upTo: null })))
            .toEqual(['SIN-1', 'SIN-2', 'SIN-3', 'SIN-4', 'SIN-5']);
    });

    it('sorts by terminal, cheapest first within each, those with none last', () => {
        expect(ids(arrangeLounges(SIN, { sort: 'terminal', terminals: [], upTo: null })))
            .toEqual(['SIN-3', 'SIN-1', 'SIN-4', 'SIN-2', 'SIN-5']);
    });

    it('keeps the terminals picked, one or several', () => {
        expect(ids(arrangeLounges(SIN, { sort: 'price', terminals: ['Terminal 2'], upTo: null }))).toEqual(['SIN-1', 'SIN-4']);
        expect(ids(arrangeLounges(SIN, { sort: 'price', terminals: ['Terminal 2', 'Terminal 1'], upTo: null })))
            .toEqual(['SIN-1', 'SIN-3', 'SIN-4']);
    });

    it('keeps passes up to a price, and leaves out those with none once there is one', () => {
        expect(ids(arrangeLounges(SIN, { sort: 'price', terminals: [], upTo: 37 }))).toEqual(['SIN-1', 'SIN-2', 'SIN-3']);
    });
});

const offer = (n: number, kind: LoungeKind): ShownLounge => ({ lounge: loungeAt('DXB', n, { kind }), amount: 10 * n });

describe('loungeKinds', () => {
    it('lists the kinds the airport has, lounges first, with how many of each', () => {
        expect(loungeKinds([offer(1, 'spa'), offer(2, 'lounge'), offer(3, 'spa')])).toEqual([
            { kind: 'lounge', count: 1 },
            { kind: 'spa', count: 2 },
        ]);
    });
});

describe('arrangeLounges, by kind', () => {
    const all = [offer(1, 'spa'), offer(2, 'lounge'), offer(3, 'sleep')];

    it('keeps the kinds picked, one or several, and every kind when none is', () => {
        expect(ids(arrangeLounges(all, { sort: 'price', kinds: ['spa'], terminals: [], upTo: null }))).toEqual(['DXB-1']);
        expect(ids(arrangeLounges(all, { sort: 'price', kinds: ['sleep', 'lounge'], terminals: [], upTo: null }))).toEqual(['DXB-2', 'DXB-3']);
        expect(ids(arrangeLounges(all, { sort: 'price', kinds: [], terminals: [], upTo: null }))).toHaveLength(3);
    });
});
