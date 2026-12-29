import { describe, expect, it } from 'vitest';
import { countriesWithCourses, coursePlace } from '@/features/golf/lib/place';

describe('coursePlace', () => {
    it('names the city and the country', () => {
        expect(coursePlace({ city: 'Mandaluyong', country: 'Philippines' })).toBe('Mandaluyong · Philippines');
    });

    it('names the country alone when there is no city', () => {
        expect(coursePlace({ city: '', country: 'Malaysia' })).toBe('Malaysia');
        expect(coursePlace({ city: '  ', country: 'Malaysia' })).toBe('Malaysia');
    });
});

describe('countriesWithCourses', () => {
    const at = (country: string) => ({ country });

    it('lists each country once, with most courses first and ties by name', () => {
        expect(countriesWithCourses([at('Thailand'), at('Malaysia'), at('Thailand'), at('Brunei'), at('Malaysia'), at('Malaysia')])).toEqual([
            { country: 'Malaysia', count: 3 },
            { country: 'Thailand', count: 2 },
            { country: 'Brunei', count: 1 },
        ]);
    });

    it('leaves out a course with no country', () => {
        expect(countriesWithCourses([at(''), at('Singapore')])).toEqual([{ country: 'Singapore', count: 1 }]);
    });
});
