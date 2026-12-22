import { BedDouble, Sofa, Sparkles, Ticket, UtensilsCrossed, type LucideIcon } from 'lucide-react';
import { LOUNGE_KINDS, type Lounge, type LoungeKind } from '../api/lounges.api';

/** What stands where an offer's photo would be, when LoungePair has none. */
export const KIND_ICONS: Record<LoungeKind, LucideIcon> = {
    lounge: Sofa,
    spa: Sparkles,
    sleep: BedDouble,
    dining: UtensilsCrossed,
    activity: Ticket,
};

/**
 * A row per kind, in LOUNGE_KINDS order (lounges first), each keeping the order it was given, and
 * none for a kind with nothing in it.
 */
export function byKind<T>(items: T[], kindOf: (item: T) => LoungeKind): { kind: LoungeKind; items: T[] }[] {
    return LOUNGE_KINDS
        .map(kind => ({ kind, items: items.filter(item => kindOf(item) === kind) }))
        .filter(row => row.items.length > 0);
}

/** Whether any of them is not a lounge: then the section is "Airport lounges and more". */
export const hasOtherKinds = (lounges: Lounge[]): boolean => lounges.some(l => l.kind !== 'lounge');
