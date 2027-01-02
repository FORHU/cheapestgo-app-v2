// Temporary: sample data for the before/after pictures. Not part of the product.
import { createServer } from 'node:http';
const IMG = ['jeju-island.jpg','osaka.webp','hong-kong.jpg','boracay.jpg','taipei.jpg','sapporo.jpg'];
const img = (i) => `/images/destinations/${IMG[i % IMG.length]}`;
const seg = (i, air, no, o, d, dep, arr, dur) => ({ segmentIndex: i, airline: air, airlineName: { KE: 'Korean Air', OZ: 'Asiana Airlines', '7C': 'Jeju Air' }[air], origin: o, destination: d, flightNumber: no, departure: { airport: o, time: dep }, arrival: { airport: d, time: arr }, duration: dur, cabinClass: 'economy' });
const offer = (id, air, no, dep, arr, dur, price, refundable) => ({ offerId: id, provider: 'duffel', price: { total: price, base: price * .8, taxes: price * .2, currency: 'USD', pricePerAdult: price }, segments: [seg(0, air, no, 'ICN', 'NRT', dep, arr, dur)], totalDuration: dur, sliceDurations: [dur], totalStops: 0, refundable, farePolicy: { isRefundable: refundable, isChangeable: true }, seatsRemaining: 5, baggage: { checkedBags: 1, cabinBag: true }, tripType: 'one-way', normalizedPriceUsd: price, bestScore: 1, physicalFlightId: id });
const offers = [
    offer('off_1', 'KE', '701', '2027-02-10T09:00:00', '2027-02-10T11:20:00', 140, 214, true),
    offer('off_2', '7C', '1102', '2027-02-10T07:20:00', '2027-02-10T09:55:00', 155, 129, false),
    offer('off_3', 'OZ', '102', '2027-02-10T13:10:00', '2027-02-10T15:25:00', 135, 198, true),
];
const hotels = ['Lotte Hotel Seoul', 'Nine Tree Myeongdong', 'The Shilla Seoul', 'L7 Hongdae', 'Hotel Cappuccino', 'Glad Yeouido'].map((name, i) => ({
    id: `h${i + 1}`, hotelId: `h${i + 1}`, name, address: 'Jung-gu, Seoul', city: 'Seoul', location: 'Seoul', lat: 37.56 + i * .004, lng: 126.98 + i * .004,
    coordinates: { lat: 37.56 + i * .004, lng: 126.98 + i * .004 }, price: 120 + i * 23, currency: 'USD', rating: 9.4 - i * .9, reviewCount: 200 + i, reviews_count: 200 + i,
    starRating: 5 - (i % 3), stars: 5 - (i % 3), image: img(i), images: [img(i), img(i + 1)], thumbnail: img(i), refundableTag: i % 2 ? 'NRFN' : 'RFN',
}));
const rooms = [0, 1].map((i) => ({ id: `r${i}`, offerId: `o${i}`, name: i ? 'Deluxe Twin' : 'Superior Double', price: 140 + i * 40, currency: 'USD', refundableTag: 'RFN', boardName: 'Room only', maxOccupancy: 2, bedType: '1 double', size: 28, roomPhotos: [img(i), img(i + 2)], amenities: ['Wi-Fi', 'Air conditioning'],
    rates: [{ offerId: `o${i}a`, price: 140 + i * 40, stayTotal: 280 + i * 80, currency: 'USD', boardCode: 'RO', boardName: 'Room only', refundable: false, refundableTag: 'NRFN' }, { offerId: `o${i}b`, price: 165 + i * 40, stayTotal: 330 + i * 80, currency: 'USD', boardCode: 'BB', boardName: 'Breakfast included', refundable: true, refundableTag: 'RFN', cancellationDeadline: '2027-02-08T00:00:00Z' }] }));
