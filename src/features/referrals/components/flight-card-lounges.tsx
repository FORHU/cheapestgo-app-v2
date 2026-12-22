'use client';

import React, { useId } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import type { Locale } from '@/i18n/routing';
import { cn } from '@/shared/lib/cn';
import { TICKET_SURFACE, TicketStub } from '@/shared/components/ui/ticket-stub';
import { useLoungePrices } from '../hooks/useLoungePrices';
import { trackLoungeClicked } from '../lib/analytics';
import { REFERRAL_PARTNERS, partnerRedirectHref } from '../lib/partners';
import { securitySide, type RankedLounge, type TerminalLounges } from '../lib/terminal-lounges';
import { LoungePhoto } from './lounge-photo';

const PARTNER = 'loungepair' as const;

/** The flight card's own words (flight-card.tsx), and the lounge card's, which sits on it. */
const TITLE = 'text-slate-900 dark:text-slate-50';
const TERMINAL = 'text-slate-600 dark:text-slate-300';
const MUTED = 'text-slate-500 dark:text-slate-400';

/**
 * The lounges in the terminal a flight result leaves from, at the foot of its card, past a dashed
 * line: "3 lounges in Terminal 1 from $35", which opens and closes them. The results page keeps one
 * open at a time (flight-results.tsx). Each is a ticket stub that opens LoungePair in a new tab
 * through our redirect page, which adds the brand's tag (partner-redirect.tsx). Under them, beside
 * the note that they are not part of the fare, "Compare lounges" opens the page for everything at
 * the airport (`compareHref`, `compareLoungesHref`), in this tab: its "Back to flights" returns here.
 * The card draws nothing of this when its flight has no terminal or no lounges in it (`terminalLounges`).
 */
