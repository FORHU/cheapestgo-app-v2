import type { ReferralPlacement } from './partners';

/**
 * Deemples, the golf tee-time partner. It credits a booking to us by the utm tags on the visit
 * (`utm_source=cheapestgo`, `utm_medium=referral`, and `utm_content` for where on our pages the
 * link was clicked), so every link to it must leave with them. The redirect page (`/go/deemples`)
 * is the only way out to Deemples, and it is where the tags are added (partner-redirect.tsx). Any
 * utm tags already on the link are replaced, so the visit is credited to us alone.
 */
export function withDeemplesTags(link: string, placement?: ReferralPlacement): string {
    const url = new URL(link);
    for (const key of [...url.searchParams.keys()]) {
        if (key.toLowerCase().startsWith('utm_')) url.searchParams.delete(key);
    }
    url.searchParams.set('utm_source', 'cheapestgo');
    url.searchParams.set('utm_medium', 'referral');
    if (placement) url.searchParams.set('utm_content', placement);
    return url.toString();
}
