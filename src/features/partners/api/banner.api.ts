import { http } from '@/shared/lib/http';
import type { BannerSlot } from '../config/banners';

export type { BannerSlot };

/**
 * GET /api/v2/recommendations/banner?slot=… — the Traveloka banner a page slot shows this visitor.
 * These types mirror api-v2 `src/lib/recommendations/banners.ts`; keep the two in step.
 *
 * api-v2 picks the banner by the visitor's country (Cloudflare's CF-IPCountry), the same way it
 * picks the Traveloka campaign behind the strip's cards and the price comparison's links, so a
 * banner is always the visitor's own campaign's. Banners are set in api-v2's env (TRAVELOKA_BANNER_* variables), not here.
 */

export interface PartnerBanner {
    /** The creative's click link, as Partnerize issued it. */
    href: string;
    /** The creative's image as issued, and its own size. */
    image: { src: string; width: number; height: number; alt: string };
}

export interface PartnerBannerResponse {
    banner: PartnerBanner | null;
    market: { country: string | null; traveloka: string | null };
}

export function fetchPartnerBanner(slot: BannerSlot): Promise<PartnerBannerResponse> {
    return http.get<PartnerBannerResponse>(`/recommendations/banner?${new URLSearchParams({ slot })}`);
}
