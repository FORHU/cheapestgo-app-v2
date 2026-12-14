import { http } from '@/shared/lib/http';
import type { AdSize } from '../config/ad-sizes';
import { cachedBanners } from './cache';
import { firstNotShown, showable, type AdCreative, type BannerProvider } from './banner-provider';

/**
 * GET /api/v2/recommendations/banner?size=…[&market=KR]: Traveloka's banners of one size. These
 * types mirror api-v2 src/lib/recommendations/banners.ts (SizedBannerResponse); keep the two in step.
 *
 * api-v2 holds everything that identifies us: the campaigns' camrefs and the Partnerize keys. It
 * reads the creatives from Partnerize, keeps them a few hours, and answers with those of exactly
 * the size asked, newest first. Without `market` the visitor's country picks the campaign; with it,
 * that campaign alone, or nothing while its camref is unset.
 */
export interface SizedBannerResponse {
    banners: Array<{
        href: string;
        image: { src: string; width: number; height: number; alt: string };
        creative: string;
    }>;
    market: { country: string | null; traveloka: string | null };
}

export function fetchSizedBanners(size: AdSize, market?: 'KR'): Promise<SizedBannerResponse> {
    const query = new URLSearchParams({ size });
    if (market) query.set('market', market);
    return http.get<SizedBannerResponse>(`/recommendations/banner?${query}`);
}

/**
 * Traveloka, through api-v2. `market` names a campaign to use whoever the visitor is: AirangGo's
 * `KR`, its Korean campaign, whose creatives are Korean. Left out, the visitor's own country's
 * campaign (CheapestGo). The page's language does not change what Traveloka issued, so `locale` is
 * not asked for.
 */
export function travelokaProvider(market?: 'KR'): BannerProvider {
    return {
        async getBanner(_slot, size, _locale, avoid) {
            const answer = await cachedBanners(`traveloka:${market ?? 'visitor'}:${size}`, () => fetchSizedBanners(size, market));
            const creatives: AdCreative[] = (answer.banners ?? [])
                .map(b => ({ href: b.href, image: b.image, creativeId: b.creative }))
                .filter(c => showable(c));
            return firstNotShown(creatives, avoid);
        },
    };
}
