'use client';

import React, { useEffect } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { ExternalLink } from 'lucide-react';
import type { Locale } from '@/i18n/routing';
import { CHIP } from '@/features/flights/components/flight-card-parts';
import { cn } from '@/shared/lib/cn';
import type { Lounge } from '../api/lounges.api';
import type { LoungeGroup } from '../hooks/useLounges';
import { trackLoungeClicked, type LoungeClicked } from '../lib/analytics';
import { REFERRAL_PARTNERS, partnerRedirectHref } from '../lib/partners';
import { LoungePhoto } from './lounge-photo';

const PARTNER = 'loungepair' as const;

const TITLE = 'text-slate-900 dark:text-slate-50';
const BODY = 'text-slate-600 dark:text-slate-300';
const MUTED = 'text-slate-500 dark:text-slate-400';

export interface LoungeCardProps {
    lounge: Lounge;
    /** As printed, for one adult; null when LoungePair gives none. */
    price: string | null;
    picked: boolean;
    onPick: () => void;
    /**
     * "International flights only", for a lounge only one kind of flight reaches; null when it says
     * nothing. Only a lounge search has it: asked with a trip, api-v2 leaves out the other kind's.
     */
    flightKind?: string | null;
}

const cardClass = (picked: boolean) => cn(
    'relative flex overflow-hidden rounded-2xl bg-white shadow-sm transition-shadow duration-150 dark:bg-slate-900',
    picked && 'ring-2 ring-blue-500 dark:ring-blue-400',
);

/**
 * How to get to it: LoungePair's "Airside (after security) · International Departures" up to the
 * dot. The rest is the kind of flight, which api-v2 has already matched to the trip.
 */
const access = (lounge: Lounge): string | null => lounge.location?.split(' · ')[0] ?? null;

/**
 * The cheapest, across the top: its photo beside the words from `md`, over them on a phone. `tip` is
 * the terminal to check, which the page says itself on a phone.
 */
export function LeadLoungeCard({ label, tip, ...props }: LoungeCardProps & { label: string; tip: string }) {
    const { lounge, picked, flightKind } = props;
    const reach = access(lounge);
    return (
        <article className={cn(cardClass(picked), 'col-span-full flex-col md:flex-row')}>
            <LoungePhoto
                src={lounge.image}
                kind={lounge.kind}
                sizes="(min-width: 768px) 420px, 100vw"
                className="h-[190px] w-full md:h-auto md:min-h-[236px] md:w-2/5 md:max-w-[420px]"
            />
            <div className="flex min-w-0 flex-1 items-end gap-3 px-4 pt-3.5 pb-4 md:flex-col md:items-stretch md:px-7 md:py-6">
                <div className="flex min-w-0 flex-1 flex-col gap-0.5 md:gap-1.5">
                    <p className="text-[13px] font-semibold text-blue-600 dark:text-blue-400">{label}</p>
                    <h2 className={cn('text-xl leading-tight font-bold md:text-2xl', TITLE)}>{lounge.name}</h2>
                    {lounge.terminal && <p className={cn('text-[13px] md:text-sm', BODY)}>{lounge.terminal}</p>}
                    {reach && <p className={cn('text-[13px]', MUTED)}>{reach}</p>}
                    {flightKind && <p className={cn('text-[13px] font-semibold', BODY)}>{flightKind}</p>}
                    <p className={cn('max-w-[46ch] text-[13px] max-md:hidden', MUTED)}>{tip}</p>
                </div>
                <PriceAndPick {...props} figure="text-[26px] md:text-3xl" />
            </div>
        </article>
    );
}

export function LoungeCard(props: LoungeCardProps) {
    const { lounge, picked, flightKind } = props;
    const reach = access(lounge);
    return (
        <article className={cn(cardClass(picked), 'flex-col')}>
            <LoungePhoto src={lounge.image} kind={lounge.kind} sizes="(min-width: 768px) 340px, 50vw" className="aspect-8/5 w-full" />
            <div className="flex flex-1 flex-col gap-0.5 px-3 pt-2.5 pb-3 md:p-4">
                <h2 className={cn('text-sm leading-snug font-bold md:text-[17px]', TITLE)}>{lounge.name}</h2>
                {lounge.terminal && <p className={cn('text-[13px]', BODY)}>{lounge.terminal}</p>}
                {reach && <p className={cn('text-[13px] max-md:hidden', MUTED)}>{reach}</p>}
                {flightKind && <p className={cn('text-xs font-semibold md:text-[13px]', BODY)}>{flightKind}</p>}
                <PriceAndPick {...props} figure="text-lg md:text-[22px]" />
            </div>
        </article>
    );
}

/**
 * The card's foot: "From $35 / person", and the button that picks it. On a phone the button is the
 * whole card, as the design has it, and only a screen reader gets its words.
 */
