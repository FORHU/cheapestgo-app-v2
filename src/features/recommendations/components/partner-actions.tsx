'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import { cn } from '@/shared/lib/cn';
import type { RecommendedPick } from '../api/recommendations.api';

/**
 * What a page lets an offer do, and the rules and styles every offer's button follows. Own and
 * partner offers are told apart three ways: partner offers carry the Sponsored badge, an outlined
 * button, and a link that leaves the site in a new tab marked `rel="sponsored noopener"`.
 */

export interface PickActions {
    /** Where an own hotel leads: its property page, carrying the search the page is on. */
    hotelHref?: (hotelId: string) => string;
    /** What picking an own flight does: the page's own select, which re-checks the fare first. */
    onFlightPick?: (offerId: string) => void;
}

/**
 * Whether this page can act on a pick. An own hotel needs somewhere to link to, an own flight
 * needs the page's select, and a partner link must be https. Anything else from the API is
 * dropped rather than rendered.
 */
export function canShow(pick: RecommendedPick, { hotelHref, onFlightPick }: PickActions): boolean {
    const { target } = pick;
    if (target.type === 'hotel') return hotelHref !== undefined;
    if (target.type === 'flight_offer') return onFlightPick !== undefined;
    return /^https:\/\//i.test(target.url);
}

const ACTION = 'inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors';
/** Our own offers: the filled button. */
export const OWN_ACTION = cn(ACTION, 'bg-slate-900 text-white hover:bg-slate-700 dark:bg-white dark:text-slate-900 dark:hover:bg-white/85');
/** Partner offers: outlined, so they never read as the main way to book. */
export const PARTNER_ACTION = cn(ACTION, 'border border-slate-300 text-slate-800 hover:bg-slate-50 dark:border-white/20 dark:text-white dark:hover:bg-white/5');

/** A deal's code and a button that copies it. Without a clipboard the code is still there to select. */
export function DealCode({ code }: { code: string }) {
    const t = useTranslations('recommendations.deal');
    const [copied, setCopied] = React.useState(false);

    React.useEffect(() => {
        if (!copied) return;
        const timer = setTimeout(() => setCopied(false), 2000);
        return () => clearTimeout(timer);
    }, [copied]);

    const copy = () => {
        if (!navigator.clipboard) return;
        navigator.clipboard.writeText(code).then(() => setCopied(true), () => undefined);
    };

    return (
        <div className="mt-2 flex items-center gap-2 rounded-lg border border-dashed border-slate-300 px-2.5 py-1.5 dark:border-white/20">
            <span className="text-[11px] text-slate-500 dark:text-white/45">{t('code')}</span>
            <code className="min-w-0 flex-1 select-all truncate font-mono text-xs font-semibold tracking-wide text-slate-900 dark:text-white">
                {code}
            </code>
            <button
                type="button"
                onClick={copy}
                className="shrink-0 text-xs font-semibold text-slate-700 underline-offset-2 hover:underline dark:text-white/80"
            >
                <span aria-live="polite">{copied ? t('copied') : t('copy')}</span>
            </button>
        </div>
    );
}
