import type { AdSize } from '../config/ad-sizes';
import type { AdCampaign } from '../config/adCampaigns';

/**
 * The order a slot tries its brand's campaigns in. The first that has a creative shows; the rest
 * are the fallback chain.
 *
 *   - Only campaigns that are on, weigh something, and offer the slot's size.
 *   - The ones the page shows least come first, so no campaign is shown twice while another is
 *     there to show.
 *   - Among those shown as often, a draw weighted by `weight`: a campaign of weight 2 leads twice as
 *     often as one of weight 1 (Efraimidis–Spirakis: each draws u^(1/w), highest first).
 *
 * `random` is for tests.
 */
export function campaignOrder(
    campaigns: readonly AdCampaign[],
    size: AdSize,
    onPage: ReadonlyMap<string, number> = new Map(),
    random: () => number = Math.random,
): AdCampaign[] {
    return campaigns
        .filter(c => c.enabled && c.weight > 0 && c.sizes.includes(size))
        .map(c => ({ c, use: onPage.get(c.id) ?? 0, key: random() ** (1 / c.weight) }))
        .sort((a, b) => a.use - b.use || b.key - a.key)
        .map(({ c }) => c);
}
