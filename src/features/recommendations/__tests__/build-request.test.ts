import { describe, it, expect } from 'vitest';
import type { FlightOffer } from '@/shared/types';
import {
    flightSearchRequest, hotelSearchRequest, propertyRequest, searchStripRequest, type ListedHotel,
} from '../lib/build-request';

const party = { adults: 2, children: 0, currency: 'USD', locale: 'en' };

const hotel = (id: string, price: number, extra: Partial<ListedHotel> = {}): ListedHotel =>
    ({ id, name: `Hotel ${id}`, price, currency: 'USD', ...extra });

const offer = (id: string, total: number, extra: Partial<FlightOffer> = {}): FlightOffer => ({
    offerId: id,
    totalDuration: 250,
    totalStops: 0,
    price: { total, base: total, taxes: 0, currency: 'USD', pricePerAdult: total },
    segments: [{
        segmentIndex: 0, airline: '5J', airlineName: 'Cebu Pacific', origin: 'MNL', destination: 'ICN',
        departure: { airport: 'MNL', time: '2027-01-10T08:00:00' },
        arrival: { airport: 'ICN', time: '2027-01-10T13:10:00' },
        duration: 250, stops: 0,
    }],
    ...extra,
} as FlightOffer);

type HotelInput = Parameters<typeof hotelSearchRequest>[0];
type FlightInput = Parameters<typeof flightSearchRequest>[0];

describe('hotelSearchRequest', () => {
    const ask = (hotels: ListedHotel[], extra: Partial<HotelInput> = {}) => hotelSearchRequest({
        ...party, destination: 'Seoul', countryCode: 'kr', checkIn: '2027-01-10', checkOut: '2027-01-17',
        hotels, ...extra,
    });

    it('describes the trip the page is showing', () => {
        expect(ask([])).toEqual({
            surface: 'hotel_search',
            trip: {
                destination: { city: 'Seoul', countryCode: 'KR' },
                checkIn: '2027-01-10', checkOut: '2027-01-17',
                adults: 2, children: 0, currency: 'USD', locale: 'en',
            },
        });
    });

    it('sends the ten cheapest priced hotels, whatever order the list is in', () => {
        const hotels = Array.from({ length: 12 }, (_, i) => hotel(`h${i}`, 200 - i * 10));
        const sent = ask(hotels)!.ownResults!.hotels!;
        expect(sent.map(h => h.nightlyRate)).toEqual([90, 100, 110, 120, 130, 140, 150, 160, 170, 180]);
        expect(ask([...hotels].reverse())).toEqual(ask(hotels));
    });

    it('leaves out hotels with no price yet, or a price in another currency', () => {
        const sent = ask([
            hotel('a', 0), hotel('b', 80, { priceLoading: true }), hotel('c', 90, { currency: 'KRW' }), hotel('d', 100),
        ])!;
        expect(sent.ownResults!.hotels!.map(h => h.id)).toEqual(['d']);
    });

    it('maps what the API ranks on', () => {
        const [h] = ask([hotel('a', 60, {
            starRating: 4, reviewScore: 8.6, refundableTag: 'RFN', location: 'Myeongdong',
        })])!.ownResults!.hotels!;
        expect(h).toEqual({
            id: 'a', name: 'Hotel a', nightlyRate: 60, stars: 4, rating: 8.6, refundable: true, area: 'Myeongdong',
        });
    });

    it('cuts a long destination to the API limit, and asks nothing without one', () => {
        expect(ask([], { destination: 'x'.repeat(80) })!.trip.destination.city).toHaveLength(60);
        expect(ask([], { destination: '  ' })).toBeNull();
    });

    it('drops dates the API would refuse; an unknown locale reads as English', () => {
        const r = ask([], { checkIn: '2027-01-17', checkOut: '2027-01-10', locale: 'fr' })!;
        expect(r.trip).not.toHaveProperty('checkIn');
        expect(r.trip).not.toHaveProperty('checkOut');
        expect(r.trip.locale).toBe('en');
    });

    it('omits own results when no hotel can be sent', () => {
        expect(ask([hotel('a', 0)])).not.toHaveProperty('ownResults');
    });
});

