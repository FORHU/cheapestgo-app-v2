'use client';

import React, { useId } from 'react';
import { useTranslations } from 'next-intl';
import { ExternalLink } from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import type { KlookSearch } from '../lib/klook';
import { REFERRAL_PARTNERS } from '../lib/partners';
import { useKlookItems } from './klook-items';

/**
 * "Recommended Referrals" under the hotel list: Klook's offers for the city, the same three the
 * map's Klook menu lists (klook-items.ts). Outside the list's sorting, filters and "Show more", as
 * the flight section is outside Duffel's. Shown for every search, including one that failed or
 * found nothing: Klook's links do not depend on our results.
 */
export function HotelReferrals({ search, className }: { search: KlookSearch; className?: string }) {
    const t = useTranslations('hotels.referrals');
    const tAll = useTranslations();
    const headingId = useId();
    const items = useKlookItems(search, 'list_section');
    const partner = REFERRAL_PARTNERS.klook.name;

    return (
        <section aria-labelledby={headingId} className={cn('w-full', className)}>
            {/* The flight section's heading, at the same sizes. */}
            <div className="mb-4 md:mb-5">
                <h2 id={headingId} className="text-base font-bold text-slate-900 md:text-2xl dark:text-slate-50">{t('sectionTitle')}</h2>
                <p className="mt-0.5 text-[11px] text-slate-500 md:text-sm dark:text-white/55">{t('disclaimer', { partner })}</p>
            </div>
            <ul className="grid gap-3 sm:grid-cols-3">
                {items.map(item => (
                    <li key={item.category}>
                        <a
                            href={item.href}
                            target="_blank"
                            rel="sponsored noopener"
                            onClick={item.onClick}
                            className="flex h-full items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 transition-shadow hover:shadow-md dark:border-white/10 dark:bg-slate-900"
                        >
                            <span className="min-w-0 flex-1">
                                <span className="block text-[15px] font-semibold text-slate-900 dark:text-slate-50">{item.label}</span>
                                <span className="mt-0.5 block text-[12px] text-slate-500 dark:text-white/60">{item.detail ?? partner}</span>
                            </span>
                            <ExternalLink aria-hidden className="size-4 shrink-0 text-slate-400 dark:text-white/40" />
                            {/* The space keeps a screen reader from running the two together. */}
                            <span className="sr-only">{' '}{tAll('flights.referrals.opensNewTab')}</span>
                        </a>
                    </li>
                ))}
            </ul>
        </section>
    );
}
