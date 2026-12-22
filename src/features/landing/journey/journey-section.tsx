import { connection } from 'next/server';

import { Journey } from './Journey';

/**
 * The Journey.
 *
 * It used to fetch a promoted "from" price per showcase city here, from api-v2's
 * `hotel_deals` rows. Nothing keeps those rows current, so the tiles no longer quote them.
 *
 * `connection()` stays so the landing page renders per request as it did, rather than
 * moving into `next build`'s prerender as a side effect of this change.
 */
export async function JourneySection() {
    await connection();

    return <Journey />;
}
