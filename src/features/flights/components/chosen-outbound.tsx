'use client';

import React from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Check } from 'lucide-react';
import type { FlightOffer } from '@/shared/types';
import { dayOffset, formatDateTime, formatTime } from '../lib/flight-utils';
import { AirlineBadge } from './flight-card-parts';

/** The outbound already chosen, above the returns sold with it, and the way to change it. */
export function ChosenOutbound({ offer, onChange }: {
    /** The offer as its outbound alone (`offerLeg`). */
    offer: FlightOffer;
    onChange: () => void;
}) {
    const t = useTranslations('flights');
    const locale = useLocale();
    const first = offer.segments[0];
    const last = offer.segments[offer.segments.length - 1];
    if (!first || !last) return null;
    const days = dayOffset(first.departure?.time, last.arrival?.time);

    return (
        <div className="mb-4 flex items-center gap-3 rounded-2xl border border-blue-500/40 bg-white px-4 py-3 dark:bg-slate-900">
            <AirlineBadge code={first.airline} name={first.airlineName || first.airline} className="size-8 md:size-11" />
            <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1 text-[12px] font-medium text-blue-600 dark:text-blue-400">
                    <Check size={13} aria-hidden />{t('itinerary.outbound')}
                </p>
                <p className="text-[14px] font-semibold text-slate-900 md:text-[16px] dark:text-slate-50">
                    {first.origin} → {last.destination}
                    {' · '}
                    <span className="whitespace-nowrap">
                        {formatTime(first.departure?.time)} – {formatTime(last.arrival?.time)}{days > 0 && ` +${days}`}
                    </span>
                </p>
                <p className="text-[12px] text-slate-500 dark:text-slate-400">
                    {first.airlineName || first.airline} · {offer.segments.map((s) => s.flightNumber).join(', ')} · {formatDateTime(first.departure?.time, locale)}
                </p>
            </div>
            <button
                type="button"
                onClick={onChange}
                className="min-h-11 shrink-0 px-2 text-[14px] font-semibold text-blue-600 transition-opacity hover:opacity-75 dark:text-blue-400"
            >
                {t('roundTrip.change')}
            </button>
        </div>
    );
}
