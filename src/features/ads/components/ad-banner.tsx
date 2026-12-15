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

/**
 * What the slot settled on, for `size`, the slot's own size at the breakpoint it was asked at. An
 * ad's `fill` is the size of the creative it found: `size`, or the slot's stand-in.
 */
type Outcome =
    | { size: AdSize; kind: 'loading' }
    | { size: AdSize; kind: 'ad'; ad: ResolvedAd; fill: AdSize }
    | { size: AdSize; kind: 'promo' }
    | { size: AdSize; kind: 'none' };

/** Gives the page back the campaign and creative a slot holds, once: the ref is emptied as it goes. */
function giveBack(held: { current: ResolvedAd | null }) {
    const ad = held.current;
    if (!ad) return;
    held.current = null;
    adPage.dropCampaign(ad.campaign.id);
    adPage.hideCreative(ad.creative.href);
}

/** Per breakpoint: the CSS variables that give the slot its box. */
const VAR_KEY: Record<AdBreakpoint, string> = { mobile: 'm', tablet: 't', desktop: 'd' };

/**
 * An ad slot: a banner from one of the brand's campaigns (config/adCampaigns.ts), labelled "Ad"
 * ("광고"), or "Sponsored" among results.
 *
 * `slot` is one of config/adSlots.ts's ids, which gives its sizes, its stand-in size, its fallback
 * and whether it is on; `sizes` overrides the sizes for this one placement. The size follows the
 * breakpoint: a phone's under 768px, a tablet's from 768px (the phone's unless the slot names one),
 * a desktop's from 1024px.
 *
 * The slot's box is drawn from the first paint, by CSS at every breakpoint (its width, up to the
 * column's, and the size's aspect ratio), before anything is fetched; the creative fills it, and
 * nothing moves. A breakpoint where the slot shows nothing is hidden by CSS too. The one exception
 * is the stand-in: when no campaign has a creative of the slot's own size and one of its stand-in
 * size shows instead (a 300×250 where a desktop asked for a 728×90), the box takes the stand-in's
 * size as it arrives. That is decided before the slot is in view (see Lazy, below), so the change
 * happens below the screen unless the reader scrolls faster than the banner loads.
 * Where the slot's own place moves after the first paint — under content that takes its height
 * only in the browser — `appearBelowFold` keeps the box out until that place is below the screen,
 * so the box never stands in the first screen only to be pushed out of it.
 *
 * Lazy: it asks for a banner only once it comes within 300px of the viewport. Then it takes its
 * place on the page (at most five banners on one: lib/ad-page.ts) and asks the campaigns in rotation
 * order (lib/resolve.ts), for its own size and then, with none of that, for its stand-in size. With
 * no creative of either from any, it folds away or shows our own promo, as the slot says.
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
    /** The ad this slot holds its campaign and creative for on the page, until it gives them back. */
    const held = useRef<ResolvedAd | null>(null);

    const map = sizes ?? config?.sizes;
    const alternate = config?.alternate;
    const fallback = config?.fallback;

    // Where the slot shows, and at what size: where it has a size, and something to fill it with —
    // a campaign of the brand's that offers the size, or our promo; failing both, its stand-in size,
    // when a campaign offers that. Known on the server as well, so the box the server draws is the
    // box the browser keeps. `standIn` is the size to ask for next where the first comes back empty.
    const { shown, standIn } = useMemo(() => {
        const offered = (size: AdSize | null) => (size && offersSize(campaigns, size) ? size : null);
        const at = (bp: AdBreakpoint) => {
            const own = map ? sizeAt(map, bp) : null;
            const second = offered(alternate ? sizeAt(alternate, bp) : null);
            const first = own && (fallback === 'promo' || offersSize(campaigns, own)) ? own : second;
            return { first, second: second !== first ? second : null };
        };
        const [mobile, tablet, desktop] = (['mobile', 'tablet', 'desktop'] as const).map(at);
        return {
            shown:   { mobile: mobile.first, tablet: tablet.first, desktop: desktop.first },
            standIn: { mobile: mobile.second, tablet: tablet.second, desktop: desktop.second },
        };
    }, [map, alternate, fallback, campaigns]);
    const size = breakpoint ? shown[breakpoint] : null;
    const second = breakpoint ? standIn[breakpoint] : null;

    useEffect(() => {
        if (!config || !size || !near) return;
        const token = Symbol(slot);
        if (!adPage.claim(token)) {
            setOutcome({ size, kind: 'none' });
            return;
        }
        let live = true;
        setOutcome({ size, kind: 'loading' });
        const ask = (s: AdSize) => resolveAd({ slot, size: s, locale, campaigns, providerFor, page: adPage });
        void ask(size)
            .then(async ad => (ad || !second || !live ? { ad, fill: size } : { ad: await ask(second), fill: second }))
            .then(({ ad, fill }) => {
                if (!live) {
                    if (ad) adPage.dropCampaign(ad.campaign.id);
                    return;
                }
                if (ad) {
                    held.current = ad;
                    adPage.showCreative(ad.creative.href);
                    setOutcome({ size, kind: 'ad', ad, fill });
                } else {
                    setOutcome({ size, kind: config.fallback === 'promo' ? 'promo' : 'none' });
                }
            });
        return () => {
            live = false;
            adPage.release(token);
            giveBack(held);
        };
    }, [config, size, second, near, slot, locale, campaigns]);

    /**
     * The creative's image did not show: an ad blocker refused it or hid it (EasyList blocks prf.hn,
     * and hides an image in a Partnerize link), or its link is broken. The slot then does what it
     * does with no creative, our promo or nothing, rather than stand empty under its label, and
     * counts no impression for it. It does not try to get past the blocker.
     */
    function imageFailed() {
        giveBack(held);
        setOutcome(o => (o?.kind === 'ad' ? { size: o.size, kind: config?.fallback === 'promo' ? 'promo' : 'none' } : o));
    }

    // What this slot shows now; an outcome for another size (before a resize) is not it.
    const now = outcome && outcome.size === size ? outcome : null;
    const event: AdEvent | null = now?.kind === 'ad'
        ? { slot, brand, campaign: now.ad.campaign.id, partner: now.ad.campaign.partner, size: now.fill, creative: now.ad.creative.creativeId, position }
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

    // The box at each breakpoint: the slot's size there, but the stand-in's where one is showing now.
    const drawn = now?.kind === 'ad' && breakpoint ? { ...shown, [breakpoint]: now.fill } : shown;
    const box: Record<string, string> = {};
    for (const bp of ['mobile', 'tablet', 'desktop'] as const) {
        const s = drawn[bp];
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
                            onError={imageFailed}
                            onLoad={e => { if (getComputedStyle(e.currentTarget).display === 'none') imageFailed(); }}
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
