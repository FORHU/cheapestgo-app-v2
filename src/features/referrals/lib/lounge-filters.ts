import type { Lounge, LoungeKind } from '../api/lounges.api';
import { byKind } from './lounge-kinds';

/**
 * The lounges page's sorting and filters. They work on the prices the cards print, in the currency
 * they print them in, so "up to $35" means the same as the $35 beside it.
 */

/** A lounge and what the page prints for it; null when LoungePair gives no price. */
export interface ShownLounge {
    lounge: Lounge;
    amount: number | null;
}

export type LoungeSort = 'price' | 'terminal';

export interface LoungeFilters {
    sort: LoungeSort;
    /** None picked, or not given: every kind. */
    kinds?: LoungeKind[];
    /** None picked: all of them. */
    terminals: string[];
    /** The most a pass may cost; null: any price, or none. */
    upTo: number | null;
}

const collator = new Intl.Collator('en', { numeric: true });
const isTerminal = (name: string) => /^terminal\b/i.test(name);

/**
 * "Terminal 2" before "Terminal 10", and both before the parts of an airport that are not terminals
 * (Singapore's Jewel). The words are LoungePair's, in English on every page.
 */
const byName = (a: string, b: string): number =>
    Number(isTerminal(b)) - Number(isTerminal(a)) || collator.compare(a, b);

/** The airport's terminals as LoungePair names them, and how many lounges are in each. */
export function loungeTerminals(lounges: ShownLounge[]): { terminal: string; count: number }[] {
    const counts = new Map<string, number>();
    for (const { lounge } of lounges) {
        if (lounge.terminal) counts.set(lounge.terminal, (counts.get(lounge.terminal) ?? 0) + 1);
    }
    return [...counts].map(([terminal, n]) => ({ terminal, count: n })).sort((a, b) => byName(a.terminal, b.terminal));
}

/** The kinds the airport has, lounges first, and how many of each. */
export function loungeKinds(lounges: ShownLounge[]): { kind: LoungeKind; count: number }[] {
    return byKind(lounges, l => l.lounge.kind).map(row => ({ kind: row.kind, count: row.items.length }));
}

/**
 * The price slider's two ends and its step, in whole amounts: from the cheapest pass, so there is
 * always one to show, to a whole number of steps past the dearest, so the far end can be reached.
 * Null when there is nothing to choose between.
 */
export function loungePriceScale(lounges: ShownLounge[]): { low: number; high: number; step: number } | null {
    const amounts = lounges.flatMap(l => (l.amount === null ? [] : [l.amount]));
    if (amounts.length === 0) return null;
    const low = Math.ceil(Math.min(...amounts));
    const span = Math.max(...amounts) - low;
    if (span <= 0) return null;
    const step = Math.max(1, Math.round(span / 100));
    return { low, high: low + step * Math.ceil(span / step), step };
}

/** The lounges the filters leave, in the order asked for. `lounges` come cheapest first. */
export function arrangeLounges(lounges: ShownLounge[], { sort, kinds = [], terminals, upTo }: LoungeFilters): ShownLounge[] {
    const kept = lounges.filter(({ lounge, amount }) =>
        (kinds.length === 0 || kinds.includes(lounge.kind))
        && (terminals.length === 0 || (lounge.terminal !== null && terminals.includes(lounge.terminal)))
        && (upTo === null || (amount !== null && amount <= upTo)));
    if (sort === 'price') return kept;
    // A stable sort, so each terminal's lounges stay cheapest first.
    return kept.sort((a, b) => {
        if (a.lounge.terminal === null || b.lounge.terminal === null) {
            return Number(a.lounge.terminal === null) - Number(b.lounge.terminal === null);
        }
        return byName(a.lounge.terminal, b.lounge.terminal);
    });
}
