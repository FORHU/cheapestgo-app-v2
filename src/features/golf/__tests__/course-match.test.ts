import { describe, it, expect } from 'vitest';
import { countriesWithCourses, editDistance, matchCourses } from '@/features/golf/lib/course-match';
import type { GolfCourse } from '@/features/golf/types';

/** Finding a course by name, city or country, forgiving a slip or two. */

const c = (slug: string, name: string, city: string, country: string): GolfCourse => ({
    id: slug, slug, name, city, country, address: null, description: '', holes: 18, par: 72, greenFeeFrom: null,
    currency: 'USD', imageUrls: [], amenities: [], status: 'published', createdAt: '', updatedAt: '',
    timezone: null, bookingWindowDays: 30, freeCancelHours: 48, scheduleCount: 1, bookable: true,
});
const all = [
    c('bali', 'Bali National', 'Nusa Dua', 'Indonesia'),
    c('andaman', 'Andaman Coast Golf Club', 'Phuket', 'Thailand'),
    c('caldera', 'Caldera Ridge Golf Club', 'Tagaytay', 'Philippines'),
    c('coral', 'Coral Bay Links', 'Lapu-Lapu', 'Philippines'),
    c('seoul', 'Seoul Forest Nine', 'Seoul', 'South Korea'),
];
const slugs = (q: string) => matchCourses(all, q).courses.map((x) => x.slug);

describe('matchCourses', () => {
    it('finds by name, city or country, in any order', () => {
        expect(slugs('caldera')).toEqual(['caldera']);
        expect(slugs('phuket')).toEqual(['andaman']);
        expect(slugs('philippines')).toEqual(['caldera', 'coral']);
        expect(slugs('korea seoul')).toEqual(['seoul']);
        expect(slugs('lapu')).toEqual(['coral']);
    });

    it('forgives a typo, and says it did', () => {
        expect(slugs('indonisia')).toEqual(['bali']);
        expect(slugs('phillipines')).toEqual(['caldera', 'coral']);
        expect(slugs('thialand')).toEqual(['andaman']);
        expect(matchCourses(all, 'indonisia').forgiving).toBe(true);
        expect(matchCourses(all, 'indonesia').forgiving).toBe(false);
    });

    it('puts exact matches before forgiven ones', () => {
        const extra = [...all, c('seol', 'Seol Hills', 'Busan', 'South Korea')];
        expect(matchCourses(extra, 'seoul').courses.map((x) => x.slug)).toEqual(['seoul', 'seol']);
    });

    it('forgives nothing in a short word, so three letters still mean what they say', () => {
        expect(slugs('bay')).toEqual(['coral']);
        expect(slugs('zzz')).toEqual([]);
    });

    it('ignores case and accents', () => {
        expect(slugs('SÉOUL')).toEqual(['seoul']);
    });
});

describe('editDistance', () => {
    it('counts a swapped pair as one slip', () => {
        expect(editDistance('thialand', 'thailand')).toBe(1);
        expect(editDistance('indonisia', 'indonesia')).toBe(1);
        expect(editDistance('abc', 'abc')).toBe(0);
    });
});

describe('countriesWithCourses', () => {
    it('lists each country once, with most courses first', () => {
        expect(countriesWithCourses(all)).toEqual([
            { country: 'Philippines', count: 2 },
            { country: 'Indonesia', count: 1 },
            { country: 'South Korea', count: 1 },
            { country: 'Thailand', count: 1 },
        ]);
    });
});
