'use client';

import React, { useId, useState } from 'react';
import { useTranslations } from 'next-intl';
import { ArrowUpRight, Scale } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { cn } from '@/shared/lib/cn';
import { formatCurrency } from '@/shared/lib/format';
import { useBrandName } from '@/shared/components/BrandProvider';
import { formatDuration, formatTime } from '@/features/flights/lib/flight-utils';
import type { FlightDetails, RecommendedPick } from '../api/recommendations.api';
import type { ComparedOffer } from '../api/compare.api';
import { DealCode, OWN_ACTION, PARTNER_ACTION, canShow, type PickActions } from './partner-actions';

const BADGE = 'rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide';

/** A partner's referral link: leaves the site in a new tab, marked sponsored. */
function PartnerLink({ pick, children }: { pick: RecommendedPick; children: React.ReactNode }) {
    const t = useTranslations('recommendations');
    if (pick.target.type !== 'external') return null;
    return (
        <a
            href={pick.target.url}
            target="_blank"
            rel={pick.sponsored ? 'sponsored noopener' : 'noopener'}
            className={PARTNER_ACTION}
        >
            {children}
            <ArrowUpRight aria-hidden className="h-3.5 w-3.5" />
            <span className="sr-only"> {t('opensNewTab')}</span>
        </a>
    );
}

/** A row's button: our own stay's page, our own fare's select (which re-checks it), or the partner's link. */
function OfferAction({ offer, hotelHref, onFlightPick }: PickActions & { offer: ComparedOffer }) {
    const t = useTranslations('recommendations');
    const { target } = offer;
    if (target.type === 'hotel' && hotelHref) {
        return <Link href={hotelHref(target.hotelId)} className={OWN_ACTION}>{t('cta.hotel')}</Link>;
    }
    if (target.type === 'flight_offer' && onFlightPick) {
        return (
            <button type="button" onClick={() => onFlightPick(target.offerId)} className={OWN_ACTION}>
                {t('cta.flight')}
            </button>
        );
    }
    return <PartnerLink pick={offer}>{t('cta.partner', { brand: offer.brand ?? offer.title })}</PartnerLink>;
}

/** A flight's departure time, stops and length, e.g. "17:45 · Nonstop · 1h 35m". */
function FlightLine({ flight }: { flight: FlightDetails }) {
    const t = useTranslations();
    const time = formatTime(flight.departAt);
    const parts = [
        time === '--:--' ? '' : time,
        flight.stops === 0 ? t('flights.itinerary.nonstop') : t('flights.itinerary.stopCount', { count: flight.stops }),
        formatDuration(flight.durationMinutes ?? undefined, {
            hoursMinutes: (hours, minutes) => t('flights.durationParts.hoursMinutes', { hours, minutes }),
            minutesOnly: minutes => t('flights.durationParts.minutesOnly', { minutes }),
        }),
    ].filter(Boolean);
    return <p className="mt-0.5 text-xs text-slate-600 dark:text-white/65">{parts.join(' · ')}</p>;
}

/**
 * One row: our cheapest offer, or one partner fare. Its figure is the one it was ranked on: a
 * night's stay, or one traveller's fare. Our own fare for several travellers also shows the total
 * the list shows. A flight also shows its departure time, stops and length.
 */
function OfferRow({ offer, cheapest, ...actions }: PickActions & { offer: ComparedOffer; cheapest: boolean }) {
    const t = useTranslations('recommendations');
    const siteName = useBrandName();
    const provider = offer.source === 'cheapestgo' ? siteName : (offer.brand ?? offer.title);
    const shown = formatCurrency(offer.rankPrice.amount, offer.rankPrice.currency);
    const figure = offer.rankPrice.per === 'night'
        ? t('compare.perNight', { price: shown })
        : offer.price?.basis === 'from'
            ? t('compare.fromPerTraveller', { price: shown })
            : t('compare.perTraveller', { price: shown });
    const total = offer.price?.basis === 'total' && offer.price.amount !== offer.rankPrice.amount
        ? t('price.total', { price: formatCurrency(offer.price.amount, offer.price.currency) })
        : null;

    return (
        <li className="flex flex-wrap items-center gap-x-4 gap-y-2 p-3 sm:p-4">
            <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-sm font-semibold text-slate-900 dark:text-white">{provider}</span>
                    {cheapest && (
                        <span className={cn(BADGE, 'bg-emerald-100 text-emerald-800 dark:bg-emerald-400/15 dark:text-emerald-300')}>
                            {t('compare.cheapest')}
                        </span>
                    )}
                    {offer.sponsored && (
                        <span className={cn(BADGE, 'bg-amber-100 text-amber-800 dark:bg-amber-400/15 dark:text-amber-300')}>
                            {t('sponsored')}
                        </span>
                    )}
                </div>
                {offer.title !== provider && (
                    <p className="mt-0.5 truncate text-xs text-slate-600 dark:text-white/65">{offer.title}</p>
                )}
                {offer.flight && <FlightLine flight={offer.flight} />}
            </div>
            <div className="text-right">
                <p className="text-sm font-bold text-slate-900 dark:text-white">{figure}</p>
                {total && <p className="text-[11px] text-slate-500 dark:text-white/50">{total}</p>}
            </div>
            {/* On a phone the button takes the row's full width, under the figures, label centred. */}
            <div className="w-full sm:w-auto [&>*]:w-full [&>*]:justify-center sm:[&>*]:w-auto">
                <OfferAction offer={offer} {...actions} />
            </div>
        </li>
    );
}

