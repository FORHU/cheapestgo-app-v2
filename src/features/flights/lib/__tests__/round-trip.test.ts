import { describe, it, expect } from 'vitest';
import type { FlightOffer } from '@/shared/types';
import { flightCheckoutQuery } from '../flight-checkout-query';
import { cheapestPerOutbound, isRoundTripOffer, offerLeg, outboundKey, outboundsForPanel, repriced } from '../round-trip';

const seg = (segmentIndex: number, flightNumber: string, origin: string, destination: string, time: string) =>
    ({ segmentIndex, flightNumber, origin, destination, departure: { time }, arrival: { time } });

const offer = (offerId: string, total: number, out: string, back?: string) => ({
    offerId, price: { total, currency: 'USD' },
    segments: [
        seg(0, out, 'MNL', 'HKG', '2027-02-10T08:00:00'), seg(0, `${out}b`, 'HKG', 'ICN', '2027-02-10T12:00:00'),
        ...(back ? [seg(1, back, 'ICN', 'MNL', '2027-02-17T18:00:00')] : []),
    ],
    sliceDurations: back ? [400, 250] : [400], totalDuration: 650, totalStops: 1,
}) as unknown as FlightOffer;

describe('a round trip, one flight at a time', () => {
    it('is told from a one way', () => {
        expect(isRoundTripOffer(offer('a', 1, 'X1', 'Y1'))).toBe(true);
        expect(isRoundTripOffer(offer('a', 1, 'X1'))).toBe(false);
    });

    it('shows each flight with its own segments, stops and time, at the trip price', () => {
        const both = offer('a', 300, 'X1', 'Y1');
        expect(offerLeg(both, 'outbound')).toMatchObject({ offerId: 'a', totalStops: 1, totalDuration: 400, sliceDurations: [400], price: { total: 300 } });
        const back = offerLeg(both, 'return');
        expect(back).toMatchObject({ offerId: 'a', totalStops: 0, totalDuration: 250, sliceDurations: [250], price: { total: 300 } });
        expect(back.segments.map((s) => s.flightNumber)).toEqual(['Y1']);
    });

    it('knows an outbound whatever return it is sold with, before and after it is cut to its leg', () => {
        const a = offer('a', 300, 'X1', 'Y1');
        expect(outboundKey(a)).toBe(outboundKey(offer('b', 350, 'X1', 'Y2')));
        expect(outboundKey(a)).toBe(outboundKey(offerLeg(a, 'outbound')));
        expect(outboundKey(a)).not.toBe(outboundKey(offer('c', 300, 'X2', 'Y1')));
    });

    it('lists each outbound once at its cheapest, keeping their order', () => {
        const list = [offer('a', 300, 'X1', 'Y1'), offer('b', 200, 'X2', 'Y1'), offer('c', 250, 'X1', 'Y2')];
        expect(cheapestPerOutbound(list).map((o) => o.offerId)).toEqual(['c', 'b']);
    });

    it('takes a new price for the trip and for each traveller', () => {
        const two = { ...offer('a', 300, 'X1', 'Y1'), price: { total: 300, pricePerAdult: 150, currency: 'USD' } } as FlightOffer;
        expect(repriced(two, 330).price).toMatchObject({ total: 330, pricePerAdult: 165 });
    });

    it('counts an outbound once for the filters, refundable when any of its fares is', () => {
        const list = [offer('a', 300, 'X1', 'Y1'), { ...offer('b', 350, 'X1', 'Y1'), refundable: true }, offer('c', 200, 'X2', 'Y1')];
        expect(outboundsForPanel(list).map((o) => [o.offerId, o.refundable])).toEqual([['a', true], ['c', false]]);
    });

    it('goes to checkout as the outbound\'s route, not MNL → MNL', () => {
        const qs = flightCheckoutQuery(offer('a', 300, 'X1', 'Y1'), { adults: 1, children: 0, infants: 0 });
        expect(qs.get('origin')).toBe('MNL');
        expect(qs.get('destination')).toBe('ICN');
    });
});
