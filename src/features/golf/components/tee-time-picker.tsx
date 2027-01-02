'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, CalendarCheck, ChevronLeft, ChevronRight, Moon, Sun, Sunrise } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { Link, useRouter } from '@/i18n/navigation';
import { Skeleton } from '@/shared/components/ui/skeleton';
import { cn } from '@/shared/lib/cn';
import { useUserCurrency } from '@/shared/stores/search.store';
import { fetchTeeTimeQuote, fetchTeeTimes } from '@/features/golf/api/golf.api';
import { AskTeeTimesButton } from '@/features/golf/components/ask-tee-times-button';
import { BookOnPartner } from '@/features/golf/components/partner-booking';
import { eachDay } from '@/features/golf/lib/calendar';
import { clockTime, money, teeTimeLabels } from '@/features/golf/lib/format';
import { fits, minPlayers, mixedHoles, partnerWindow } from '@/features/golf/lib/partner';
import { groupByPeriod, lowestPriced } from '@/features/golf/lib/tee-time-periods';
import type { GolfCourse, TeeTimeDay, TeeTimeOffer, TeeTimeQuote } from '@/features/golf/types';

export interface TeeTimeSelection {
    date?:    string;
    players?: number;
    /** A tee time id. */
    time?:    string;
}

type State = { status: 'loading' } | { status: 'error' } | { status: 'ready'; day: TeeTimeDay };
type Quote = { status: 'none' | 'loading' | 'gone' } | { status: 'ready'; quote: TeeTimeQuote };

const PARTY = [1, 2, 3, 4];

const PERIOD_ICON = { morning: Sunrise, afternoon: Sun, twilight: Moon } as const;

/** A chosen party size, day or time: the brand's gradient, as every chosen control on v2 is. */
const CHOSEN = 'border-transparent bg-linear-to-r from-blue-600 to-cyan-500 text-white shadow-[0_8px_20px_-8px_rgba(var(--brand-rgb,37,99,235),.6)]';
const IDLE = 'border-slate-200 text-slate-800 hover:border-slate-400 dark:border-white/10 dark:text-slate-100 dark:hover:border-white/30';
/** A partner's tee time: shown, not picked (spec 2026-12-29-golf-deemples-only §5), so it has no hover. */
const STILL = 'border-slate-200 text-slate-800 dark:border-white/10 dark:text-slate-100';

/** A date on the course's clock, which must not move with the visitor's zone; hence UTC. */
const utcDate = (date: string) => {
    const [y, m, d] = date.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d));
};

/**
 * One row that scrolls sideways, with arrows where there is room for them and a swipe everywhere.
 * `focusKey` names the child (by `data-key`) to bring into the middle of the row: scrolled by hand
 * rather than with `scrollIntoView`, which would also drag the whole page down to the row on load.
 */
function SideScroller({ children, focusKey, prevLabel, nextLabel }: {
    children: React.ReactNode;
    focusKey?: string;
    prevLabel: string;
    nextLabel: string;
}) {
    const ref = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const row = ref.current;
        if (!row || !focusKey) return;
        const el = row.querySelector<HTMLElement>(`[data-key="${focusKey}"]`);
        if (!el) return;
        row.scrollTo?.({ left: el.offsetLeft - row.clientWidth / 2 + el.offsetWidth / 2, behavior: 'smooth' });
    }, [focusKey]);

    const page = (direction: number) => {
        const row = ref.current;
        row?.scrollBy?.({ left: direction * row.clientWidth * 0.8, behavior: 'smooth' });
    };
    const arrow = 'hidden h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full text-slate-500 transition-colors hover:bg-slate-100 sm:flex dark:text-slate-300 dark:hover:bg-white/10';

    return (
        <div className="flex items-center gap-1">
            <button type="button" aria-label={prevLabel} onClick={() => page(-1)} className={arrow}><ChevronLeft size={18} /></button>
            <div ref={ref} className="relative flex min-w-0 flex-1 snap-x gap-2 overflow-x-auto py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {children}
            </div>
            <button type="button" aria-label={nextLabel} onClick={() => page(1)} className={arrow}><ChevronRight size={18} /></button>
        </div>
    );
}

