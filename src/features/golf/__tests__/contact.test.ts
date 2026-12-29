import { describe, expect, it } from 'vitest';
import { isPhoneNumber, joinPhone, otherPlayerSlots, playerNamesFor } from '@/features/golf/lib/contact';

describe('golf booking contact', () => {
    it('takes a number with spaces, dashes and brackets, of 6 to 15 digits', () => {
        expect(isPhoneNumber('917 123 4567')).toBe(true);
        expect(isPhoneNumber('(02) 8-123-4567')).toBe(true);
        expect(isPhoneNumber('12345')).toBe(false);
        expect(isPhoneNumber('1234567890123456')).toBe(false);
        expect(isPhoneNumber('call me')).toBe(false);
    });

    it('puts the dial code first', () => {
        expect(joinPhone('+63', ' 917 123 4567 ')).toBe('+63 917 123 4567');
    });

    it('has one box for each player after the lead', () => {
        expect(otherPlayerSlots(1, [])).toEqual([]);
        expect(otherPlayerSlots(3, ['Sam'])).toEqual(['Sam', '']);
        expect(otherPlayerSlots(2, ['Sam', 'Lee'])).toEqual(['Sam']);
    });

    it('sends the names trimmed, without blanks, never more than the other players', () => {
        expect(playerNamesFor(4, [' Sam ', '', 'Lee', 'Kim'])).toEqual(['Sam', 'Lee']);
        expect(playerNamesFor(1, ['Sam'])).toEqual([]);
    });
});
