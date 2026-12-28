import { describe, it, expect } from 'vitest';
import { formatStayDates } from '@/features/checkout/lib/checkout.helpers';

const ko = (count: number) => `${count}박`;

// ICU sets the dash between dates with thin spaces; what matters here is the words around it.
const plain = (s: string) => s.replace(/\s/g, ' ');

describe('formatStayDates', () => {
    it('keeps one month name when the stay stays within a month', () => {
        expect(plain(formatStayDates('2026-09-04', '2026-09-06'))).toBe('September 4 – 6, 2026 (2 nights)');
    });

    it('names both months when the stay crosses one', () => {
        expect(plain(formatStayDates('2026-08-30', '2026-09-02'))).toBe('August 30 – September 2, 2026 (3 nights)');
    });

    it('names both years when the stay crosses New Year', () => {
        expect(plain(formatStayDates('2026-12-30', '2027-01-02'))).toBe('December 30, 2026 – January 2, 2027 (3 nights)');
    });

    it('says "1 night" without the plural', () => {
        expect(plain(formatStayDates('2026-09-04', '2026-09-05'))).toBe('September 4 – 5, 2026 (1 night)');
    });

    it('reads in Korean on the Korean site, nights and all', () => {
        expect(plain(formatStayDates('2027-01-08', '2027-01-10', 'ko', ko))).toBe('2027년 1월 8일~10일 (2박)');
        expect(plain(formatStayDates('2026-08-30', '2026-09-02', 'ko', ko))).toBe('2026년 8월 30일~9월 2일 (3박)');
    });

    it('carries no English month name in Japanese or Chinese', () => {
        for (const locale of ['ja', 'zh']) {
            expect(plain(formatStayDates('2027-01-08', '2027-01-10', locale, (n) => `${n}`))).not.toMatch(/January|nights?/);
        }
    });

    it('returns an empty string when either date is missing or unparseable', () => {
        expect(plain(formatStayDates('', '2026-09-06'))).toBe('');
        expect(plain(formatStayDates('2026-09-04', ''))).toBe('');
        expect(plain(formatStayDates('not-a-date', '2026-09-06'))).toBe('');
    });
});
