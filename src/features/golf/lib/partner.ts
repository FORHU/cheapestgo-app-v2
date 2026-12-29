import { addDays } from '@/features/golf/lib/calendar';
import type { TeeTimeOffer } from '@/features/golf/types';

/** Whether a day can be picked: any day in the range when the partner did not say which are open. */
export const isOpenDay = (openDates: string[] | null | undefined, date: string): boolean =>
    !openDates || openDates.includes(date);

/** The smallest party a tee time takes: the partner's minimum, or one. */
export const minPlayers = (offer: TeeTimeOffer): number => offer.partner?.minPlayers ?? 1;

/** Whether this party can have the tee time: spots enough, and not under its minimum. */
export const fits = (offer: TeeTimeOffer, players: number): boolean =>
    offer.spotsLeft >= players && players >= minPlayers(offer);

/** Whether a day's tee times differ in holes, so each must say its own. */
export const mixedHoles = (teeTimes: TeeTimeOffer[]): boolean =>
    new Set(teeTimes.map((tt) => tt.partner?.holes ?? null)).size > 1;

/**
 * A partner course's whole window, from today on its clock, every day of it open: the days api-v2
 * offers when the partner's open days cannot be had (spec §9). Null for a course without a clock.
 */
export function partnerWindow(timezone: string | null, windowDays: number, now: Date): { first: string; last: string; open: null } | null {
    if (!timezone) return null;
    const parts = Object.fromEntries(
        new Intl.DateTimeFormat('en-US', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' })
            .formatToParts(now)
            .map((p) => [p.type, p.value]),
    );
    const first = `${parts.year}-${parts.month}-${parts.day}`;
    return { first, last: addDays(first, windowDays - 1), open: null };
}
