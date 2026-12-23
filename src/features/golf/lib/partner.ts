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
