'use client';

import React, { useId } from 'react';
import { useTranslations } from 'next-intl';
import { Sparkles } from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import type { RecommendedPick } from '../api/recommendations.api';
import { RecommendationCard } from './recommendation-card';
import { canShow, type PickActions } from './partner-actions';

/**
 * The strip's picks under one heading: a row that scrolls sideways on a phone, and a grid from
 * `sm` up. On a wide screen up to four picks share one row; five or six go in rows of three, not
 * a row of four with one or two under it. When any partner pick is shown, the disclosure sits
 * under the cards.
 *
 * Renders nothing, not an empty box, when there is nothing this page can show: no picks yet,
 * the recommender off, the call failed, or only picks the page cannot act on.
 */
export function RecommendationsStrip({ picks, className, ...actions }: PickActions & {
    picks: RecommendedPick[];
    className?: string;
}) {
    const t = useTranslations('recommendations');
    const headingId = useId();
    const shown = picks.filter(p => canShow(p, actions));
    if (shown.length === 0) return null;

    return (
        <section aria-labelledby={headingId} className={cn('w-full', className)}>
            <div className="mb-3 flex items-center gap-2">
                <Sparkles aria-hidden className="h-4 w-4 text-amber-500" />
                <h2 id={headingId} className="text-sm font-bold text-slate-900 dark:text-white">{t('title')}</h2>
            </div>
            <div className={cn(
                '-mx-1 flex snap-x snap-mandatory gap-3 overflow-x-auto px-1 pb-1 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0',
                shown.length >= 5 ? 'lg:grid-cols-3' : 'lg:grid-cols-4',
            )}>
                {shown.map((pick, i) => (
                    <RecommendationCard
                        key={`${pick.kind}-${pick.title}-${i}`}
                        pick={pick}
                        {...actions}
                        className="w-[78%] shrink-0 snap-start sm:w-auto"
                    />
                ))}
            </div>
            {shown.some(p => p.sponsored) && (
                <p className="mt-2 text-[11px] leading-snug text-slate-500 dark:text-white/45">{t('disclosure')}</p>
            )}
        </section>
    );
}
