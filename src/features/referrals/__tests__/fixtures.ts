import type { ReferralFlightOffer } from '@/shared/types';
import type { ReferralFlightsQuery } from '../api/referral-flights.api';

/** Manila to Incheon, one way, two adults: the search the page would send. */
export const QUERY: ReferralFlightsQuery = {
    origin: 'MNL',
    destination: 'ICN',
    departureDate: '2027-01-12',
    returnDate: null,
    adults: 2,
    children: 0,
    infants: 0,
    cabinClass: 'economy',
    currency: 'USD',
};

export const deepLink = (flight: string) =>
    `https://www.aviasales.com/search/MNL1201ICN2?t=${flight}&marker=123456`;

/** A partner's fare as api-v2 sends it: the flight card's offer, with `source` and `referral`. */
export function referralOffer(
    flight: string,
    pricePerAdult: number,
    { stops = 0, recentlyFound = true }: { stops?: number; recentlyFound?: boolean } = {},
): ReferralFlightOffer {
    const airline = flight.slice(0, 2);
    const legs = stops === 0
        ? [{ from: 'MNL', to: 'ICN', dep: '2027-01-12T08:00:00', arr: '2027-01-12T13:10:00' }]
        : [
            { from: 'MNL', to: 'HKG', dep: '2027-01-12T08:00:00', arr: '2027-01-12T10:10:00' },
            { from: 'HKG', to: 'ICN', dep: '2027-01-12T12:00:00', arr: '2027-01-12T16:30:00' },
        ];
    return {
        offerId: `aviasales:${flight}`,
        provider: 'aviasales',
        source: 'aviasales',
        price: { total: pricePerAdult * 2, base: pricePerAdult * 2, taxes: 0, currency: 'USD', pricePerAdult },
        segments: legs.map((leg, i) => ({
            segmentIndex: 0,
            airline,
            airlineName: airline,
            flightNumber: i === 0 ? flight : `${airline}9${i}`,
            origin: leg.from,
            destination: leg.to,
            duration: 0,
            stops: 0,
            cabinClass: 'economy',
            departure: { airport: leg.from, time: leg.dep },
            arrival: { airport: leg.to, time: leg.arr },
        })),
        totalDuration: stops === 0 ? 250 : 450,
        sliceDurations: [stops === 0 ? 250 : 450],
        totalStops: stops,
        refundable: false,
        tripType: 'one-way',
        normalizedPriceUsd: pricePerAdult,
        bestScore: 0,
        physicalFlightId: flight,
        referral: { partner: 'aviasales', deepLink: deepLink(flight), recentlyFound, foundAt: '2027-01-10T09:00:00.000Z' },
    };
}