/** A partner with no price: a link to check theirs. A deal shows its title, terms and code. */
function CompareItem({ pick }: { pick: RecommendedPick }) {
    const t = useTranslations('recommendations');
    const brand = pick.brand ?? pick.title;
    const deal = pick.deal ?? null;
    if (!deal) {
        return <li><PartnerLink pick={pick}>{t('compare.seePrice', { brand })}</PartnerLink></li>;
    }
    return (
        <li className="w-full rounded-xl border border-slate-200 p-3 sm:w-auto sm:max-w-xs dark:border-white/10">
            <p className="text-xs font-semibold text-slate-900 dark:text-white">{pick.title}</p>
            {deal.terms && <p className="mt-1 text-[11px] text-slate-500 dark:text-white/50">{deal.terms}</p>}
            {deal.code && <DealCode code={deal.code} />}
            <div className="mt-2">
                <PartnerLink pick={pick}>{t('cta.partner', { brand })}</PartnerLink>
            </div>
        </li>
    );
}

/** Rows shown before "Show all": the cheapest few, and our own fare wherever it ranks. */
const VISIBLE_ROWS = 5;

/**
 * The price comparison (spec: docs/superpowers/specs/2026-12-10-price-comparison-design.md): our
 * cheapest offer and each partner fare (up to ten Aviasales flights for the date), in the order
 * api-v2 ranked them, then the partners without a price as links. Past VISIBLE_ROWS the rest wait
 * behind "Show all", except our own fare, which always shows: it is what the others are compared
 * with. Renders nothing unless a partner adds something: our own price alone is on the page
 * already. Rows and links the page cannot act on are dropped (`canShow`).
 */
export function PriceComparison({ offers, compare, className, ...actions }: PickActions & {
    offers: ComparedOffer[];
    compare: RecommendedPick[];
    className?: string;
}) {
    const t = useTranslations('recommendations');
    const headingId = useId();
    const listId = useId();
    const [showAll, setShowAll] = useState(false);
    const rows = offers.filter(o => canShow(o, actions));
    const links = compare.filter(p => canShow(p, actions));
    if (!rows.some(o => o.sponsored) && links.length === 0) return null;

    return (
        <section aria-labelledby={headingId} className={cn('w-full', className)}>
            <div className="mb-3 flex items-center gap-2">
                <Scale aria-hidden className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                <h2 id={headingId} className="text-sm font-bold text-slate-900 dark:text-white">{t('compare.title')}</h2>
            </div>
            {rows.length > 0 && (
                <ol id={listId} className="divide-y divide-slate-200 overflow-hidden rounded-2xl border border-slate-200 bg-white dark:divide-white/10 dark:border-white/10 dark:bg-slate-900">
                    {rows.map((offer, i) => (showAll || i < VISIBLE_ROWS || offer.source === 'cheapestgo') && (
                        <OfferRow
                            // One brand can have several fares: the position tells them apart.
                            key={`${offer.source}:${offer.brand ?? ''}:${i}`}
                            offer={offer}
                            cheapest={i === 0 && rows.length > 1}
                            {...actions}
                        />
                    ))}
                </ol>
            )}
            {/* Said once for every "from" fare, not on each of up to ten rows. */}
            {rows.some(o => o.price?.basis === 'from') && (
                <p className="mt-2 text-[11px] text-slate-500 dark:text-white/45">{t('fromHint')}</p>
            )}
            {rows.length > VISIBLE_ROWS && (
                <button
                    type="button"
                    aria-expanded={showAll}
                    aria-controls={listId}
                    onClick={() => setShowAll(open => !open)}
                    className="mt-2 text-xs font-semibold text-emerald-700 hover:underline dark:text-emerald-400"
                >
                    {showAll ? t('compare.showFewer') : t('compare.showAll', { count: rows.length })}
                </button>
            )}
            {links.length > 0 && (
                <div className="mt-3">
                    <p className="mb-2 text-xs font-medium text-slate-600 dark:text-white/65">{t('compare.alsoCheck')}</p>
                    <ul className="flex flex-wrap gap-2">
                        {links.map((pick, i) => <CompareItem key={`${pick.brand ?? pick.title}-${i}`} pick={pick} />)}
                    </ul>
                </div>
            )}
            <p className="mt-2 text-[11px] leading-snug text-slate-500 dark:text-white/45">{t('disclosure')}</p>
        </section>
    );
}