const property = { content: { hotel_id: 'h1', name: 'Lotte Hotel Seoul', address: '30 Eulji-ro, Jung-gu', city: 'Seoul', country: 'KR', star_rating: 5, description: 'A large hotel in the middle of Myeongdong, a short walk from the palaces and the shops.', images: [0, 1, 2, 3, 4].map(img), amenities: ['Wi-Fi', 'Pool', 'Gym', 'Parking'], lat: 37.565, lng: 126.981, check_in_time: '15:00', check_out_time: '11:00' },
    reviews: { rating: 8.6, reviews_count: 214 },
    reviewItems: [9.2, 8.3, 6.5].map((score, i) => ({ id: `${i}`, reviewer_name: ['Minji', 'Kenji', 'Ana'][i], score, pros: 'Great location and a quiet room.', cons: 'Breakfast was busy.', headline: 'Would stay again', country: 'KR', review_date: '2026-11-0' + (i + 1), traveler_type: 'couple' })), rooms };
const flightBooking = (id, status) => ({ id, type: 'flight', status, pnr: 'ABC12' + id.slice(-1), booking_reference: 'GG-' + id, trip_type: 'one-way', total_price: 214, currency: 'USD', created_at: '2026-12-20T00:00:00Z', provider: 'duffel', flight_segments: [{ origin: 'ICN', destination: 'NRT', departure: '2027-02-10T09:00:00', arrival: '2027-02-10T11:20:00', airline: 'KE', flight_number: '701', segment_index: 0 }], passengers: [{ first_name: 'Minji', last_name: 'Kim', type: 'adult' }] });
const bookings = [flightBooking('f1', 'confirmed'), flightBooking('f2', 'refund_pending'), flightBooking('f3', 'ticketed'), flightBooking('f4', 'failed'),
    { id: 'b1', type: 'hotel', status: 'confirmed', booking_id: 'GG-H1', booking_reference: 'GG-H1', property_name: 'Lotte Hotel Seoul', property_image: img(0), room_name: 'Superior Double', check_in: '2027-02-10', check_out: '2027-02-12', guests_adults: 2, guests_children: 0, total_price: 280, currency: 'USD', created_at: '2026-12-20T00:00:00Z' }];
createServer(async (req, res) => {
    const path = new URL(req.url, 'http://x').pathname.replace('/api/v2', '');
    const origin = req.headers.origin;
    const head = { 'access-control-allow-origin': origin ?? '*', 'access-control-allow-credentials': 'true', 'access-control-allow-headers': req.headers['access-control-request-headers'] ?? 'content-type', 'access-control-allow-methods': 'GET,POST,PUT,PATCH,DELETE' };
    const send = (code, body) => { res.writeHead(code, { ...head, 'content-type': 'application/json' }); res.end(JSON.stringify(body)); };
    if (req.method === 'OPTIONS') { res.writeHead(204, head); return res.end(); }
    const signedIn = /access_token=/.test(req.headers.cookie ?? '');
    if (path === '/auth/me') return signedIn ? send(200, { user: { id: 'u1', email: 'minji@example.com', role: 'user', firstName: 'Minji', lastName: 'Kim', first_name: 'Minji', last_name: 'Kim', emailVerified: true } }) : send(401, { message: 'no' });
    if (path === '/flights/search') return send(200, { offers });
    if (path.startsWith('/flights/offers/')) return send(200, { offer: offers[0] });
    if (path === '/hotels/search/stream') {
        res.writeHead(200, { ...head, 'content-type': 'text/event-stream' });
        res.write(`data: ${JSON.stringify({ type: 'hotels', data: hotels })}\n\n`);
        return res.end(`data: ${JSON.stringify({ type: 'done' })}\n\n`);
    }
    if (path.startsWith('/hotels/property/')) return send(200, property);
    if (path.endsWith('/hotels/prebook')) return send(200, { success: true, data: { prebookId: 'pb1', boardCode: 'BB', display: { currency: 'USD', subtotal: 300, taxes: 30, total: 330, serviceFee: 0, chargedTotal: 330, converted: false } } });
    if (path === '/hotels/count') return send(200, { count: 120 });
    if (path === '/bookings') return send(200, { success: true, data: bookings });
    if (path === '/exchange-rates') return send(200, { success: true, rates: { USD: 1, KRW: 1400, PHP: 58, EUR: .9, JPY: 150 } });
    if (path === '/hotels/deals' || path === '/flights/deals') return send(200, { deals: [] });
    if (path === '/hotels/trending') return send(200, []);
    console.log('unanswered', req.method, path);
    return send(404, { message: 'not in the sample data' });
}).listen(4000, () => console.log('sample api on 4000'));
