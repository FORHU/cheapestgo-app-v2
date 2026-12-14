import type { AdSize } from '../config/ad-sizes';

/**
 * The ad events, pushed to `window.dataLayer` for whatever tag manager the site loads (Google Tag
 * Manager reads it as is). With none loaded the array simply fills and is dropped with the page.
 *
 *   ad_impression  a banner at least half in view for a second (the IAB's viewable impression),
 *                  once per creative per slot
 *   ad_click       a click on it
 *
 * Every event names the slot, the brand, the campaign (config/adCampaigns.ts id; `in-house` for our
 * own promo), the partner, the size and the creative.
 */
export type AdEventName = 'ad_impression' | 'ad_click';

export interface AdEvent {
    slot: string;
    brand: string;
    campaign: string;
    partner: string;
    size: AdSize;
    creative: string;
    /** For an in-feed slot, which of the page's banners in that slot it is (1, 2, …). */
    position?: number;
}

declare global {
    interface Window {
        dataLayer?: unknown[];
    }
}

export function trackAd(name: AdEventName, e: AdEvent): void {
    if (typeof window === 'undefined') return;
    window.dataLayer ??= [];
    window.dataLayer.push({
        event: name,
        ad_slot: e.slot,
        ad_brand: e.brand,
        ad_campaign_id: e.campaign,
        ad_partner: e.partner,
        ad_size: e.size,
        ad_creative_id: e.creative,
        ...(e.position !== undefined ? { ad_position: e.position } : {}),
    });
}

/** How long a banner must stay at least half in view to count as seen. */
export const VIEWABLE_MS = 1000;
export const VIEWABLE_SHARE = 0.5;
