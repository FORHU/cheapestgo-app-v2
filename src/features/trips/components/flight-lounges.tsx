'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import { Sofa } from 'lucide-react';
import { groupSegmentsIntoSlices } from '@/features/flights/lib/flight-utils';
import { AirportGroup, loungesTitleKey } from '@/features/referrals/components/airport-lounges';
import { useBookedLounges } from '@/features/referrals/hooks/useBookedLounges';
import { bookedDepartures, isStillAhead } from '@/features/referrals/lib/booked-lounges';
import { REFERRAL_PARTNERS } from '@/features/referrals/lib/partners';
import type { FlightBooking } from '@/shared/types';
import { bookingItinerary } from '../lib/booking-itinerary';
import { DetailPanel, MUTED } from './booking-card-parts';

/**
 * The airport lounges on a booked flight's own page, as its confirmation showed them
 * (`trip-lounges.tsx`): LoungePair's at the airports still to be left, the traveller's own terminal
 * first. Once they have flown out only the way home is left, and after that nothing. Nothing is
 * drawn until there are lounges to show.
 */
export function FlightLounges({ booking }: { booking: FlightBooking }) {
    const t = useTranslations('flights.lounges');
    const now = Date.now();
    const departures = bookedDepartures(groupSegmentsIntoSlices(bookingItinerary(booking).segments));
    const groups = useBookedLounges(departures.filter(d => isStillAhead(d, now)));

    if (groups.length === 0) return null;

    return (
        <DetailPanel title={t(loungesTitleKey(groups.map(g => g.group)))} icon={Sofa}>
            <p className={`mb-5 text-[14px] ${MUTED}`}>{t('disclaimer', { partner: REFERRAL_PARTNERS.loungepair.name })}</p>
            <div className="space-y-6">
                {groups.map(({ group, terminal }) => (
                    <AirportGroup key={group.airport} group={group} terminal={terminal} placement="trip_page" />
                ))}
            </div>
        </DetailPanel>
    );
}
