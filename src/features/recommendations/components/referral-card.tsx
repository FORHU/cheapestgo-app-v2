'use client';

import React from 'react';
import Image from 'next/image';
import { useTranslations } from 'next-intl';
import { ArrowUpRight, ImageIcon } from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import { RouteLine } from '@/features/flights/components/flight-card-parts';

/**
 * 'theme' follows the site's light or dark theme. 'light' stays white for a canvas that is dark
 * whatever the theme, such as the landing page.
 */
export type CardTone = 'theme' | 'light';

const BUTTON = 'inline-flex w-full items-center justify-center gap-1.5 rounded-full px-3 py-2 text-[13px] font-semibold transition-colors sm:text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2';
/** Our own fare or stay: the site's blue. */
export const OWN_CARD_ACTION = cn(BUTTON, 'bg-blue-600 text-white hover:bg-blue-700 focus-visible:outline-blue-600');
/** A partner's referral link: cyan, its label dark to stay readable on it. */
const PARTNER_CARD_ACTION = cn(BUTTON, 'bg-cyan-400 text-slate-950 hover:bg-cyan-300 focus-visible:outline-cyan-500');

/** A partner's referral link as a card's button: leaves the site in a new tab, marked sponsored. */
export function PartnerCardLink({ url, sponsored, children }: { url: string; sponsored: boolean; children: React.ReactNode }) {
    const t = useTranslations('recommendations');
    return (
        <a href={url} target="_blank" rel={sponsored ? 'sponsored noopener' : 'noopener'} className={PARTNER_CARD_ACTION}>
            {children}
            <ArrowUpRight aria-hidden className="h-4 w-4 shrink-0" />
            <span className="sr-only"> {t('opensNewTab')}</span>
        </a>
    );
}

/**
 * One offer as a card: the destination's photo (or a placeholder), a "Sponsored" pill on a
 * partner's, the price with a "Cheapest" badge on the cheapest, who sells it, the route or stay, a
 * line of detail, and its button. The photo is decorative: the card's text says where it goes.
 *
 * Hovered, it does what the flight results' card does (flight-card.tsx): its shadow lifts, its
 * picture grows a little, and the plane flies from one end of the route to the other.
 */
export function ReferralCard({
    imageSrc, sponsored, cheapest, price, subPrice, brand, route, detail, action, tone = 'theme', className,
}: {
    imageSrc: string | null;
    sponsored: boolean;
    cheapest: boolean;
    price: string;
    subPrice?: string | null;
    brand: string;
    /** A flight's two ends, or the name of a stay. */
    route: { from: string; to: string } | string;
    detail?: string | null;
    action: React.ReactNode;
    tone?: CardTone;
    /** The card's place in its list, such as its width in a row that scrolls. */
    className?: string;
}) {
    const t = useTranslations('recommendations');
    const themed = tone === 'theme';
    return (
        // relative: the button's screen-reader text is absolutely placed; positioned against the
        // card, it stays inside a row's scroller instead of widening the page past it.
        <li className={cn('group relative min-w-0', className)}>
            <div
                className={cn(
                    'flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition-shadow duration-150 group-hover:shadow-lg',
                    themed && 'dark:border-white/10 dark:bg-slate-900 dark:group-hover:shadow-black/40',
                )}
            >
                <div className={cn('relative aspect-[16/10] overflow-hidden bg-slate-100', themed && 'dark:bg-white/5')}>
                    {imageSrc ? (
                        <Image
                            src={imageSrc}
                            alt=""
                            fill
                            sizes="(min-width: 1024px) 270px, 50vw"
                            className="object-cover transition-transform duration-500 group-hover:scale-[1.04]"
                        />
                    ) : (
                        <div className={cn('flex h-full items-center justify-center text-slate-400', themed && 'dark:text-white/30')}>
                            <ImageIcon aria-hidden className="h-8 w-8" />
                        </div>
                    )}
                    {sponsored && (
                        <span className="absolute left-2 top-2 rounded-full bg-black/80 px-2 py-0.5 text-[10px] font-semibold text-white">
                            {t('sponsored')}
                        </span>
                    )}
                </div>
                <div className="flex flex-1 flex-col p-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                        <p className={cn('text-base font-bold text-slate-900', themed && 'dark:text-white')}>{price}</p>
                        {cheapest && (
                            <span
                                className={cn(
                                    'rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-800',
                                    themed && 'dark:bg-emerald-400/15 dark:text-emerald-300',
                                )}
                            >
                                {t('compare.cheapest')}
                            </span>
                        )}
                    </div>
                    {subPrice && <p className={cn('text-[11px] text-slate-500', themed && 'dark:text-white/50')}>{subPrice}</p>}
                    <p className={cn('mt-1.5 text-sm font-semibold text-slate-900', themed && 'dark:text-white')}>{brand}</p>
                    <div
                        className={cn(
                            'flex items-center gap-1.5 text-xs text-slate-600',
                            themed ? 'dark:text-white/65'
                                // The plane is lighter in the dark theme, where this card stays white.
                                : '[&_.route-flight_svg]:text-blue-600',
                        )}
                    >
                        {typeof route === 'string' ? route : (
                            <>
                                <span>{route.from}</span>
                                <span className="sr-only"> → </span>
                                {/* The route's arrow: the flight card's line, with its plane. */}
                                <span className="min-w-7 flex-1"><RouteLine stops={0} /></span>
                                <span>{route.to}</span>
                            </>
                        )}
                    </div>
                    {detail && <p className={cn('mt-0.5 text-xs text-slate-600', themed && 'dark:text-white/65')}>{detail}</p>}
                    <div className="mt-auto pt-3">{action}</div>
                </div>
            </div>
        </li>
    );
}
