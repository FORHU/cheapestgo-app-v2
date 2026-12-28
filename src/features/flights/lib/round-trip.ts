import type { FlightOffer } from '@/shared/types';
import { offerIsRefundable } from './filter-offers';
import { groupSegmentsBySlice } from './flight-utils';

/**
 * Choosing a round trip one flight at a time.
 *
 * The airline sells a round trip as one offer with both flights in it, so a search answers with
 * every pairing: one outbound comes back a dozen times over, once per return and per fare. The
 * results page asks for the outbound first, then lists the returns sold with it.
 */
export type FlightLeg = 'outbound' | 'return';

/** On the results page's address: the outbound chosen, so the browser's Back undoes the choice. */
export const OUTBOUND_PARAM = 'outbound';

export const isRoundTripOffer = (offer: FlightOffer): boolean =>
    groupSegmentsBySlice(offer.segments ?? []).length === 2;

/** The outbound's flights and when they leave: the same for every offer that shares it. */
export function outboundKey(offer: FlightOffer): string {
    return (groupSegmentsBySlice(offer.segments ?? [])[0]?.segments ?? [])
        .map((s) => `${s.flightNumber}@${s.departure?.time ?? ''}`)
        .join('_');
}

/**
 * A round-trip offer as one of its flights: that direction's segments, stops and time, at the whole
 * trip's price. The cards, filters and sorts then all speak of the flight being chosen. For showing
 * only: what is booked is the offer it came from, found again by its `offerId`.
 */
export function offerLeg(offer: FlightOffer, leg: FlightLeg): FlightOffer {
    const slice = groupSegmentsBySlice(offer.segments ?? [])[leg === 'outbound' ? 0 : 1];
    const segments = slice?.segments ?? [];
    const minutes = slice && offer.sliceDurations?.[slice.index];
    return {
        ...offer,
        segments: segments.map((s) => ({ ...s, segmentIndex: 0 })),
        sliceDurations: minutes != null ? [minutes] : undefined,
        totalDuration: minutes ?? 0,
        totalStops: Math.max(0, segments.length - 1),
    };
}

/** One offer to an outbound, its cheapest, in the order the outbounds first appear. */
export function cheapestPerOutbound(offers: FlightOffer[]): FlightOffer[] {
    const best = new Map<string, FlightOffer>();
    for (const offer of offers) {
        const key = outboundKey(offer);
        const held = best.get(key);
        if (!held || offer.price.total < held.price.total) best.set(key, offer);
    }
    return [...best.values()];
}

/** An offer at the price the airline has just quoted for it. */
export function repriced(offer: FlightOffer, total: number): FlightOffer {
    const { price } = offer;
    const pricePerAdult = price.total > 0 ? price.pricePerAdult * (total / price.total) : price.pricePerAdult;
    return { ...offer, price: { ...price, total, pricePerAdult } };
}

/** Each outbound once, for the filter panel to count: refundable if any fare it is sold at is. */
export function outboundsForPanel(offers: FlightOffer[]): FlightOffer[] {
    const refundable = new Set(offers.filter(offerIsRefundable).map(outboundKey));
    return cheapestPerOutbound(offers).map((o) => ({ ...o, farePolicy: null, refundable: refundable.has(outboundKey(o)) }));
}
