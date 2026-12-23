import { http } from '@/shared/lib/http';
import type { LoungeKind } from '@/features/referrals/api/lounges.api';

/**
 * api-v2's lounge log (GET /admin/lounges/log, lib/lounges/fetchLog.ts): every fetch from the lounge
 * provider in the last 15 minutes, answered or failed, with what it kept and what it dropped and why.
 */

export type DropReason = 'unreadable' | 'unknown_kind' | 'no_id' | 'no_name' | 'bad_link' | 'duplicate';

export interface DroppedOffer {
    id: string | null;
    name: string | null;
    reason: DropReason;
    detail: string | null;
}

export interface LoggedLounge {
    id: string;
    name: string;
    kind: LoungeKind;
    terminal: string | null;
    price: { amount: number; currency: string } | null;
}

export interface LoungeFetch {
    id: string;
    at: string;
    airport: string;
    city: string | null;
    partner: 'loungepair';
    mode: 'live' | 'mock';
    outcome: 'answered' | 'failed';
    ms: number;
    error: string | null;
    lounges: LoggedLounge[];
    dropped: DroppedOffer[];
}

export interface LoungeLogAnswer {
    provider: { setting: 'off' | 'mock' | 'loungepair'; configured: boolean; pausedUntil: string | null };
    /** False when api-v2 could not read Redis. */
    available: boolean;
    keptMinutes: number;
    /** Newest first. */
    fetches: LoungeFetch[];
}

export const adminLoungesApi = {
    log: () => http.get<LoungeLogAnswer>('/admin/lounges/log'),
};
