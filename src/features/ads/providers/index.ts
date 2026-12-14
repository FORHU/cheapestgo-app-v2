import type { AdCampaign } from '../config/adCampaigns';
import type { BannerProvider } from './banner-provider';
import { staticProvider } from './static-provider';
import { travelokaProvider } from './traveloka-provider';

const traveloka = travelokaProvider();
const travelokaKorea = travelokaProvider('KR');
const statics = new Map<string, BannerProvider>();

/** The provider that fetches a campaign's creatives. A new campaign source adds its case here. */
export function providerFor(campaign: AdCampaign): BannerProvider {
    switch (campaign.provider) {
        case 'traveloka':    return traveloka;
        case 'traveloka-kr': return travelokaKorea;
        case 'static': {
            let p = statics.get(campaign.id);
            if (!p) statics.set(campaign.id, (p = staticProvider(campaign.id)));
            return p;
        }
    }
}

export type { AdCreative, BannerProvider } from './banner-provider';
