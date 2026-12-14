import { MAX_ADS_PER_PAGE } from '../config/adSlots';

/**
 * What the banners on the page now have between them: how many are showing (or loading), which
 * campaigns they show, and which creatives. One page shows at a time, so this is one store for the
 * app; a banner claims its place as it comes into view and gives it back when it unmounts, so
 * leaving a page empties it.
 *
 *   - No more than MAX_ADS_PER_PAGE banners: the sixth to come into view is refused and folds away.
 *   - The rotation reads `campaignUse()` so a campaign is not shown twice while another is there to
 *     show (lib/rotation.ts). A banner takes its campaign as it starts to fetch from it, not once it
 *     has a creative, so two slots that ask at once do not both pick the same one.
 *   - `creatives()` lets a second slot of a size show another creative of the same campaign.
 */
export class AdPage {
    private readonly placed = new Set<symbol>();
    private readonly campaigns = new Map<string, number>();
    private readonly hrefs = new Map<string, number>();

    constructor(private readonly max: number = MAX_ADS_PER_PAGE) {}

    /** Takes a place for a banner; false when the page already has its most. Asking again with the same token is allowed. */
    claim(token: symbol): boolean {
        if (this.placed.has(token)) return true;
        if (this.placed.size >= this.max) return false;
        this.placed.add(token);
        return true;
    }

    release(token: symbol): void {
        this.placed.delete(token);
    }

    useCampaign(id: string): void {
        this.campaigns.set(id, (this.campaigns.get(id) ?? 0) + 1);
    }

    dropCampaign(id: string): void {
        bump(this.campaigns, id, -1);
    }

    showCreative(href: string): void {
        this.hrefs.set(href, (this.hrefs.get(href) ?? 0) + 1);
    }

    hideCreative(href: string): void {
        bump(this.hrefs, href, -1);
    }

    campaignUse(): ReadonlyMap<string, number> {
        return this.campaigns;
    }

    creatives(): ReadonlySet<string> {
        return new Set(this.hrefs.keys());
    }

    get count(): number {
        return this.placed.size;
    }
}

function bump(map: Map<string, number>, key: string, by: number): void {
    const n = (map.get(key) ?? 0) + by;
    if (n > 0) map.set(key, n);
    else map.delete(key);
}

export const adPage = new AdPage();
