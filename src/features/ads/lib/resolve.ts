import type { AdSize } from '../config/ad-sizes';
import type { AdCampaign } from '../config/adCampaigns';
import type { AdCreative, BannerProvider } from '../providers/banner-provider';
import type { AdPage } from './ad-page';
import { campaignOrder } from './rotation';

export interface ResolvedAd {
    campaign: AdCampaign;
    creative: AdCreative;
}

/**
 * The creative a slot shows, and whose: the brand's campaigns in rotation order (lib/rotation.ts),
 * each asked in turn. One with no creative of the size, or whose fetch fails, gives way to the
 * next. Null when none has one: the slot then folds away or shows our own promo, as it is set to.
 *
 * Each campaign is taken on the page while it is being asked, and given back if it has nothing,
 * so a slot asking at the same moment tries another first. The winner stays taken: the banner gives
 * it back when it unmounts.
 */
export async function resolveAd({
    slot, size, locale, campaigns, providerFor, page, random,
}: {
    slot: string;
    size: AdSize;
    locale: string;
    campaigns: readonly AdCampaign[];
    providerFor: (campaign: AdCampaign) => BannerProvider;
    page: AdPage;
    random?: () => number;
}): Promise<ResolvedAd | null> {
    for (const campaign of campaignOrder(campaigns, size, page.campaignUse(), random)) {
        page.useCampaign(campaign.id);
        let creative: AdCreative | null = null;
        try {
            creative = await providerFor(campaign).getBanner(slot, size, locale, page.creatives());
        } catch {
            creative = null;
        }
        if (creative) return { campaign, creative };
        page.dropCampaign(campaign.id);
    }
    return null;
}