function PriceAndPick({ lounge, price, picked, onPick, figure }: LoungeCardProps & { figure: string }) {
    const t = useTranslations('flights.lounges.page');
    const tAll = useTranslations();
    return (
        <div className="mt-auto flex items-center justify-between gap-2 pt-1.5 md:pt-3.5">
            <p className={cn('min-w-0 text-[13px] leading-tight', MUTED)}>
                {price && t.rich('priceEach', {
                    price,
                    big: chunks => <span className={cn('font-bold tabular-nums', TITLE, figure)}>{chunks}</span>,
                    unit: chunks => <span className="max-md:hidden">{chunks}</span>,
                })}
            </p>
            <button
                type="button"
                onClick={onPick}
                aria-pressed={picked}
                className={cn(
                    'cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-blue-500',
                    'max-md:absolute max-md:inset-0 max-md:rounded-2xl max-md:focus-visible:ring-inset',
                    'md:h-[42px] md:shrink-0 md:rounded-full md:border md:px-5 md:text-sm md:font-semibold md:transition-[filter,background-color] md:duration-150',
                    picked
                        ? 'md:border-slate-300 md:text-slate-900 md:hover:bg-slate-50 md:dark:border-white/20 md:dark:text-white md:dark:hover:bg-white/5'
                        : 'md:border-transparent md:bg-linear-to-r md:from-blue-600 md:to-cyan-500 md:bg-origin-border md:text-white md:hover:brightness-110',
                )}
            >
                <span className="max-md:sr-only">{picked ? t('selected') : tAll('flights.card.selectNow')}</span>
                <span className="sr-only">{`: ${[lounge.name, lounge.terminal].filter(Boolean).join(', ')}`}</span>
            </button>
        </div>
    );
}

/**
 * The lounge picked, what it comes to for the trip's adults (the price is an adult's; LoungePair
 * prices children itself), and the way on: our redirect page, in a new tab, which adds the brand's
 * tag. It rides the foot of the screen, above the phone's nav, until the list ends; the support
 * button and the brand switcher move up out of its way (`--foot-bar`, globals.css).
 */
export function PickedLoungeBar({ group, lounge, position, total, adults, placement }: {
    group: LoungeGroup;
    lounge: Lounge;
    /** Where it stands at its airport, from 1, the cheapest. */
    position: number;
    /** As printed, for every adult; null when LoungePair gives no price. */
    total: string | null;
    adults: number;
    /** Which way in the page was opened by: from a flight, or by the Lounges tab's search. */
    placement: Extract<LoungeClicked['placement'], 'lounges_page' | 'lounge_search'>;
}) {
    const t = useTranslations('flights.lounges.page');
    const tAll = useTranslations();
    const locale = useLocale() as Locale;

    useEffect(() => {
        const root = document.documentElement;
        root.setAttribute('data-foot-bar', '');
        return () => root.removeAttribute('data-foot-bar');
    }, []);

    const reportClick = () => trackLoungeClicked({
        partner: PARTNER,
        placement,
        airport: group.airport,
        leg: group.leg,
        kind: lounge.kind,
        loungeId: lounge.id,
        position,
        price: lounge.price?.amount ?? null,
        currency: lounge.price?.currency ?? null,
    });

    return (
        <section
            aria-label={t('selected')}
            className={cn(
                'sticky bottom-[calc(env(safe-area-inset-bottom,0px)+80px)] z-20 grid items-center rounded-[20px] lg:bottom-4',
                'grid-cols-[auto_minmax(0,1fr)_auto] gap-x-3 py-2.5 pr-3 pl-2.5 md:grid-cols-[72px_minmax(0,1fr)_auto_auto] md:gap-x-4 md:py-3 md:pr-4 md:pl-3',
                'bg-white shadow-[0_8px_24px_rgba(15,23,42,0.16)] dark:bg-slate-800 dark:shadow-[0_8px_28px_rgba(0,0,0,0.55)]',
            )}
        >
            {/* The narrowest phones have room for it or for a total in pesos or won, not for both. */}
            <LoungePhoto src={lounge.image} kind={lounge.kind} sizes="72px" className="row-span-3 h-[52px] w-[52px] rounded-xl max-[379px]:hidden md:row-span-2 md:w-full md:rounded-[10px]" />
            {/* On a phone, the price over the name; from `md`, the name first and the price beside the button.
                The names may be cut short, the price never is: it wraps. */}
            <p className={cn('col-start-2 row-start-2 truncate text-[13px] leading-snug md:row-start-1 md:text-[15px] md:font-bold md:text-slate-900 md:dark:text-slate-50', BODY)}>
                {lounge.name}
            </p>
            <p className={cn('col-start-2 row-start-3 truncate text-[13px] leading-snug md:row-start-2', BODY)}>
                {lounge.terminal && <span className="max-md:hidden">{lounge.terminal} · </span>}
                {t('passes', { count: adults })}
            </p>
            {total && (
                <p className={cn('col-start-2 row-start-1 text-lg leading-tight font-bold tabular-nums md:col-start-3 md:row-span-2 md:text-[22px]', TITLE)}>
                    {tAll('flights.lounges.fromPrice', { price: total })}
                </p>
            )}
            <a
                href={partnerRedirectHref(PARTNER, lounge.url, locale)}
                target="_blank"
                rel="sponsored noopener"
                aria-label={`${t('continueOn', { partner: REFERRAL_PARTNERS[PARTNER].name })} ${tAll('flights.referrals.opensNewTab')}`}
                onClick={reportClick}
                className={cn(
                    'col-start-3 row-span-3 row-start-1 inline-flex h-11 items-center gap-2 rounded-full px-4 text-sm font-semibold transition-[filter] duration-150 outline-none hover:brightness-110 md:col-start-4 md:row-span-2 md:px-6',
                    'focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-slate-800',
                    CHIP,
                )}
            >
                {t('continue')}
                <ExternalLink aria-hidden className="size-4 shrink-0" />
            </a>
        </section>
    );
}
