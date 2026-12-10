import type { RecommendedPick } from '../api/recommendations.api';

/** A Booking.com search, as api-v2 answers it once Travelpayouts has converted it. */
export const PARTNER_URL = 'https://tp.media/r?marker=1&trs=2&p=3&u=https%3A%2F%2Fwww.booking.com%2Fsearchresults.html%3Fss%3DSeoul';

export const partnerPick = (extra: Partial<RecommendedPick> = {}): RecommendedPick => ({
    kind: 'hotel',
    source: 'partner',
    title: 'Booking.com',
    brand: 'Booking.com',
    price: null,
    target: { type: 'external', url: PARTNER_URL },
    sponsored: true,
    deal: null,
    ...extra,
});

/** A Traveloka page set as a RECOMMENDATION_DEAL_* variable, as api-v2 answers it. */
export const DEAL_URL = 'https://prf.hn/click/camref:1100lTest/pubref:grok_property/destination:https%3A%2F%2Fwww.traveloka.com%2Fen-id%2Factivities%2Fkorea%2Fproduct%2Flotte-world-1';

export const ownHotelPick: RecommendedPick = {
    kind: 'hotel',
    source: 'cheapestgo',
    title: 'Cheap Hotel',
    brand: null,
    price: { amount: 60, currency: 'USD', basis: 'nightly' },
    target: { type: 'hotel', hotelId: 'h-cheap' },
    sponsored: false,
    deal: null,
};

export const ownFlightPick: RecommendedPick = {
    kind: 'flight',
    source: 'cheapestgo',
    title: 'Cebu Pacific MNL → SEL',
    brand: null,
    price: { amount: 190, currency: 'USD', basis: 'total' },
    target: { type: 'flight_offer', offerId: 'o11' },
    sponsored: false,
    deal: null,
};
