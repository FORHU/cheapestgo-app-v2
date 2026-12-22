import { canonicalBrandName } from '@/shared/lib/brand';
import type { ReferralFlightsQuery } from '../api/referral-flights.api';

/**
 * LoungePair, the airport lounge partner. It credits a pass to the brand whose `ref` tag the visit
 * carried (a first-party cookie, last click, no time window), so every link to it must leave with
 * the tag. The redirect page (`/go/loungepair`) is the only way out to LoungePair, and it is where
 * the tag is added (partner-redirect.tsx).
 *
 * The tag follows the deployment's brand, as api-v2's bookings do, not the brand preview.
 */
export function loungePairRef(brandName: string | null | undefined): 'cheapestgo' | 'airango' {
    return canonicalBrandName(brandName) === 'AirangGo' ? 'airango' : 'cheapestgo';
}

/** The LoungePair link with the brand's tag, in place of any other. */
export function withLoungePairRef(link: string, brandName: string | null | undefined): string {
    const url = new URL(link);
    url.searchParams.set('ref', loungePairRef(brandName));
    return url.toString();
}

/**
 * Which part of the trip an airport's offers are for: flying out, landing, or flying home. No page
 * asks about landing since the section under the flight results was removed (2026-12-22), but
 * api-v2 still answers for it.
 */
export type LoungeLeg = 'outbound' | 'arrival' | 'return';

export interface LoungeAirport {
    code: string;
    leg: LoungeLeg;
}

/**
 * The airports the searched trip leaves from, in order: the origin, and on a round trip the
 * destination, which the return leaves from. A connection airport depends on the flight chosen,
 * which the search does not know, so none is included. No search, no airports.
 */
export function loungeAirports(
    query: Pick<ReferralFlightsQuery, 'origin' | 'destination' | 'returnDate'> | null,
): LoungeAirport[] {
    if (!query) return [];
    const airports: LoungeAirport[] = [{ code: query.origin, leg: 'outbound' }];
    if (query.returnDate && query.destination !== query.origin) airports.push({ code: query.destination, leg: 'return' });
    return airports;
}
