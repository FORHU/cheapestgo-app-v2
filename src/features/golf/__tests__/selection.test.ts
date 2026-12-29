import { describe, expect, it } from 'vitest';
import { teeTimeSelection } from '@/features/golf/lib/selection';

const UUID = '0b7f3c52-6a1e-4c2b-9d7e-2f4a8c1e5b90';

describe('teeTimeSelection', () => {
    it('keeps a day, a party of one to four, and one of our tee times', () => {
        expect(teeTimeSelection({ date: '2026-12-24', players: '3', time: UUID })).toEqual({ date: '2026-12-24', players: 3, time: UUID });
    });

    it("keeps a partner's tee time", () => {
        expect(teeTimeSelection({ time: 'dm-205537' }).time).toBe('dm-205537');
    });

    it.each([
        ['a made-up id', 'abc'],
        ['a partner id with other characters', 'dm-1/2'],
        ['a partner id that is too long', `dm-${'1'.repeat(65)}`],
        ['an empty partner id', 'dm-'],
    ])('drops %s', (_, time) => {
        expect(teeTimeSelection({ time }).time).toBeUndefined();
    });

    it('drops a malformed day and a party it cannot price', () => {
        expect(teeTimeSelection({ date: '24-12-2026', players: '5' })).toEqual({});
    });
});
