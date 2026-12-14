'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { cn } from '@/shared/lib/cn';
import { BRAND } from '@/shared/lib/palette';
import { useBrandWordmark } from '@/shared/components/BrandProvider';
import { dimensionsOf, type AdSize } from '../config/ad-sizes';

/**
 * Our own deals, in a slot no campaign filled (a slot whose `fallback` is `promo`). It fills the
 * space the slot reserved, at the slot's size: on one line in a strip (320×50, 320×100, 728×90),
 * stacked in a box (300×250 and up). It opens the deals page in the same tab, as any link of ours.
 *
 * On the landing page's dark canvas, with the wordmark's accented "Go", so it reads as the brand's
 * own and not as a partner's creative or as one of the page's buttons.
 */
export function InHousePromo({ size, onClick }: { size: AdSize; onClick?: () => void }) {
    const t = useTranslations('ads.promo');
    const { head, tail } = useBrandWordmark();
    const strip = dimensionsOf(size).height <= 100;

    return (
        <Link
            href="/deals"
            onClick={onClick}
            className={cn(
                'flex h-full w-full overflow-hidden text-white no-underline',
                strip ? 'items-center justify-between gap-3 px-4' : 'flex-col items-center justify-center gap-2 px-5 text-center',
            )}
            style={{ background: BRAND.canvas, boxShadow: `inset 0 0 0 1px ${BRAND.glassBorder}` }}
        >
            <span className={cn('min-w-0', strip ? 'flex items-baseline gap-2' : 'flex flex-col items-center gap-1')}>
                <span className="shrink-0 text-sm font-bold tracking-tight">
                    {head}<span style={{ color: BRAND.glow }}>{tail}</span>
                </span>
                <span className={cn('truncate text-white/80', strip ? 'text-xs' : 'text-base font-semibold text-white')}>
                    {t('title')}
                </span>
            </span>
            <span className="shrink-0 text-xs font-semibold" style={{ color: BRAND.accent }}>
                {t('cta')} →
            </span>
        </Link>
    );
}
