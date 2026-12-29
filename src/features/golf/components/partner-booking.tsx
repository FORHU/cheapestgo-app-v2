'use client';

import { ArrowUpRight } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import type { Locale } from '@/i18n/routing';
import { cn } from '@/shared/lib/cn';
import { trackReferralLinkClicked } from '@/features/referrals/lib/analytics';
import { partnerRedirectHref } from '@/features/referrals/lib/partners';
import type { CoursePartner } from '@/features/golf/types';

/**
 * "Book on Deemples ↗". A partner course's tee times are booked and paid on the partner's site
 * (api-v2 CONTEXT.md, "Partner Course"): this opens our redirect page (`/go/deemples`) in a new
 * tab, which adds our tags and goes on to the course's page there. The click is counted as every
 * referral link's is (`referral_link_clicked`, placement `course_page`).
 */
export function BookOnPartner({ partner, city, date, className }: {
    partner: CoursePartner;
    /** The course's city, for the click's record; empty when the partner gave none. */
    city: string;
    /** The day the golfer was looking at, for the click's record. */
    date?: string;
    className?: string;
}) {
    const t = useTranslations('golf.teeTimes.partner');
    const locale = useLocale() as Locale;
    return (
        <a
            href={partnerRedirectHref(partner.id, partner.bookUrl, locale, 'course_page')}
            target="_blank"
            rel="sponsored noopener"
            onClick={() => trackReferralLinkClicked({
                partner:   partner.id,
                category:  'golf_tee_time',
                placement: 'course_page',
                city:      city || null,
                checkIn:   date ?? null,
                checkOut:  null,
            })}
            className={cn(
                'inline-flex h-12 items-center justify-center gap-2 rounded-full bg-linear-to-r from-blue-600 to-cyan-500 px-7 text-sm font-semibold text-white shadow-lg shadow-blue-600/30 transition-[filter] duration-150 hover:brightness-110',
                className,
            )}
        >
            {t('book', { partner: partner.name })} <ArrowUpRight size={16} aria-hidden />
            <span className="sr-only">{t('newTab')}</span>
        </a>
    );
}
