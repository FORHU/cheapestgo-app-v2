type Query = Record<string, string | string[] | undefined>;

const one = (v: string | string[] | undefined) => (typeof v === 'string' ? v.trim() : undefined);

/** Our tee times' ids are UUIDs; a partner's are `dm-` and the partner's own id (api-v2 golfTeeTimes.service). */
const TEE_TIME_ID = /^(?:[0-9a-f-]{36}|dm-[A-Za-z0-9_-]{1,64})$/i;

/**
 * The tee time picked, read from the course page's address so the picker opens on it: a shared link,
 * or a visitor coming back from signing in. Only shapes are checked here; api-v2 decides the rest.
 */
export function teeTimeSelection(query: Query): { date?: string; players?: number; time?: string } {
    const date = one(query.date);
    const players = Number(one(query.players));
    const time = one(query.time);
    return {
        date:    date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : undefined,
        players: Number.isInteger(players) && players >= 1 && players <= 4 ? players : undefined,
        time:    time && TEE_TIME_ID.test(time) ? time : undefined,
    };
}