/**
 * The course page's "Book a tee time" band (spec 2026-11-04-golf-tee-times §6, booked per api-v2
 * CONTEXT.md "Golf Booking"): a row of days, a party size, the open times in one sideways row priced
 * all-in per player in the visitor's currency, and the way to book the one picked.
 *
 * Prices come from api-v2 already converted, and are asked for again whenever the header currency
 * changes; the browser never converts. The total comes from the same quote the checkout charges, not
 * from multiplying the per-player figure, which rounding would put a unit out. The picked day, party
 * and time live in the address, so a link can be shared and a visitor sent to sign in comes back to
 * the same choice.
 *
 * A partner's course (api-v2 CONTEXT.md, "Partner Course"; spec 2026-12-29-golf-deemples-only §5) is
 * booked and paid on the partner's site, where the golfer picks the time: here its days and tee times
 * are shown with their prices, closed days and times the party cannot have greyed, and nothing is
 * picked, quoted or asked of our team. One "Book on {partner}" stands where the picked round would,
 * whatever the day holds, or if it did not load.
 */
export function TeeTimePicker({ course, initial = {}, onSelection }: {
    course: GolfCourse;
    initial?: TeeTimeSelection;
    /** Told the day on show and the party, so the page can offer the rest of the trip around them. */
    onSelection?: (s: { date?: string; players: number }) => void;
}) {
    const t = useTranslations('golf');
    const locale = useLocale();
    const router = useRouter();
    const currency = useUserCurrency();
    const partner = course.partner ?? null;
    const isPartner = partner !== null;

    const [players, setPlayers] = useState(initial.players ?? 2);
    // Undefined until the visitor picks one: api-v2 then answers its first day with a tee time.
    const [date, setDate] = useState<string | undefined>(initial.date);
    // A partner's tee time is not picked here, so a link's `time` means nothing on its course.
    const [picked, setPicked] = useState<string | undefined>(isPartner ? undefined : initial.time);
    const [state, setState] = useState<State>({ status: 'loading' });
    const [quote, setQuote] = useState<Quote>({ status: 'none' });
    const [attempt, setAttempt] = useState(0);
    const loaded = useRef(false);
    // The day last answered. Once api-v2 has chosen one, a change of party or currency asks about that
    // same day again rather than letting it choose afresh.
    const answeredDate = useRef<string | undefined>(initial.date);
    // What the day strip spans. Kept across reloads of the times, so it does not blink away while they load.
    const [range, setRange] = useState<{ first: string; last: string } | null>(null);
    // Which of those days have tee times, kept the same way; null when api-v2 does not say.
    const [openDates, setOpenDates] = useState<string[] | null>(null);

    useEffect(() => {
        let cancelled = false;
        setState({ status: 'loading' });
        fetchTeeTimes(course.slug, { date: date ?? answeredDate.current, players, currency })
            .then((day) => {
                if (cancelled) return;
                answeredDate.current = day.date;
                setState({ status: 'ready', day });
                setRange({ first: day.firstDate, last: day.lastDate });
                setOpenDates(day.openDates ?? null);
                // A picked time that is no longer listed (taken, or another day), or that this party
                // no longer fits (too few spots, or under a partner's minimum), is let go.
                setPicked((id) => {
                    const offer = id ? day.teeTimes.find((tt) => tt.id === id) : undefined;
                    return offer && fits(offer, players) ? id : undefined;
                });
            })
            .catch(() => {
                if (cancelled) return;
                setState({ status: 'error' });
                // With nothing back from the partner, its days are still known: every day of its window,
                // so the golfer can try another (spec §9).
                if (isPartner) setRange((r) => r ?? partnerWindow(course.timezone, course.bookingWindowDays, new Date()));
            });
        return () => { cancelled = true; };
    }, [course.slug, course.timezone, course.bookingWindowDays, isPartner, date, players, currency, attempt]);

    const day = state.status === 'ready' ? state.day : null;
    const shownDate = day?.date ?? date;

    useEffect(() => {
        onSelection?.({ date: shownDate, players });
    }, [shownDate, players, onSelection]);

    // The address follows the choice, once there is a day to name.
    useEffect(() => {
        if (!day) return;
        if (!loaded.current && !initial.date && !initial.time && players === (initial.players ?? 2) && !picked) {
            loaded.current = true;
            return;
        }
        loaded.current = true;
        const qs = new URLSearchParams({ date: day.date, players: String(players) });
        if (picked) qs.set('time', picked);
        router.replace(`/golf/${course.slug}?${qs.toString()}`, { scroll: false });
    }, [day, players, picked]); // eslint-disable-line react-hooks/exhaustive-deps

    // The exact total for the time picked, from the figures checkout will charge. A partner's tee
    // time is not ours to quote: its price came with it.
    useEffect(() => {
        if (!picked || isPartner) { setQuote({ status: 'none' }); return; }
        let cancelled = false;
        setQuote({ status: 'loading' });
        fetchTeeTimeQuote(picked, { players, currency })
            .then((q) => { if (!cancelled) setQuote({ status: 'ready', quote: q }); })
            .catch(() => { if (!cancelled) setQuote({ status: 'gone' }); });
        return () => { cancelled = true; };
    }, [picked, players, currency, isPartner]);

    const dateLocale = locale === 'en' ? 'en-GB' : locale;
    const formats = useMemo(() => ({
        full:    new Intl.DateTimeFormat(dateLocale, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }),
        short:   new Intl.DateTimeFormat(dateLocale, { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }),
        weekday: new Intl.DateTimeFormat(dateLocale, { weekday: 'short', timeZone: 'UTC' }),
        month:   new Intl.DateTimeFormat(dateLocale, { month: 'short', timeZone: 'UTC' }),
    }), [dateLocale]);

    const price = (offer: TeeTimeOffer) =>
        offer.allInPerPlayer != null && offer.currency
            ? money(offer.allInPerPlayer, offer.currency, locale)
            : t('teeTimes.priceOnRequest');

    const days = useMemo(() => (range ? eachDay(range.first, range.last) : []), [range]);
    const isOpen = (d: string) => !openDates || openDates.includes(d);
    /** No tee times anywhere in the course's window: nothing to pick, only to ask for. */
    const noneAtAll = openDates !== null && openDates.length === 0;
    /** The next day after the one on show that has tee times, to offer when this one has none. */
    const nextOpen = shownDate ? openDates?.find((d) => d > shownDate) : undefined;
    /** What the support chat opens with when a visitor asks for a tee time none of the listed ones fit. */
    const requestDraft = t('teeTimes.requestDraft', {
        course: course.name,
        date:   shownDate ? formats.full.format(utcDate(shownDate)) : t('teeTimes.anyDay'),
        count:  players,
    });
    const pickedOffer = day?.teeTimes.find((tt) => tt.id === picked);
    /** The cheapest bookable time of each part of the day, marked so the bargain is easy to see. */
    const cheapest = useMemo(() => lowestPriced((day?.teeTimes ?? []).filter((o) => fits(o, players)), players), [day, players]);
    /** When the picked round can still be cancelled for a full refund, on the course's clock. */
    const cancelBy = quote.status === 'ready' && quote.quote.freeCancelUntil && new Date(quote.quote.freeCancelUntil) > new Date()
        ? teeTimeLabels(quote.quote.freeCancelUntil, quote.quote.timezone, locale)
        : null;
    const hasTimes = !!day && day.teeTimes.length > 0;
    // A partner's day with 9- and 18-hole tee times names each one's holes.
    const showHoles = !!day && mixedHoles(day.teeTimes);
    // The lines above the times stay up while they reload, so the row under them does not jump.
    const showIntro = hasTimes || (range !== null && state.status === 'loading');
    /** The one price per player when every bookable time costs the same: shown once, not on each time. */
    const commonPrice = useMemo(() => {
        const bookable = (day?.teeTimes ?? []).filter((o) => o.allInPerPlayer != null && fits(o, players));
        const first = bookable[0];
        return first && bookable.every((o) => o.allInPerPlayer === first.allInPerPlayer && o.currency === first.currency) ? first : null;
    }, [day, players]);

    /** What the times area says above the times: the one price, or that each time has its own. A
        partner's price is the partner's, with the extras it requires. */
    const priceLine = partner
        ? commonPrice
            ? t('teeTimes.partner.onePrice', { price: price(commonPrice), partner: partner.name })
            : t('teeTimes.partner.priceNote', { partner: partner.name })
        : commonPrice
            ? t('teeTimes.onePrice', { price: price(commonPrice), count: players })
            : t('teeTimes.priceNote', { count: players });

    const summaryText = pickedOffer && shownDate
        ? t('teeTimes.summary', {
            date:  formats.short.format(utcDate(shownDate)),
            time:  clockTime(pickedOffer.localTime, locale),
            count: players,
        })
        : null;

    return (
        <section aria-labelledby="tee-times-title" className="rounded-2xl bg-white p-4 shadow-sm sm:p-6 dark:bg-slate-900">
            <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
                <h2 id="tee-times-title" className="text-lg font-bold text-slate-900 md:text-xl dark:text-slate-50">{t('teeTimes.title')}</h2>
                <div className="flex items-center gap-1 rounded-full bg-slate-100 p-1 dark:bg-white/5" role="group" aria-label={t('teeTimes.players')}>
                    <span className="px-2 text-xs text-slate-500 dark:text-slate-400">{t('teeTimes.players')}</span>
                    {PARTY.map((n) => (
                        <button
                            key={n}
                            type="button"
                            aria-pressed={players === n}
                            onClick={() => setPlayers(n)}
                            className={cn('h-8 w-8 cursor-pointer rounded-full text-sm font-semibold transition-colors',
                                players === n ? CHOSEN : 'text-slate-700 hover:bg-white dark:text-slate-200 dark:hover:bg-white/10')}
                        >{n}</button>
                    ))}
                </div>
            </div>

            {days.length > 0 && (
                <div className="mt-4">
                    <SideScroller focusKey={shownDate} prevLabel={t('teeTimes.earlierDays')} nextLabel={t('teeTimes.laterDays')}>
                        {days.map((d) => {
                            const chosen = d === shownDate;
                            // A day with no tee times is shown, so the week keeps its shape, but cannot be
                            // picked; the one on show stays as it is even when it has none.
                            const closed = !chosen && !isOpen(d);
                            return (
                                <button
                                    key={d}
                                    data-key={d}
                                    type="button"
                                    aria-pressed={chosen}
                                    aria-label={closed ? `${formats.full.format(utcDate(d))}, ${t('teeTimes.noTimesThatDay')}` : formats.full.format(utcDate(d))}
                                    disabled={closed}
                                    onClick={() => { setDate(d); setPicked(undefined); }}
                                    className={cn(
                                        'flex w-14 shrink-0 cursor-pointer snap-start flex-col items-center rounded-xl border py-1.5 transition-colors',
                                        'disabled:cursor-not-allowed disabled:border-transparent disabled:bg-slate-50 disabled:opacity-50 dark:disabled:bg-white/5',
                                        chosen ? CHOSEN : IDLE,
                                    )}
                                >
                                    <span className={cn('text-[11px]', chosen ? 'opacity-90' : 'text-slate-500 dark:text-slate-400')}>{formats.weekday.format(utcDate(d))}</span>
                                    <span className="text-base leading-tight font-semibold">{Number(d.slice(8))}</span>
                                    <span className={cn('text-[10px]', chosen ? 'opacity-90' : 'text-slate-500 dark:text-slate-400')}>{formats.month.format(utcDate(d))}</span>
                                    {/* Green under each day with tee times, where api-v2 says which those are. */}
                                    <span aria-hidden className={cn('mt-1 h-1 w-4 rounded-full',
                                        openDates && isOpen(d) ? (chosen ? 'bg-white' : 'bg-emerald-500') : 'bg-transparent')} />
                                </button>
                            );
                        })}
                    </SideScroller>
                </div>
            )}

            <div className="mt-5 lg:grid lg:grid-cols-[minmax(0,1fr)_18rem] lg:items-start lg:gap-6">
                <div className="min-w-0">
                    {showIntro && (
                        <p className="mb-3 text-sm text-slate-600 dark:text-slate-300">{priceLine}</p>
                    )}

                    {state.status === 'loading' && (
                        <div className="flex flex-wrap gap-2 py-1">
                            {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-10 w-24 rounded-full" />)}
                        </div>
                    )}

                    {state.status === 'error' && (
                        <div className="space-y-2 py-4 text-sm text-slate-600 dark:text-slate-300">
                            <p>{t('teeTimes.loadError')}</p>
                            <button type="button" onClick={() => setAttempt((a) => a + 1)} className="cursor-pointer font-semibold underline">{t('retry')}</button>
                        </div>
                    )}

                    {day && day.teeTimes.length === 0 && (
                        <div className="flex flex-col gap-4 py-2">
                            <div className="space-y-3">
                                <p className="text-sm text-slate-600 dark:text-slate-300">
                                    {noneAtAll ? t('teeTimes.noneListed') : t('teeTimes.none')}
                                </p>
                                {nextOpen && (
                                    <button
                                        type="button"
                                        onClick={() => { setDate(nextOpen); setPicked(undefined); }}
                                        className={cn('inline-flex h-10 cursor-pointer items-center gap-2 rounded-full border px-4 text-sm font-semibold', IDLE)}
                                    >
                                        {t('teeTimes.nextOpen', { date: formats.short.format(utcDate(nextOpen)) })}
                                        <ArrowRight size={15} aria-hidden />
                                    </button>
                                )}
                            </div>
                            {/* Nothing listed to fit: the team can still ask the course, as it does for a course
                                with no tee times online. The chat opens with the course, day and party filled in.
                                Not on a partner's course, whose times only the partner has. */}
                            {!partner && (
                                <div className="w-full sm:w-80">
                                    <p className="mb-2 text-xs font-medium text-slate-700 dark:text-slate-200">{t('teeTimes.requestLead')}</p>
                                    <AskTeeTimesButton draft={requestDraft} label={t('teeTimes.request')} />
                                </div>
                            )}
                        </div>
                    )}

                    {day && day.teeTimes.length > 0 && (
                        // One row of chips per part of the day, as a restaurant's table times are shown: the
                        // time is the choice, so it is the chip; a price only where the times differ in price.
                        <div className="divide-y divide-slate-100 dark:divide-white/10">
                            {groupByPeriod(day.teeTimes).map(({ period, offers }) => {
                                const Icon = PERIOD_ICON[period];
                                return (
                                    <div key={period} role="group" aria-label={t(`teeTimes.period.${period}`)}
                                        className="flex flex-col gap-2 py-3 first:pt-0 sm:flex-row sm:items-start sm:gap-4">
                                        <p className="flex w-28 shrink-0 items-center gap-1.5 pt-2 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                                            <Icon size={14} aria-hidden />
                                            {t(`teeTimes.period.${period}`)}
                                        </p>
                                        <div className="flex flex-wrap gap-2">
                                            {offers.map((offer) => {
                                                const chosen = offer.id === picked;
                                                const under = players < minPlayers(offer);
                                                // Too few spots for this party, under a partner's minimum, or no price to charge:
                                                // shown, not bookable.
                                                const unavailable = !fits(offer, players) || offer.allInPerPlayer == null;
                                                const best = !unavailable && cheapest.has(offer.id);
                                                const few = !unavailable && offer.spotsLeft <= 2;
                                                const chip = 'relative inline-flex min-h-10 items-center gap-2 rounded-full border px-4 py-1.5 text-sm font-semibold';
                                                const body = (
                                                    <>
                                                        <span className={cn(isPartner && unavailable && 'line-through')}>{clockTime(offer.localTime, locale)}</span>
                                                        {showHoles && offer.partner?.holes != null && (
                                                            <span className={cn('text-xs font-medium', chosen ? 'opacity-90' : 'text-slate-500 dark:text-slate-400')}>
                                                                {t('holes', { holes: offer.partner.holes })}
                                                            </span>
                                                        )}
                                                        {!commonPrice && offer.allInPerPlayer != null && (
                                                            <span className={cn('text-xs font-medium', chosen ? 'opacity-90' : best ? 'text-emerald-700 dark:text-emerald-300' : 'text-slate-500 dark:text-slate-400')}>
                                                                {price(offer)}
                                                            </span>
                                                        )}
                                                        {under && (
                                                            <span className="text-[11px] font-medium">{t('teeTimes.partner.minPlayers', { count: minPlayers(offer) })}</span>
                                                        )}
                                                        {few && (
                                                            <span className={cn('text-[11px] font-medium', chosen ? 'opacity-90' : 'text-amber-600 dark:text-amber-400')}>
                                                                {t('teeTimes.spotsLeft', { count: offer.spotsLeft })}
                                                            </span>
                                                        )}
                                                        {best && <span className="sr-only">{t('teeTimes.lowest')}</span>}
                                                    </>
                                                );
                                                // A partner's time is picked on its site: shown here, never picked.
                                                if (partner) {
                                                    return (
                                                        <div
                                                            key={offer.id}
                                                            data-key={offer.id}
                                                            aria-disabled={unavailable || undefined}
                                                            className={cn(
                                                                chip, STILL,
                                                                best && 'border-emerald-400 dark:border-emerald-400/60',
                                                                unavailable && 'border-dashed font-normal opacity-45',
                                                            )}
                                                        >{body}</div>
                                                    );
                                                }
                                                return (
                                                    <button
                                                        key={offer.id}
                                                        data-key={offer.id}
                                                        type="button"
                                                        aria-pressed={chosen}
                                                        disabled={unavailable}
                                                        onClick={() => setPicked(chosen ? undefined : offer.id)}
                                                        className={cn(
                                                            chip, 'cursor-pointer transition',
                                                            'disabled:cursor-not-allowed disabled:border-dashed disabled:font-normal disabled:opacity-45 disabled:line-through',
                                                            chosen ? CHOSEN : cn(IDLE, best && 'border-emerald-400 dark:border-emerald-400/60'),
                                                        )}
                                                    >{body}</button>
                                                );
                                            })}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>

                {/* The choice and the way to book it: beside the times on a wide screen, held at the bottom of
                    the screen on a phone once a time is picked. On a partner's course, the way to its site,
                    always there, since nothing is picked here. */}
                <aside
                    aria-label={t('teeTimes.yourRound')}
                    className={cn(
                        'sticky bottom-3 z-10 mt-4 rounded-2xl border border-slate-200 bg-white/95 p-4 shadow-lg backdrop-blur lg:top-24 lg:bottom-auto lg:mt-0 lg:shadow-sm dark:border-white/10 dark:bg-slate-800/95',
                        !picked && !partner && 'hidden lg:block',
                    )}
                >
                    {partner ? (
                        <>
                            <BookOnPartner partner={partner} city={course.city} date={shownDate} className="w-full" />
                            <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
                                {t('teeTimes.partner.bookNote', { partner: partner.name })}
                            </p>
                        </>
                    ) : summaryText ? (
                        <>
                            <p className="flex items-start gap-2 text-sm font-semibold text-slate-900 dark:text-slate-50">
                                <CalendarCheck size={16} aria-hidden className="mt-0.5 shrink-0 text-blue-600 dark:text-blue-300" />
                                {summaryText}
                            </p>
                            {cancelBy && <p className="mt-1 text-xs font-medium text-emerald-700 dark:text-emerald-300">{t('teeTimes.freeCancelBy', cancelBy)}</p>}
                            <div className="mt-3 flex items-end justify-between gap-3 border-t border-slate-100 pt-3 lg:flex-col lg:items-stretch dark:border-white/10">
                                <div>
                                    {quote.status === 'loading' && <Skeleton className="h-7 w-28 rounded-lg" />}
                                    {quote.status === 'ready' && (
                                        <p>
                                            <span className="block text-[11px] text-slate-500 dark:text-slate-400">{t('teeTimes.total')}</span>
                                            <span className="text-xl font-bold text-slate-900 dark:text-slate-50">{money(quote.quote.total, quote.quote.currency, locale)}</span>
                                        </p>
                                    )}
                                </div>
                                {quote.status === 'gone' ? (
                                    <p className="text-sm text-slate-600 dark:text-slate-300">{t('teeTimes.justGone')}</p>
                                ) : (
                                    <Link
                                        href={`/golf/${course.slug}/book?teeTime=${picked}&players=${players}&date=${shownDate}`}
                                        aria-disabled={quote.status !== 'ready'}
                                        className={cn(
                                            'inline-flex h-12 items-center justify-center gap-2 rounded-full bg-linear-to-r from-blue-600 to-cyan-500 px-7 text-sm font-semibold text-white shadow-lg shadow-blue-600/30 transition-[filter] duration-150 hover:brightness-110',
                                            quote.status !== 'ready' && 'pointer-events-none opacity-60',
                                        )}
                                    >
                                        {t('teeTimes.book')} <ArrowRight size={16} aria-hidden />
                                    </Link>
                                )}
                            </div>
                            <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">{t('teeTimes.chargedAfter')}</p>
                        </>
                    ) : (
                        <>
                            <p className="text-sm font-semibold text-slate-900 dark:text-slate-50">{t('teeTimes.pickHint')}</p>
                            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                                {t('teeTimes.freeCancelHours', { count: course.freeCancelHours })}
                            </p>
                            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">{t('teeTimes.chargedAfter')}</p>
                        </>
                    )}
                </aside>
            </div>
        </section>
    );
}
