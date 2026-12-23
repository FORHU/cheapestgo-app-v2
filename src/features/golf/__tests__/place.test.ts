import { describe, expect, it } from 'vitest';
import { coursePlace } from '@/features/golf/lib/place';

describe('coursePlace', () => {
    it('names the city and the country', () => {
        expect(coursePlace({ city: 'Mandaluyong', country: 'Philippines' })).toBe('Mandaluyong · Philippines');
    });

    it('names the country alone when there is no city', () => {
        expect(coursePlace({ city: '', country: 'Malaysia' })).toBe('Malaysia');
        expect(coursePlace({ city: '  ', country: 'Malaysia' })).toBe('Malaysia');
    });
});
