import type { GolfCourse } from '@/features/golf/types';

/** "Mandaluyong · Philippines"; just "Malaysia" for a partner's course that names no city. */
export function coursePlace(c: Pick<GolfCourse, 'city' | 'country'>): string {
    return [c.city, c.country].map((part) => part.trim()).filter(Boolean).join(' · ');
}
