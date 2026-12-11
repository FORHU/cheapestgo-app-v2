'use client';

import React, { useId, useState } from 'react';
import { useTranslations } from 'next-intl';
import { ArrowUpRight, ChevronDown, Scale } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { cn } from '@/shared/lib/cn';
import { formatCurrency } from '@/shared/lib/format';
import { destinationPhoto } from '@/shared/lib/destination-images';
import { useBrandName } from '@/shared/components/BrandProvider';
import { formatDuration, formatTime } from '@/features/flights/lib/flight-utils';
import type { RecommendedPick } from '../api/recommendations.api';
import type { ComparedOffer, CompareRequest } from '../api/compare.api';
import { DealCode, PARTNER_ACTION, canShow, type PickActions } from './partner-actions';
import { OWN_CARD_ACTION, PartnerCardLink, ReferralCard } from './referral-card';

type Trip = CompareRequest['trip'];
type Place = { city?: string; iata?: string };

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

/** A card's button: our own stay's page, our own fare's select (which re-checks it), or the partner's link. */
function OfferAction({ offer, hotelHref, onFlightPick }: PickActions & { offer: ComparedOffer }) {
    const t = useTranslations('recommendations');
    const { target } = offer;
    if (target.type === 'hotel' && hotelHref) {
        return <Link href={hotelHref(target.hotelId)} className={OWN_CARD_ACTION}>{t('cta.hotel')}</Link>;
    }
    if (target.type === 'flight_offer' && onFlightPick) {
        return (
            <button type="button" onClick={() => onFlightPick(target.offerId)} className={OWN_CARD_ACTION}>
                {t('cta.flight')}
            </button>
        );
    }
    if (target.type !== 'external') return null;
    return (
        <PartnerCardLink url={target.url} sponsored={offer.sponsored}>
            {t('cta.partner', { brand: offer.brand ?? offer.title })}
        </PartnerCardLink>
    );
}

/** A place as "Manila (MNL)", or whichever of the two the trip gives. */
const placeLabel = (place: Place | undefined) =>
    place?.city && place.iata ? `${place.city} (${place.iata})` : (place?.city || place?.iata || '');

/** A fare's title names its airline (or flight) and then its route, e.g. "5J MNL → SEL": the airline part. */
const carrierOf = (title: string) => title.replace(/\s*[A-Z]{3}\s*→\s*[A-Z]{3}$/, '').trim();

/**
 * One card: our cheapest offer, or one partner fare. Its figure is the one it was ranked on: a
 * night's stay, or one traveller's fare. Our own fare for several travellers also shows the total
 * the list shows. A flight names the trip's route, then its airline, departure time, stops and
 * length; without the trip's origin it falls back to the fare's own title. A stay shows its name.
 */
