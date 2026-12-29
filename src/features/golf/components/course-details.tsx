'use client';

import { CalendarRange, CreditCard, ExternalLink, RotateCcw, Tag } from 'lucide-react';
import { useTranslations } from 'next-intl';
import Image from 'next/image';
import { formatCurrency } from '@/shared/lib/format';
import { SECTION_HEADING } from '@/shared/lib/layout';
import type { GolfCourse } from '@/features/golf/types';

/**
 * The course page's sections beyond the facts an admin types in: what a round here costs and how
 * booking works, the photographs, what to know before the day, the way there, and the questions a
 * golfer asks before paying. Everything said about this course is read off it (its fee, its free
 * cancellation, its booking window, its address); the rest is how our golf booking works
 * (api-v2 CONTEXT.md, "Golf Booking"), or general advice and said to be. A partner's course,
 * booked on the partner's site, is told none of how our own booking works.
 */

const CARD = 'rounded-2xl bg-white p-4 shadow-sm sm:p-5 dark:bg-slate-900';
const HEADING = `${SECTION_HEADING} mb-5 text-slate-900 dark:text-slate-50`;

/** Free cancellation as a golfer reads it: in days when it is whole days, otherwise in hours. */
function useFreeCancel(hours: number): string | null {
    const t = useTranslations('golf.glance');
    if (hours <= 0) return null;
    return hours % 24 === 0 ? t('freeCancelDays', { count: hours / 24 }) : t('freeCancelHours', { count: hours });
}

/**
 * Four facts near the top: the guide fee, free cancellation, how far ahead, and when the card is
 * charged. A partner's course says only its fee: the rest is how our own booking works, and the
 * partner's site sets its own (spec 2026-12-29-golf-deemples-only §5).
 */
export function CourseAtAGlance({ course: c }: { course: GolfCourse }) {
    const t = useTranslations('golf');
    const freeCancel = useFreeCancel(c.freeCancelHours);
    const ours = !c.partner;
    const items = [
        c.greenFeeFrom != null && { icon: Tag, title: `${t('fromLabel')} ${formatCurrency(c.greenFeeFrom, c.currency)}`, line: t('glance.perPlayer') },
        ours && freeCancel && { icon: RotateCcw, title: freeCancel, line: t('glance.freeCancelLine') },
        ours && c.bookable && { icon: CalendarRange, title: t('glance.window', { count: c.bookingWindowDays }), line: t('glance.windowLine') },
        ours && c.bookable && { icon: CreditCard, title: t('glance.charged'), line: t('glance.chargedLine') },
    ].filter(Boolean) as { icon: typeof Tag; title: string; line: string }[];
    if (items.length === 0) return null;

    return (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {items.map(({ icon: Icon, title, line }) => (
                <li key={title} className={`${CARD} flex items-start gap-3`}>
                    <span aria-hidden className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-300">
                        <Icon size={17} />
                    </span>
                    <span className="min-w-0">
                        <span className="block text-sm font-semibold text-slate-900 dark:text-slate-50">{title}</span>
                        <span className="mt-0.5 block text-xs text-slate-500 dark:text-slate-400">{line}</span>
                    </span>
                </li>
            ))}
        </ul>
    );
}

/** Every photograph after the cover, which the hero already shows large. */
export function CoursePhotos({ course: c }: { course: GolfCourse }) {
    const t = useTranslations('golf');
    const rest = c.imageUrls.slice(1);
    if (rest.length === 0) return null;
    return (
        <section aria-labelledby="course-photos">
            <h2 id="course-photos" className={HEADING}>{t('photosTitle')}</h2>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
                {rest.map((src, i) => (
                    <div key={src} className="relative aspect-[4/3] overflow-hidden rounded-2xl bg-slate-200 dark:bg-slate-800">
                        <Image src={src} alt={t('photoAlt', { name: c.name, n: i + 2 })} fill sizes="(min-width: 768px) 33vw, 50vw" className="object-cover" />
                    </div>
                ))}
            </div>
        </section>
    );
}

/**
 * What to know before the day: general advice, said to be, and how extras are added. A partner's
 * course keeps to the general advice: its extras and booking reference are the partner's.
 */
export function CourseGoodToKnow({ course: c }: { course: GolfCourse }) {
    const t = useTranslations('golf.goodToKnow');
    const items = c.partner ? (['arrive', 'dress'] as const) : (['arrive', 'dress', 'extras', 'reference'] as const);
    return (
        <section aria-labelledby="course-good-to-know">
            <h2 id="course-good-to-know" className={HEADING}>{t('title')}</h2>
            <ul className={`${CARD} max-w-3xl list-disc space-y-2 pl-9 text-sm leading-relaxed text-slate-700 sm:pl-10 dark:text-slate-300`}>
                {items.map((k) => <li key={k}>{t(k)}</li>)}
            </ul>
        </section>
    );
}

/**
 * The way to the course: Google Maps searched for its name and address. A search link rather than a
 * map drawn here, because a course has an address and no coordinates.
 */
export function courseMapHref(c: Pick<GolfCourse, 'name' | 'address' | 'city' | 'country'>): string {
    const query = [c.name, c.address ?? '', c.city, c.country].filter(Boolean).join(', ');
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

export function CourseMapLink({ course: c }: { course: GolfCourse }) {
    const t = useTranslations('golf');
    return (
        <a
            href={courseMapHref(c)}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold text-blue-600 hover:underline dark:text-blue-400"
        >
            {t('openMap')} <ExternalLink size={14} aria-hidden />
        </a>
    );
}

/**
 * The questions asked before paying, answered by how our golf booking works. Left out on a
 * partner's course, which is booked, charged and changed on the partner's site.
 */
export function CourseFaq({ course: c }: { course: GolfCourse }) {
    const t = useTranslations('golf.faq');
    if (c.partner) return null;
    const freeCancel = c.freeCancelHours > 0;
    const items: { q: string; a: string }[] = [
        { q: t('chargedQ'), a: t('chargedA') },
        { q: t('cancelQ'), a: freeCancel ? t('cancelA', { hours: c.freeCancelHours }) : t('cancelNoneA') },
        { q: t('groupQ'), a: t('groupA') },
        { q: t('changeQ'), a: t('changeA') },
    ];
    return (
        <section aria-labelledby="course-faq">
            <h2 id="course-faq" className={HEADING}>{t('title')}</h2>
            <div className="max-w-3xl divide-y divide-slate-100 rounded-2xl bg-white shadow-sm dark:divide-white/10 dark:bg-slate-900">
                {items.map(({ q, a }) => (
                    <details key={q} className="group px-4 py-3 sm:px-5">
                        <summary className="cursor-pointer list-none text-sm font-semibold text-slate-900 marker:hidden dark:text-slate-50 [&::-webkit-details-marker]:hidden">
                            <span className="flex items-center justify-between gap-4">
                                {q}
                                <span aria-hidden className="text-lg leading-none text-slate-400 transition-transform group-open:rotate-45">+</span>
                            </span>
                        </summary>
                        <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">{a}</p>
                    </details>
                ))}
            </div>
        </section>
    );
}
