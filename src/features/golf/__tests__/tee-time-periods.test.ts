import { describe, it, expect } from 'vitest';
import { groupByPeriod, lowestPriced, periodOf } from '@/features/golf/lib/tee-time-periods';
import type { TeeTimeOffer } from '@/features/golf/types';

const offer = (id: string, localTime: string, price: number | null, spotsLeft = 4): TeeTimeOffer => ({
    id, startsAt: '', localTime, spotsLeft, allInPerPlayer: price, currency: price == null ? null : 'USD',
});

describe('periodOf', () => {
    it('splits the day at noon and four in the afternoon, on the course clock', () => {
        expect(periodOf('06:00')).toBe('morning');
        expect(periodOf('11:59')).toBe('morning');
        expect(periodOf('12:00')).toBe('afternoon');
        expect(periodOf('15:30')).toBe('afternoon');
        expect(periodOf('16:00')).toBe('twilight');
    });
});

describe('groupByPeriod', () => {
    it('keeps the order of the day and leaves out empty parts', () => {
        const groups = groupByPeriod([offer('a', '06:00', 10), offer('b', '08:30', 10), offer('c', '16:00', 8)]);
        expect(groups.map((g) => [g.period, g.offers.map((o) => o.id)])).toEqual([['morning', ['a', 'b']], ['twilight', ['c']]]);
    });
});

describe('lowestPriced', () => {
    it('marks the cheapest times this party can book', () => {
        expect([...lowestPriced([offer('a', '06:00', 10), offer('b', '16:00', 8), offer('c', '17:00', 8, 1)], 2)]).toEqual(['b']);
    });

    it('marks nothing when every time costs the same', () => {
        expect(lowestPriced([offer('a', '06:00', 10), offer('b', '08:00', 10)], 1).size).toBe(0);
    });
});