function OfferCard({ offer, cheapest, trip, ...actions }: PickActions & {
    offer: ComparedOffer;
    cheapest: boolean;
    trip?: Trip;
}) {
    const t = useTranslations();
    const siteName = useBrandName();
    const provider = offer.source === 'cheapestgo' ? siteName : (offer.brand ?? offer.title);
    const shown = formatCurrency(offer.rankPrice.amount, offer.rankPrice.currency);
    const price = offer.rankPrice.per === 'night'
        ? t('recommendations.compare.perNight', { price: shown })
        : t('recommendations.compare.perTraveller', { price: shown });
    const total = offer.price?.basis === 'total' && offer.price.amount !== offer.rankPrice.amount
        ? t('recommendations.price.total', { price: formatCurrency(offer.price.amount, offer.price.currency) })
        : null;

    const tripRoute = offer.kind === 'flight' && trip?.origin
        ? { from: placeLabel(trip.origin), to: placeLabel(trip.destination) }
        : null;
    const route = tripRoute
        ?? (offer.title !== provider ? offer.title : (placeLabel(trip?.destination) || offer.title));
    const carrier = tripRoute ? carrierOf(offer.title) : '';
    const { flight } = offer;
    const time = flight ? formatTime(flight.departAt) : '';
    const detail = [
        carrier !== provider ? carrier : '',
        time === '--:--' ? '' : time,
        flight && (flight.stops === 0
            ? t('flights.itinerary.nonstop')
            : t('flights.itinerary.stopCount', { count: flight.stops })),
        flight && formatDuration(flight.durationMinutes ?? undefined, {
            hoursMinutes: (hours, minutes) => t('flights.durationParts.hoursMinutes', { hours, minutes }),
            minutesOnly: minutes => t('flights.durationParts.minutesOnly', { minutes }),
        }),
    ].filter(Boolean).join(' · ');

    return (
        <ReferralCard
            imageSrc={trip ? destinationPhoto({ iata: trip.destination.iata, name: trip.destination.city }) : null}
            sponsored={offer.sponsored}
            cheapest={cheapest}
            price={price}
            subPrice={total}
            brand={provider}
            route={route}
            detail={detail || null}
            action={<OfferAction offer={offer} {...actions} />}
        />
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

/** Cards shown before "Show more": ours and the three cheapest partner fares, one row on a desktop. */
const VISIBLE_CARDS = 4;

/**
 * The price comparison (spec: docs/superpowers/specs/2026-12-10-price-comparison-design.md): our
 * cheapest offer first, as what the others are compared with, then each partner fare (up to ten
 * Aviasales flights for the date) in the order api-v2 ranked them, as a grid of cards; then the
 * partners without a price as links. Past VISIBLE_CARDS the rest wait behind "Show more". The
 * cheapest offer carries the badge wherever it sits. Renders nothing unless a partner adds
 * something: our own price alone is on the page already. Cards and links the page cannot act on
 * are dropped (`canShow`).
 */
export function PriceComparison({ offers, compare, trip, className, ...actions }: PickActions & {
    offers: ComparedOffer[];
    compare: RecommendedPick[];
    /** The trip compared: its route names each fare, its destination gives the cards' photo. */
    trip?: Trip;
    className?: string;
}) {
    const t = useTranslations('recommendations');
    const headingId = useId();
    const listId = useId();
    const [showAll, setShowAll] = useState(false);
    const rows = offers.filter(o => canShow(o, actions));
    const links = compare.filter(p => canShow(p, actions));
    if (!rows.some(o => o.sponsored) && links.length === 0) return null;
    const cheapest = rows.length > 1 ? rows[0] : null;
    const cards = [...rows.filter(o => o.source === 'cheapestgo'), ...rows.filter(o => o.source !== 'cheapestgo')];

    return (
        <section aria-labelledby={headingId} className={cn('w-full', className)}>
            <div className="flex items-center gap-2">
                <Scale aria-hidden className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                <h2 id={headingId} className="text-sm font-bold text-slate-900 dark:text-white">{t('compare.title')}</h2>
            </div>
            {/* Said once for every "from" fare, not on each of up to ten cards. */}
            {rows.some(o => o.price?.basis === 'from') && (
                <p className="mt-1 text-[11px] text-slate-500 dark:text-white/45">{t('fromHint')}</p>
            )}
            {cards.length > 0 && (
                // The grid follows the width it is given, not the window's: the flight results
                // put it beside their filters, the hotel results across the page.
                <div className="@container">
                    <ul id={listId} aria-labelledby={headingId} className="mt-3 grid grid-cols-2 gap-3 @3xl:grid-cols-4">
                        {(showAll ? cards : cards.slice(0, VISIBLE_CARDS)).map(offer => (
                            <OfferCard
                                // One brand can have several fares: the ranked position tells them apart.
                                key={`${offer.source}:${offer.brand ?? ''}:${rows.indexOf(offer)}`}
                                offer={offer}
                                cheapest={offer === cheapest}
                                trip={trip}
                                {...actions}
                            />
                        ))}
                    </ul>
                </div>
            )}
            {cards.length > VISIBLE_CARDS && (
                <div className="mt-4 flex justify-center">
                    <button
                        type="button"
                        aria-expanded={showAll}
                        aria-controls={listId}
                        onClick={() => setShowAll(open => !open)}
                        className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-white px-5 py-2 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-white/15 dark:bg-white/5 dark:text-white/85 dark:hover:bg-white/10"
                    >
                        {showAll ? t('compare.showLess') : t('compare.showMore')}
                        <ChevronDown aria-hidden className={cn('h-4 w-4 transition-transform', showAll && 'rotate-180')} />
                    </button>
                </div>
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