export function FlightCardLounges({ airport, city, terminal, lounges, open, onToggle, compareHref }: TerminalLounges & {
    open: boolean;
    onToggle: () => void;
    compareHref?: string | null;
}) {
    const t = useTranslations('flights.lounges.inCard');
    const tAll = useTranslations();
    const { shown, format } = useLoungePrices();
    const reduceMotion = useReducedMotion();
    const panelId = useId();

    const terminalName = tAll('flights.itinerary.terminal', { terminal });
    // Cheapest first, unpriced last: the first priced one is the cheapest.
    const cheapest = lounges.map(({ lounge }) => shown(lounge)).find(price => price !== null);
    const priceOf = (ranked: RankedLounge): string | null => {
        const price = shown(ranked.lounge);
        return price && format(price.amount, price.currency);
    };

    return (
        <div className="border-t border-dashed border-slate-300 dark:border-white/15">
            <button
                type="button"
                onClick={onToggle}
                aria-expanded={open}
                aria-controls={open ? panelId : undefined}
                className="flex min-h-11 w-full items-center justify-between gap-3 px-4 py-3.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-inset md:px-6 md:py-4"
            >
                <span className="min-w-0 text-[14px] leading-snug md:text-[16px]">
                    <span className={cn('font-semibold', TITLE)}>{t('count', { count: lounges.length, terminal: terminalName })}</span>
                    {cheapest && <span className={MUTED}>{' '}{t('from', { price: format(cheapest.amount, cheapest.currency) })}</span>}
                </span>
                <ChevronDown
                    aria-hidden
                    className={cn('size-5 shrink-0 transition-transform duration-200 motion-reduce:transition-none', TITLE, open && 'rotate-180')}
                />
            </button>

            <AnimatePresence initial={false}>
                {open && (
                    <motion.div
                        id={panelId}
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={reduceMotion ? { duration: 0 } : { duration: 0.25, ease: [0.04, 0.62, 0.23, 0.98] }}
                        className="overflow-hidden"
                    >
                        <div className="px-4 pt-1 pb-5 md:px-6 md:pb-6">
                            <div className="@container">
                                {/* 740px is three cards of 236px and the two gaps between them: from there they
                                    stand three to a row, the rest wrapping under them. Below it, one row that
                                    scrolls, run out to the flight card's edges, with room for a lift and a focus ring. */}
                                <ul
                                    className={cn(
                                        '-mx-4 -my-2 flex snap-x snap-mandatory scroll-px-4 gap-4 overflow-x-auto px-4 py-2 md:-mx-6 md:scroll-px-6 md:px-6',
                                        '@min-[740px]:m-0 @min-[740px]:grid @min-[740px]:grid-cols-3 @min-[740px]:overflow-visible @min-[740px]:p-0',
                                    )}
                                >
                                    {lounges.map(ranked => (
                                        <LoungeTicket
                                            key={ranked.lounge.id}
                                            ranked={ranked}
                                            terminalName={terminalName}
                                            price={priceOf(ranked)}
                                            onOpen={() => trackLoungeClicked({
                                                partner: PARTNER,
                                                placement: 'flight_card',
                                                airport,
                                                leg: 'outbound',
                                                kind: ranked.lounge.kind,
                                                loungeId: ranked.lounge.id,
                                                position: ranked.position,
                                                price: ranked.lounge.price?.amount ?? null,
                                                currency: ranked.lounge.price?.currency ?? null,
                                            })}
                                        />
                                    ))}
                                </ul>
                            </div>
                            <div className="mt-5 flex flex-col items-start gap-x-6 md:flex-row md:items-center md:justify-between">
                                <p className={cn('text-[13px] leading-snug md:text-[14px]', MUTED)}>
                                    {t('notInFare', { partner: REFERRAL_PARTNERS[PARTNER].name })}
                                </p>
                                {compareHref && (
                                    <Link
                                        href={compareHref}
                                        aria-label={tAll('flights.lounges.compareAt', { airport: city ? `${city} (${airport})` : airport })}
                                        className="-mb-3 flex min-h-11 shrink-0 items-center gap-0.5 rounded-lg text-[13px] font-semibold text-blue-600 underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-blue-500 md:-my-3 md:text-[14px] dark:text-blue-400"
                                    >
                                        {tAll('flights.lounges.compare')}
                                        <ChevronRight aria-hidden className="size-4" />
                                    </Link>
                                )}
                            </div>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}

/**
 * One lounge as a ticket stub, the whole of it a link: its photo, its name, the terminal and its
 * "From" price, and past the tear line which side of security it is on (left blank when LoungePair
 * does not say) and a barcode, which is only drawn: LoungePair gives none before a pass is bought.
 */
function LoungeTicket({ ranked: { lounge }, terminalName, price, onOpen }: {
    ranked: RankedLounge;
    terminalName: string;
    price: string | null;
    onOpen: () => void;
}) {
    const t = useTranslations('flights.lounges.inCard');
    const tAll = useTranslations();
    const locale = useLocale() as Locale;
    const side = securitySide(lounge.location);
    // Read between the parts, which run together otherwise.
    const pause = <span className="sr-only">, </span>;

    return (
        <li className="min-w-[236px] flex-1 basis-0 snap-start @min-[740px]:min-w-0">
            <a
                href={partnerRedirectHref(PARTNER, lounge.url, locale)}
                target="_blank"
                rel="sponsored noopener"
                title={lounge.name}
                onClick={onOpen}
                style={TICKET_SURFACE}
                className={cn(
                    // The notches are holes through to the flight card: --ticket-bg is the lounge card's own colour.
                    'relative flex h-full flex-col rounded-2xl [--ticket-bg:var(--color-slate-100)] dark:[--ticket-bg:var(--color-slate-800)]',
                    'outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-slate-900',
                    'transition-transform duration-200 ease-out motion-safe:hover:-translate-y-1',
                )}
            >
                <span className="block flex-1 p-5">
                    <LoungePhoto
                        src={lounge.image}
                        kind={lounge.kind}
                        sizes="(min-width: 1024px) 260px, 236px"
                        className="h-[84px] w-full rounded-[10px]"
                    />
                    <span className={cn('mt-3 block truncate text-[15px] leading-tight font-bold', TITLE)}>{lounge.name}</span>
                    <span className="mt-2.5 flex items-baseline justify-between gap-3">
                        <span className={cn('min-w-0 truncate text-[13px]', TERMINAL)}>{pause}{terminalName}</span>
                        {price && (
                            <span className={cn('shrink-0 text-[13px] whitespace-nowrap', MUTED)}>
                                {pause}
                                {t.rich('fromPrice', {
                                    price,
                                    big: chunks => <span className={cn('text-[18px] font-bold', TITLE)}>{chunks}</span>,
                                })}
                            </span>
                        )}
                    </span>
                </span>
                {side && pause}
                <TicketStub
                    note={side && t(side === 'after' ? 'afterSecurity' : 'beforeSecurity')}
                    noteClassName="uppercase"
                    barcodeClassName="dark:text-slate-300/75"
                />
                <span className="sr-only">{' '}{tAll('flights.referrals.opensNewTab')}</span>
            </a>
        </li>
    );
}
