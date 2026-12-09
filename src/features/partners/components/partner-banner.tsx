'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import { cn } from '@/shared/lib/cn';
import type { BannerSlot, PartnerBanner as Banner } from '../api/banner.api';
import { PARTNER_IMAGES, bannerFor, type PartnerBannerEntry } from '../config/banners';
import { usePartnerBanner } from '../hooks/usePartnerBanner';

const isHttps = (url: string) => {
    try {
        return new URL(url).protocol === 'https:';
    } catch {
        return false;
    }
};

/**
 * A partner's banner, labelled Sponsored, opening in a new tab as a sponsored link. The creative is
 * shown exactly as issued, with a plain `<img>`: Next's optimiser would re-encode it and stop an
 * animated one, and programmes forbid altering their creatives. Its own width and height reserve
 * its space; on a narrow screen it scales down to fit.
 *
 * Renders nothing without a banner, for a link that is not https, or for an image that is neither
 * https (as api-v2 serves Traveloka's) nor one of ours in public/images/partners/.
 */
export function PartnerBannerView({ banner, className }: { banner: Banner | null; className?: string }) {
    const t = useTranslations('partners');
    if (!banner || !isHttps(banner.href)) return null;
    if (!isHttps(banner.image.src) && !banner.image.src.startsWith(PARTNER_IMAGES)) return null;

    return (
        <aside aria-label={t('bannerRegion')} className={cn('flex w-full flex-col items-center gap-1', className)}>
            <span className="text-[10px] font-medium uppercase tracking-wide opacity-60">{t('bannerLabel')}</span>
            <a href={banner.href} target="_blank" rel="sponsored noopener" className="block max-w-full">
                {/* eslint-disable-next-line @next/next/no-img-element -- a partner creative is shown as issued: the optimiser would re-encode it, and an animated one would stop */}
                <img
                    src={banner.image.src}
                    width={banner.image.width}
                    height={banner.image.height}
                    alt={banner.image.alt}
                    loading="lazy"
                    className="h-auto max-w-full"
                />
            </a>
        </aside>
    );
}

/**
 * The banner a page slot shows this visitor. First the Traveloka banner api-v2 has for their
 * campaign (it picks by country: api/banner.api.ts); when it has none, or the call fails, the first
 * banner in the app's own list that names the slot (config/banners.ts: Travelpayouts programmes
 * and the like). Nothing shows until api-v2 has answered, so one banner never swaps for another
 * in front of the reader, and nothing at all while neither has one.
 *
 * `banners` is for tests; pages leave it out and get `PARTNER_BANNERS`.
 */
export function PartnerBanner({ slot, banners, className }: {
    slot: BannerSlot;
    banners?: readonly PartnerBannerEntry[];
    className?: string;
}) {
    const { banner: traveloka, settled } = usePartnerBanner(slot);
    if (!settled) return null;
    const listed = bannerFor(slot, banners);
    const banner = traveloka ?? (listed ? { href: listed.href, image: listed.image } : null);
    return <PartnerBannerView banner={banner} className={className} />;
}
