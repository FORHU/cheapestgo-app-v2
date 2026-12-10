'use client';

import React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import {
    Armchair, ArrowUpRight, BedDouble, Car, Plane, ShieldCheck, Smartphone, Ticket, type LucideIcon,
} from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { cn } from '@/shared/lib/cn';
import { formatCurrency } from '@/shared/lib/format';
import type { PickKind, RecommendedPick } from '../api/recommendations.api';
import { DealCode, OWN_ACTION, PARTNER_ACTION, canShow, type PickActions } from './partner-actions';

const KIND_ICON: Record<PickKind, LucideIcon> = {
    hotel: BedDouble,
    flight: Plane,
    activity: Ticket,
    esim: Smartphone,
    insurance: ShieldCheck,
    transfer: Car,
    airport_service: Armchair,
};

/** 2026-12-31 → "31 Dec 2026", "2026년 12월 31일": a calendar day, so read in UTC. Null if malformed. */
function formatDay(day: string, locale: string): string | null {
    const at = new Date(`${day}T00:00:00Z`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || Number.isNaN(at.getTime())) return null;
    return new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : locale, {
        day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
    }).format(at);
}

/**
 * One pick in the "Picked for your trip" strip. A partner's card says what the partner offers for
 * the trip, in the viewer's language (`partnerLine`); our own say nothing beyond their price.
 *
 * Own and partner picks are told apart three ways: partner picks carry the Sponsored badge,
 * an outlined button, and a link that leaves the site in a new tab marked
 * `rel="sponsored noopener"` (spec: `sponsored: true` is the cue). The strip around the cards
 * carries the disclosure sentence.
 *
 * A deal's title is its own headline, so it gets no sentence written around the brand; it shows
 * its end date, terms and code instead, as far as it has them.
 */
export function RecommendationCard({ pick, className, ...actions }: PickActions & {
    pick: RecommendedPick;
    className?: string;
}) {
    const t = useTranslations('recommendations');
    const locale = useLocale();
    if (!canShow(pick, actions)) return null;

    const { target } = pick;
    const Icon = KIND_ICON[pick.kind];
    const brand = pick.brand ?? pick.title;
    const deal = pick.deal ?? null;
    const line = pick.source === 'partner' && !deal ? t(`partnerLine.${pick.kind}`, { brand }) : null;
    const ends = deal?.endsOn ? formatDay(deal.endsOn, locale) : null;
    const price = pick.price
        ? t(`price.${pick.price.basis}`, { price: formatCurrency(pick.price.amount, pick.price.currency) })
        : null;

    // canShow() has already checked that the handler this pick needs is there.
    const { hotelHref, onFlightPick } = actions;
    let action: React.ReactNode = null;
    if (target.type === 'hotel' && hotelHref) {
        action = <Link href={hotelHref(target.hotelId)} className={OWN_ACTION}>{t('cta.hotel')}</Link>;
    } else if (target.type === 'flight_offer' && onFlightPick) {
        action = (
            <button type="button" onClick={() => onFlightPick(target.offerId)} className={OWN_ACTION}>
                {t('cta.flight')}
            </button>
        );
    } else if (target.type === 'external') {
        action = (
            <a
                href={target.url}
                target="_blank"
                rel={pick.sponsored ? 'sponsored noopener' : 'noopener'}
                className={PARTNER_ACTION}
            >
                {t('cta.partner', { brand })}
                <ArrowUpRight aria-hidden className="h-3.5 w-3.5" />
                <span className="sr-only"> {t('opensNewTab')}</span>
            </a>
        );
    }

    return (
        <article
            className={cn(
                'flex min-h-[176px] flex-col rounded-2xl border border-slate-200 bg-white p-4',
                'dark:border-white/10 dark:bg-slate-900',
                className,
            )}
        >
            <div className="flex items-center justify-between gap-2">
                <span className="grid h-8 w-8 place-items-center rounded-full bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-white/80">
                    <Icon aria-hidden className="h-4 w-4" />
                </span>
                {pick.sponsored && (
                    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-800 dark:bg-amber-400/15 dark:text-amber-300">
                        {t('sponsored')}
                    </span>
                )}
            </div>
            <h3 className="mt-3 line-clamp-2 text-sm font-semibold text-slate-900 dark:text-white">{pick.title}</h3>
            {line && <p className="mt-1 line-clamp-3 text-xs text-slate-600 dark:text-white/65">{line}</p>}
            {(ends || deal?.terms) && (
                <p className="mt-1.5 text-[11px] text-slate-500 dark:text-white/50">
                    {ends && <span>{t('deal.ends', { date: ends })}</span>}
                    {ends && deal?.terms && <span aria-hidden> · </span>}
                    {deal?.terms && <span>{deal.terms}</span>}
                </p>
            )}
            {deal?.code && <DealCode code={deal.code} />}
            {price && <p className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">{price}</p>}
            {pick.price?.basis === 'from' && (
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-white/45">{t('fromHint')}</p>
            )}
            <div className="mt-auto pt-3">{action}</div>
        </article>
    );
}
