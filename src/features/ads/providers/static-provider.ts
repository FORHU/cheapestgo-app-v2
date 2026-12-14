import { AD_CREATIVES, PARTNER_IMAGES, type StaticCreative } from '../config/ad-creatives';
import { dimensionsOf } from '../config/ad-sizes';
import { firstNotShown, showable, type AdCreative, type BannerProvider } from './banner-provider';

/**
 * A campaign whose creatives are set in NEXT_PUBLIC_AD_CREATIVES (config/ad-creatives.ts): the
 * Travelpayouts programmes, which have no banner API. Nothing is fetched. A creative in the page's
 * language comes first, then one that names no language, then the rest.
 */
export function staticProvider(campaignId: string, creatives: readonly StaticCreative[] = AD_CREATIVES[campaignId] ?? []): BannerProvider {
    return {
        async getBanner(_slot, size, locale, avoid) {
            const lang = locale.slice(0, 2).toLowerCase();
            const rank = (c: StaticCreative) => (c.locale?.slice(0, 2).toLowerCase() === lang ? 0 : c.locale ? 2 : 1);
            const ofSize: AdCreative[] = creatives
                .filter(c => c.size === size)
                .sort((a, b) => rank(a) - rank(b))
                .map(c => ({
                    href: c.href,
                    image: { src: c.image, ...dimensionsOf(c.size), alt: c.alt },
                    creativeId: c.id ?? `${campaignId}-${c.size}`,
                }))
                .filter(c => showable(c, PARTNER_IMAGES));
            return firstNotShown(ofSize, avoid);
        },
    };
}
