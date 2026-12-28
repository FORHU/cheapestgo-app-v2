import type { GolfCourse } from '@/features/golf/types';

/**
 * Finding a course from what a golfer types: its name, its city or its country, in any order and
 * with a slip or two ("indonisia", "phillipines", "thialand"). Exact matches come first; matches
 * found only by forgiving a typo come after, so a correct word is never pushed down by a near one.
 */

/** Lower case, accents off, so "São" and "sao" are one word. */
const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const words = (s: string) => fold(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/** Edit distance, with a swapped pair of letters counted as one slip (Damerau, restricted). */
export function editDistance(a: string, b: string): number {
    const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
    for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) {
        for (let j = 1; j <= b.length; j++) {
            const cost = a[i - 1] === b[j - 1] ? 0 : 1;
            d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
            if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
        }
    }
    return d[a.length][b.length];
}

/** How many slips a typed word may have: none under four letters, one up to six, two beyond. */
const allowed = (n: number) => (n < 4 ? 0 : n <= 6 ? 1 : 2);

/** 2: the word is there or starts one; 1: it is there with a slip; 0: not there. */
function wordScore(typed: string, against: string[]): number {
    if (against.some((w) => w.startsWith(typed))) return 2;
    const slips = allowed(typed.length);
    if (!slips) return 0;
    // A whole word with a slip, or the start of a longer word with one ("phlip" for "philippines").
    return against.some((w) => editDistance(typed, w) <= slips
        || (w.length > typed.length && editDistance(typed, w.slice(0, typed.length)) <= Math.min(1, slips))) ? 1 : 0;
}

export type CourseMatch = { courses: GolfCourse[]; forgiving: boolean };

/** The courses that answer the query, best first, and whether any needed a typo forgiven. */
export function matchCourses(courses: GolfCourse[], query: string): CourseMatch {
    const typed = words(query);
    if (!typed.length) return { courses, forgiving: false };
    const scored: { c: GolfCourse; exact: boolean; i: number }[] = [];
    courses.forEach((c, i) => {
        const hay = words(`${c.name} ${c.city} ${c.country}`);
        const scores = typed.map((t) => wordScore(t, hay));
        if (scores.every((s) => s > 0)) scored.push({ c, exact: scores.every((s) => s === 2), i });
    });
    scored.sort((a, b) => Number(b.exact) - Number(a.exact) || a.i - b.i);
    return { courses: scored.map((s) => s.c), forgiving: scored.some((s) => !s.exact) };
}

/** The countries with courses, each with how many, most first then by name. */
export function countriesWithCourses(courses: GolfCourse[]): { country: string; count: number }[] {
    const n = new Map<string, number>();
    for (const c of courses) if (c.country) n.set(c.country, (n.get(c.country) ?? 0) + 1);
    return [...n].map(([country, count]) => ({ country, count }))
        .sort((a, b) => b.count - a.count || a.country.localeCompare(b.country));
}
