'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import type { Palette } from '@/features/checkout/lib/palette';
import { AirportGroup, loungesTitleKey } from '@/features/referrals/components/airport-lounges';
import { useBookedLounges } from '@/features/referrals/hooks/useBookedLounges';
import { bookedDepartures } from '@/features/referrals/lib/booked-lounges';
import { REFERRAL_PARTNERS } from '@/features/referrals/lib/partners';
import type { NormalizedSegment } from '@/shared/types';

/**
 * The airport lounges, offered once the flight is paid for: LoungePair's at each airport the trip
 * leaves from, the same cards as under the flight results. The airline has said which terminal the
 * flight leaves from by now, so the lounges there come first.
 *
 * Every card opens LoungePair in a new tab, so the receipt stays where it is: it lives in the
 * page's state, and leaving would lose it. For the same reason there is no link to the page that
 * compares them. Nothing is drawn until there are lounges to show.
 */
export function TripLounges({ palette, slices }: { palette: Palette; slices: NormalizedSegment[][] }) {
    const t = useTranslations('flights.lounges');
    const groups = useBookedLounges(bookedDepartures(slices));

    if (groups.length === 0) return null;

    return (
        // Past a hairline, as "Complete your trip" above it is, with the same heading.
        <section className="no-print" aria-labelledby="trip-lounges-title" style={{ marginTop: 36, paddingTop: 24, borderTop: `1px solid ${palette.hairline}` }}>
            <h2 id="trip-lounges-title" style={{ fontSize: 15, fontWeight: 600, color: palette.title, margin: 0 }}>
                {t(loungesTitleKey(groups.map(g => g.group)))}
            </h2>
            <p style={{ fontSize: 13, color: palette.muted, margin: '2px 0 18px' }}>
                {t('disclaimer', { partner: REFERRAL_PARTNERS.loungepair.name })}
            </p>
            <div style={{ display: 'grid', gap: 24 }}>
                {groups.map(({ group, terminal }) => (
                    <AirportGroup key={group.airport} group={group} terminal={terminal} placement="booking_confirmed" />
                ))}
            </div>
        </section>
    );
}