describe('flightSearchRequest', () => {
    const ask = (offers: FlightOffer[], extra: Partial<FlightInput> = {}) => flightSearchRequest({
        ...party, destinationCity: 'Seoul', destinationIata: 'SEL', originIata: 'mnl',
        departDate: '2027-01-10', returnDate: '2027-01-17', offers,
        priceOf: o => o.price.total, ...extra,
    });

    it('describes the route, and a round trip as a stay too', () => {
        expect(ask([])!.trip).toEqual({
            destination: { city: 'Seoul', iata: 'SEL' }, origin: { iata: 'MNL' },
            departDate: '2027-01-10', returnDate: '2027-01-17', checkIn: '2027-01-10', checkOut: '2027-01-17',
            adults: 2, children: 0, currency: 'USD', locale: 'en',
        });
    });

    it('sends a one-way trip without return or stay dates', () => {
        const trip = ask([], { returnDate: undefined })!.trip;
        expect(trip).not.toHaveProperty('returnDate');
        expect(trip).not.toHaveProperty('checkIn');
    });

    it("sends the ten cheapest fares the page can price, in the API's shape", () => {
        const offers = Array.from({ length: 12 }, (_, i) => offer(`o${i}`, 300 - i * 10));
        const sent = ask(offers)!.ownResults!.flights!;
        expect(sent).toHaveLength(10);
        expect(sent[0]).toEqual({
            offerId: 'o11', carrier: 'Cebu Pacific', total: 190, stops: 0, durationMinutes: 250,
            departAt: '2027-01-10T08:00:00', arriveAt: '2027-01-10T13:10:00', airlineCode: '5J',
        });
    });

    it("describes a round trip's outbound flight, as the page's own card does", () => {
        const seg = (segmentIndex: number, from: string, to: string, leaves: string, lands: string, flightNumber: string) => ({
            segmentIndex, airline: 'PR', airlineName: 'Philippine Airlines', origin: from, destination: to, flightNumber,
            departure: { airport: from, time: leaves }, arrival: { airport: to, time: lands }, duration: 100, stops: 0,
        });
        const [sent] = ask([offer('rt', 400, {
            totalStops: 1, totalDuration: 900, sliceDurations: [400, 250],
            segments: [
                seg(0, 'MNL', 'CEB', '2027-01-10T08:00:00', '2027-01-10T09:30:00', 'PR1845'),
                seg(0, 'CEB', 'ICN', '2027-01-10T11:00:00', '2027-01-10T15:40:00', 'PR484'),
                seg(1, 'ICN', 'MNL', '2027-01-17T20:00:00', '2027-01-17T23:10:00', 'PR469'),
            ],
        })])!.ownResults!.flights!;
        expect(sent).toMatchObject({
            departAt: '2027-01-10T08:00:00', arriveAt: '2027-01-10T15:40:00', stops: 1, durationMinutes: 400,
            airlineCode: 'PR', flightNumber: 'PR1845',
        });
    });

    it('leaves out a fare it cannot show in the display currency', () => {
        const r = ask([offer('a', 100), offer('b', 120)], { priceOf: o => (o.offerId === 'a' ? null : 120) })!;
        expect(r.ownResults!.flights!.map(f => f.offerId)).toEqual(['b']);
    });

    it('omits codes that are not IATA codes', () => {
        const trip = ask([], { originIata: null, destinationIata: 'Seoul' })!.trip;
        expect(trip).not.toHaveProperty('origin');
        expect(trip.destination).toEqual({ city: 'Seoul' });
    });
});

describe('searchStripRequest', () => {
    it("asks the strip about the comparison's trip and own results, every kind, six picks", () => {
        const compare = hotelSearchRequest({
            ...party, destination: 'Seoul', checkIn: '2027-01-10', checkOut: '2027-01-17', hotels: [hotel('h1', 60)],
        });
        expect(searchStripRequest(compare)).toEqual({ ...compare, limit: 6 });
        expect(searchStripRequest(compare)).not.toHaveProperty('want');
    });

    it('asks nothing while the comparison asks nothing', () => {
        expect(searchStripRequest(null)).toBeNull();
    });
});

describe('propertyRequest', () => {
    it('asks for what else the trip needs, a flight included, never another hotel', () => {
        expect(propertyRequest({ ...party, city: 'Seoul', checkIn: '2027-01-10', checkOut: '2027-01-17' })).toEqual({
            surface: 'property',
            trip: {
                destination: { city: 'Seoul' }, checkIn: '2027-01-10', checkOut: '2027-01-17',
                adults: 2, children: 0, currency: 'USD', locale: 'en',
            },
            want: ['flight', 'activity', 'esim', 'insurance', 'transfer', 'airport_service'],
            limit: 4,
        });
    });

    it("names the hotel's country when the page has its code, so an eSIM is found by country", () => {
        const at = (countryCode: string) => propertyRequest({
            ...party, city: 'Manila', countryCode, checkIn: '2027-01-10', checkOut: '2027-01-17',
        })!.trip.destination;
        expect(at('ph')).toEqual({ city: 'Manila', countryCode: 'PH' });
        expect(at('Philippines')).toEqual({ city: 'Manila' });
    });

    it("asks nothing until the hotel's city is known", () => {
        expect(propertyRequest({ ...party, city: null, checkIn: '2027-01-10', checkOut: '2027-01-17' })).toBeNull();
    });
});
