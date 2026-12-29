import { startOfDay } from '@/features/search/components/prose-parts';
import type { GolfCourse } from '@/features/golf/types';

/** The last day a course lists tee times on: today and the `bookingWindowDays - 1` after it, as api-v2
 *  generates them (api-v2 `lib/golf/rules.ts`, `listingRange`). */
export function lastBookableDay(course: Pick<GolfCourse, 'bookingWindowDays'>, today = new Date()): Date {
    const d = startOfDay(today);
    d.setDate(d.getDate() + course.bookingWindowDays - 1);
    return d;
}
