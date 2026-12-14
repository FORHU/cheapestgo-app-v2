'use client';

import React, { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { cn } from '@/shared/lib/cn';
import { useBrandName } from '@/shared/components/BrandProvider';
import { dimensionsOf, sizeAt, type AdBreakpoint, type AdSize, type AdSizeMap } from '../config/ad-sizes';
import { adSlot, type AdSlotId } from '../config/adSlots';
import { campaignsFor, offersSize } from '../config/adCampaigns';
import { providerFor } from '../providers';
import { adPage } from '../lib/ad-page';
import { resolveAd, type ResolvedAd } from '../lib/resolve';
import { trackAd, type AdEvent } from '../lib/analytics';
import { useAdBreakpoint } from '../hooks/useAdBreakpoint';
import { useBelowFold, useNearViewport, useViewable } from '../hooks/useInView';
import { InHousePromo } from './in-house-promo';

/** Our own promo, in the analytics events. */
const IN_HOUSE = 'in-house';

type Outcome =
    | { size: AdSize; kind: 'loading' }
    | { size: AdSize; kind: 'ad'; ad: ResolvedAd }
    | { size: AdSize; kind: 'promo' }
    | { size: AdSize; kind: 'none' };

/** Per breakpoint: the CSS variables that give the slot its box. */
const VAR_KEY: Record<AdBreakpoint, string> = { mobile: 'm', tablet: 't', desktop: 'd' };

/**
 * An ad slot: a banner from one of the brand's campaigns (config/adCampaigns.ts), labelled "Ad"
 * ("광고"), or "Sponsored" among results.
 *
 * `slot` is one of config/adSlots.ts's ids, which gives its sizes, its fallback and whether it is on;
 * `sizes` overrides the sizes for this one placement. The size follows the breakpoint: a phone's
 * under 768px, a tablet's from 768px (the phone's unless the slot names one), a desktop's from
 * 1024px.
 *
 * Nothing moves when the banner arrives. The slot's box is drawn from the first paint, by CSS at
 * every breakpoint (its width, up to the column's, and the size's aspect ratio), before anything
 * is fetched; the creative fills it. A breakpoint where the slot shows nothing is hidden by CSS too.
 * Where the slot's own place moves after the first paint — under content that takes its height
 * only in the browser — `appearBelowFold` keeps the box out until that place is below the screen,
 * so the box never stands in the first screen only to be pushed out of it.
 *
 * Lazy: it asks for a banner only once it comes within 300px of the viewport. Then it takes its
 * place on the page (at most five banners on one: lib/ad-page.ts) and asks the campaigns in rotation
 * order (lib/resolve.ts). With no creative from any, it folds away or shows our own promo, as the
 * slot says.
 *
 * The creative is shown as issued, with a plain `<img>` (Next's optimiser would re-encode it and
 * stop an animated one, and programmes forbid altering their creatives), opening in a new tab as a
 * sponsored link. `ad_impression` and `ad_click` go to the dataLayer (lib/analytics.ts).
 */
export function AdBanner({ slot, sizes, className, position, appearBelowFold = false }: {
    slot: AdSlotId;
    sizes?: AdSizeMap;
    className?: string;
    /** For an in-feed slot: which of the page's banners in this slot it is (1, 2, …), for the analytics. */
    position?: number;
    /** Take up room only once the slot's place is below the screen (see above). */
    appearBelowFold?: boolean;
}) {
    const config = adSlot(slot);
    const brand = useBrandName();
    const locale = useLocale();
    const t = useTranslations('ads');
    const campaigns = campaignsFor(brand);
    const breakpoint = useAdBreakpoint();
    const ref = useRef<HTMLElement>(null);
    const marker = useRef<HTMLDivElement>(null);
    const placed = useBelowFold(marker, appearBelowFold);
    const near = useNearViewport(ref, placed);
    const [outcome, setOutcome] = useState<Outcome | null>(null);

    const map = sizes ?? config?.sizes;
    const fallback = config?.fallback;

    // Where the slot shows, and at what size: where it has a size, and something to fill it with —
    // a campaign of the brand's that offers the size, or our promo. Known on the server as well, so
    // the box the server draws is the box the browser keeps.
    const shown = useMemo(() => {
        const at = (bp: AdBreakpoint): AdSize | null => {
            const size = map ? sizeAt(map, bp) : null;
            if (!size) return null;
            return fallback === 'promo' || offersSize(campaigns, size) ? size : null;
        };
        return { mobile: at('mobile'), tablet: at('tablet'), desktop: at('desktop') };
    }, [map, fallback, campaigns]);
    const size = breakpoint ? shown[breakpoint] : null;

    useEffect(() => {
        if (!config || !size || !near) return;
        const token = Symbol(slot);
        if (!adPage.claim(token)) {
            setOutcome({ size, kind: 'none' });
            return;
        }
        let live = true;
        let held: ResolvedAd | null = null;
        setOutcome({ size, kind: 'loading' });
        void resolveAd({ slot, size, locale, campaigns, providerFor, page: adPage }).then(ad => {
            if (!live) {
                if (ad) adPage.dropCampaign(ad.campaign.id);
                return;
            }
            if (ad) {
                held = ad;
                adPage.showCreative(ad.creative.href);
                setOutcome({ size, kind: 'ad', ad });
            } else {
                setOutcome({ size, kind: config.fallback === 'promo' ? 'promo' : 'none' });
            }
        });
        return () => {
            live = false;
            adPage.release(token);
            if (held) {
                adPage.dropCampaign(held.campaign.id);
                adPage.hideCreative(held.creative.href);
            }
        };
    }, [config, size, near, slot, locale, campaigns]);

    // What this slot shows now; an outcome for another size (before a resize) is not it.
    const now = outcome && outcome.size === size ? outcome : null;
    const event: AdEvent | null = now?.kind === 'ad'
        ? { slot, brand, campaign: now.ad.campaign.id, partner: now.ad.campaign.partner, size: now.size, creative: now.ad.creative.creativeId, position }
        : now?.kind === 'promo'
            ? { slot, brand, campaign: IN_HOUSE, partner: brand, size: now.size, creative: 'deals', position }
            : null;
    useViewable(ref, event ? `${event.campaign}:${event.creative}:${event.size}` : null, () => {
        if (event) trackAd('ad_impression', event);
    });

    if (!config || !map) return null;
    if (!shown.mobile && !shown.tablet && !shown.desktop) return null;
    if (now?.kind === 'none') return null;
    if (!placed) return <div ref={marker} aria-hidden data-ad-pending={slot} />;

    const box: Record<string, string> = {};
    for (const bp of ['mobile', 'tablet', 'desktop'] as const) {
        const s = shown[bp];
        if (!s) continue;
        const { width, height } = dimensionsOf(s);
        box[`--ad-w-${VAR_KEY[bp]}`] = `${width}px`;
        box[`--ad-r-${VAR_KEY[bp]}`] = `${width} / ${height}`;
    }

    return (
        <aside
            ref={ref}
            aria-label={t('region')}
            data-ad-slot={slot}
            className={cn(
                'flex w-full flex-col items-center gap-1',
                !shown.mobile && 'max-md:hidden',
                !shown.tablet && 'md:max-lg:hidden',
                !shown.desktop && 'lg:hidden',
                className,
            )}
        >
            <span className="text-[10px] font-medium uppercase tracking-wide opacity-60">
                {config.label === 'sponsored' ? t('sponsored') : t('label')}
            </span>
            <div
                data-ad-box=""
                className={cn(
                    'relative w-full overflow-hidden',
                    'max-w-(--ad-w-m) aspect-(--ad-r-m) md:max-w-(--ad-w-t) md:aspect-(--ad-r-t) lg:max-w-(--ad-w-d) lg:aspect-(--ad-r-d)',
                    now?.kind !== 'ad' && now?.kind !== 'promo' && 'rounded-sm bg-current/5',
                )}
                style={box as CSSProperties}
            >
                {now?.kind === 'ad' && (
                    <a
                        href={now.ad.creative.href}
                        target="_blank"
                        rel="sponsored noopener"
                        className="block h-full w-full"
                        onClick={() => { if (event) trackAd('ad_click', event); }}
                    >
                        {/* eslint-disable-next-line @next/next/no-img-element -- a partner creative is shown as issued: the optimiser would re-encode it, and an animated one would stop */}
                        <img
                            src={now.ad.creative.image.src}
                            width={now.ad.creative.image.width}
                            height={now.ad.creative.image.height}
                            alt={now.ad.creative.image.alt}
                            className="block h-full w-full"
                        />
                        <span className="sr-only">{t('opensNewTab')}</span>
                    </a>
                )}
                {now?.kind === 'promo' && (
                    <InHousePromo size={now.size} onClick={() => { if (event) trackAd('ad_click', event); }} />
                )}
            </div>
        </aside>
    );
}
