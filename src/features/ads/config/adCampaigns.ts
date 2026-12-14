import { AD_SIZES, type AdSize } from './ad-sizes';
import { AD_CREATIVES } from './ad-creatives';

/**
 * Where each brand's banners come from: its affiliate campaigns.
 *
 *   AirangGo    Traveloka's Korean campaign, and nothing else. Every creative is Korean: api-v2
 *               serves the Korean campaign's alone (`market=KR`), never another campaign's in
 *               its place, and PARTNERIZE_SKIP_CREATIVES there removes any creative in it that is
 *               not in Korean.
 *   CheapestGo  several campaigns, rotated by weight: Traveloka (the visitor's own country's
 *               campaign, which api-v2 picks) and the Travelpayouts programmes we have joined.
 *
 * Each campaign: `id` (ours, and what the analytics events carry as the campaign id), the
 * `partner`, the language its creatives are in (`ko`, or `any`), the sizes it offers, a `weight`
 * for the rotation, and `enabled`. `provider` names the code that fetches its creatives
 * (providers/index.ts). Adding a campaign is an entry here, and a provider only when its
 * creatives come from somewhere new.
 *
 * No affiliate id, key or camref is kept here. Traveloka's camrefs and Partnerize keys are api-v2's
 * environment (TRAVELOKA_*CAMREF, PARTNERIZE_*); the Travelpayouts campaigns' tracked links are in
 * NEXT_PUBLIC_AD_CREATIVES (config/ad-creatives.ts), and such a campaign is on only once it has
 * one there.
 */
export type AdBrand = 'CheapestGo' | 'AirangGo';

export type AdProviderKey = 'traveloka' | 'traveloka-kr' | 'static';

export interface AdCampaign {
    id: string;
    partner: string;
    provider: AdProviderKey;
    /** The language of its creatives: `ko` for Korean only; `any` when the partner decides. */
    locale: 'ko' | 'any';
    sizes: readonly AdSize[];
    weight: number;
    enabled: boolean;
}

/** Traveloka's campaigns issue every IAB size; which ones a campaign really has, api-v2 says. */
const ALL_SIZES: readonly AdSize[] = AD_SIZES;

/** The sizes a NEXT_PUBLIC_AD_CREATIVES campaign has creatives in. */
const staticSizes = (id: string): AdSize[] => [...new Set((AD_CREATIVES[id] ?? []).map(c => c.size))];

export const AD_CAMPAIGNS: Record<AdBrand, readonly AdCampaign[]> = {
    AirangGo: [
        {
            id: 'traveloka-kr',
            partner: 'Traveloka',
            provider: 'traveloka-kr',
            locale: 'ko',
            sizes: ALL_SIZES,
            weight: 1,
            enabled: true,
        },
    ],
    CheapestGo: [
        {
            id: 'traveloka',
            partner: 'Traveloka',
            provider: 'traveloka',
            locale: 'any',
            sizes: ALL_SIZES,
            weight: 2,
            enabled: true,
        },
        {
            // TODO: Klook's banners from its Travelpayouts dashboard, in NEXT_PUBLIC_AD_CREATIVES.
            id: 'klook',
            partner: 'Klook',
            provider: 'static',
            locale: 'any',
            sizes: staticSizes('klook'),
            weight: 1,
            enabled: staticSizes('klook').length > 0,
        },
        {
            // TODO: Aviasales' banners from its Travelpayouts dashboard, in NEXT_PUBLIC_AD_CREATIVES.
            id: 'aviasales',
            partner: 'Aviasales',
            provider: 'static',
            locale: 'any',
            sizes: staticSizes('aviasales'),
            weight: 1,
            enabled: staticSizes('aviasales').length > 0,
        },
    ],
};

/**
 * A brand's campaigns, on or off. A brand with no list gets none: AirangGo must never be shown
 * CheapestGo's campaigns, so nothing falls back to another brand's list.
 */
export function campaignsFor(brand: string): readonly AdCampaign[] {
    return (AD_CAMPAIGNS as Record<string, readonly AdCampaign[] | undefined>)[brand] ?? [];
}

/** Whether any of a brand's campaigns that are on offers `size`. */
export function offersSize(campaigns: readonly AdCampaign[], size: AdSize): boolean {
    return campaigns.some(c => c.enabled && c.weight > 0 && c.sizes.includes(size));
}
