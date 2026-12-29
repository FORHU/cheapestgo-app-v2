import type { GolfCourse } from '@/features/golf/types';

/** "Mandaluyong · Philippines"; just "Malaysia" for a partner's course that names no city. */
export function coursePlace(c: Pick<GolfCourse, 'city' | 'country'>): string {
    return [c.city, c.country].map((part) => part.trim()).filter(Boolean).join(' · ');
}

/** The countries with courses, each with how many, most first then by name. */
export function countriesWithCourses(courses: Pick<GolfCourse, 'country'>[]): { country: string; count: number }[] {
    const n = new Map<string, number>();
    for (const c of courses) if (c.country) n.set(c.country, (n.get(c.country) ?? 0) + 1);
    return [...n].map(([country, count]) => ({ country, count }))
        .sort((a, b) => b.count - a.count || a.country.localeCompare(b.country));
}
