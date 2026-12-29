import type { TeeTimeOffer } from '@/features/golf/types';

export type DayPeriod = 'morning' | 'afternoon' | 'twilight';

/**
 * The part of the day a tee time falls in, on the course's clock: golfers choose an early round, one
 * after lunch, or a cheaper twilight round that may not finish all eighteen holes.
 */
export function periodOf(localTime: string): DayPeriod {
    const hour = Number(localTime.slice(0, 2));
    return hour < 12 ? 'morning' : hour < 16 ? 'afternoon' : 'twilight';
}

/** The times in order of the day, in their parts; a part with no times is left out. */
export function groupByPeriod(offers: TeeTimeOffer[]): { period: DayPeriod; offers: TeeTimeOffer[] }[] {
    const order: DayPeriod[] = ['morning', 'afternoon', 'twilight'];
    return order
        .map((period) => ({ period, offers: offers.filter((o) => periodOf(o.localTime) === period) }))
        .filter((g) => g.offers.length > 0);
}

/**
 * The times at the day's lowest price that this party can book. Empty when every bookable time costs
 * the same, since marking them all would tell the golfer nothing.
 */
export function lowestPriced(offers: TeeTimeOffer[], players: number): Set<string> {
    const bookable = offers.filter((o) => o.allInPerPlayer != null && o.spotsLeft >= players);
    const prices = bookable.map((o) => o.allInPerPlayer as number);
    if (prices.length < 2) return new Set();
    const low = Math.min(...prices);
    if (prices.every((p) => p === low)) return new Set();
    return new Set(bookable.filter((o) => o.allInPerPlayer === low).map((o) => o.id));
}
