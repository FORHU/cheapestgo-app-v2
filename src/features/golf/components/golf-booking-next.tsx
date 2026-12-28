'use client';

import { useState } from 'react';
import { CalendarPlus, Check, Download, LifeBuoy, MapPin } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { env } from '@/shared/lib/env';
import { cn } from '@/shared/lib/cn';
import { useSupportWidget } from '@/features/support/lib/supportWidget.store';
import { bookingTimeline } from '@/features/golf/lib/booking-timeline';
import { courseMapUrl, teeTimeIcs } from '@/features/golf/lib/tee-time-ics';
import type { GolfBooking } from '@/features/golf/types';

const OUTLINE = 'inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-full border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 transition hover:border-blue-400 hover:text-blue-600 disabled:cursor-wait disabled:opacity-60 dark:border-white/10 dark:bg-white/5 dark:text-slate-200';

/** Hands the browser a file it was given as a blob, under a name of our choosing. */
function save(blob: Blob, filename: string) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
}

/**
 * What a golfer needs between booking and the round, from data we hold and nothing more: where the
 * booking stands, where the course is, the receipt once the card was charged, the tee time in their
 * calendar once confirmed, and how to reach us.
 */
export function GolfBookingNext({ booking: b }: { booking: GolfBooking }) {
    const t = useTranslations('golf.booking');
    const requestSupport = useSupportWidget((s) => s.requestOpen);
    const [downloading, setDownloading] = useState(false);
    const [receiptFailed, setReceiptFailed] = useState(false);
    const steps = bookingTimeline(b.status, b.startsAt);
    const live = b.status === 'requested' || b.status === 'confirmed';

    const downloadReceipt = async () => {
        setDownloading(true);
        setReceiptFailed(false);
        try {
            const res = await fetch(`${env.NEXT_PUBLIC_API_URL}/golf/bookings/${encodeURIComponent(b.reference)}/receipt`, { credentials: 'include' });
            if (!res.ok) throw new Error(`receipt ${res.status}`);
            save(await res.blob(), `Receipt-${b.reference}.pdf`);
        } catch {
            setReceiptFailed(true);
        } finally {
            setDownloading(false);
        }
    };

    const addToCalendar = () => {
        const ics = teeTimeIcs({
            reference: b.reference,
            startsAt:  b.startsAt,
            course:    b.course.name,
            location:  [b.course.name, b.course.address, b.course.city, b.course.country].filter(Boolean).join(', '),
            players:   b.players,
            url:       window.location.href,
        });
        save(new Blob([ics], { type: 'text/calendar;charset=utf-8' }), `tee-time-${b.reference}.ics`);
    };

    return (
        <div className="space-y-5">
            {steps && (
                <section aria-labelledby="golf-timeline" className="border-t border-slate-100 pt-5 dark:border-white/10">
                    <h3 id="golf-timeline" className="mb-3 text-sm font-semibold text-slate-900 dark:text-slate-50">{t('timeline.title')}</h3>
                    <ol className="grid gap-2 sm:grid-cols-4">
                        {steps.map(({ step, state }) => (
                            <li
                                key={step}
                                aria-current={state === 'current' ? 'step' : undefined}
                                className={cn(
                                    'flex items-center gap-2 rounded-xl px-3 py-2 text-xs sm:flex-col sm:items-start',
                                    state === 'done' && 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
                                    state === 'current' && 'bg-blue-500/10 font-semibold text-blue-700 dark:text-blue-300',
                                    state === 'upcoming' && 'bg-slate-100 text-slate-500 dark:bg-white/5 dark:text-slate-400',
                                )}
                            >
                                <span className={cn('flex size-5 shrink-0 items-center justify-center rounded-full border text-[10px]',
                                    state === 'done' ? 'border-emerald-500 bg-emerald-500 text-white' : 'border-current')}>
                                    {state === 'done' ? <Check size={12} aria-hidden /> : null}
                                </span>
                                <span>{t(`timeline.${step}`)}</span>
                                <span className="sr-only">{t(`timeline.state.${state}`)}</span>
                            </li>
                        ))}
                    </ol>
                </section>
            )}

            {live && (
                <section aria-labelledby="golf-where" className="border-t border-slate-100 pt-5 dark:border-white/10">
                    <h3 id="golf-where" className="mb-2 text-sm font-semibold text-slate-900 dark:text-slate-50">{t('where.title')}</h3>
                    <p className="flex items-start gap-2 text-sm text-slate-600 dark:text-slate-300">
                        <MapPin size={16} className="mt-0.5 shrink-0 text-blue-500" aria-hidden />
                        <span>
                            {b.course.name}
                            <br />
                            {[b.course.address, `${b.course.city}, ${b.course.country}`].filter(Boolean).join(' · ')}
                        </span>
                    </p>
                    <a href={courseMapUrl(b.course)} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block text-sm font-medium text-blue-600 hover:underline dark:text-blue-400">
                        {t('where.openMap')}
                    </a>
                </section>
            )}

            <section aria-labelledby="golf-documents" className="space-y-3 border-t border-slate-100 pt-5 dark:border-white/10">
                <h3 id="golf-documents" className="text-sm font-semibold text-slate-900 dark:text-slate-50">{t('documents.title')}</h3>
                <div className="flex flex-wrap gap-2">
                    {b.receipt ? (
                        <button type="button" onClick={() => void downloadReceipt()} disabled={downloading} className={OUTLINE}>
                            <Download size={15} aria-hidden />
                            {downloading ? t('documents.receiptLoading') : t(b.receipt === 'refunded' ? 'documents.receiptRefunded' : 'documents.receipt')}
                        </button>
                    ) : null}
                    {b.status === 'confirmed' && (
                        <button type="button" onClick={addToCalendar} className={OUTLINE}>
                            <CalendarPlus size={15} aria-hidden /> {t('documents.calendar')}
                        </button>
                    )}
                    <button type="button" onClick={() => requestSupport(t('supportAsk', { reference: b.reference }))} className={OUTLINE}>
                        <LifeBuoy size={15} aria-hidden /> {t('documents.help')}
                    </button>
                </div>
                {receiptFailed && <p role="alert" className="text-sm text-rose-600 dark:text-rose-400">{t('documents.receiptError')}</p>}
                {!b.receipt && (b.status === 'held' || b.status === 'requested') && (
                    <p className="text-xs text-slate-500 dark:text-slate-400">{t('documents.receiptLater')}</p>
                )}
            </section>
        </div>
    );
}
