import type { PickDeal, RecommendationsRequest, RecommendedPick } from '../api/recommendations.api';

export const PARTNER_URL = 'https://tp.media/r?marker=1&trs=2&p=3&u=https%3A%2F%2Fwww.getyourguide.com%2Fs%2F%3Fq%3DSeoul';

export const partnerPick = (extra: Partial<RecommendedPick> = {}): RecommendedPick => ({
    kind: 'activity',
    source: 'partner',
    title: 'GetYourGuide',
    brand: 'GetYourGuide',
    reason: null,
    price: null,
    target: { type: 'external', url: PARTNER_URL },
    sponsored: true,
    deal: null,
    ...extra,
});

/** A Traveloka page set as a RECOMMENDATION_DEAL_* variable, as api-v2 answers it. */
export const DEAL_URL = 'https://prf.hn/click/camref:1100lTest/pubref:grok_property/destination:https%3A%2F%2Fwww.traveloka.com%2Fen-id%2Factivities%2Fkorea%2Fproduct%2Flotte-world-1';

export const dealPick = (deal: Partial<PickDeal> = {}, extra: Partial<RecommendedPick> = {}): RecommendedPick =>
    partnerPick({
        title: 'Lotte World, 15% off',
        brand: 'Traveloka',
        target: { type: 'external', url: DEAL_URL },
        deal: { endsOn: '2026-12-31', code: 'CHEAPGO15', terms: 'New users only', ...deal },
        ...extra,
    });

export const ownHotelPick: RecommendedPick = {
    kind: 'hotel',
    source: 'cheapestgo',
    title: 'Cheap Hotel',
    brand: null,
    reason: 'Cheapest stay on the list.',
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
    reason: null,
    price: { amount: 190, currency: 'USD', basis: 'total' },
    target: { type: 'flight_offer', offerId: 'o11' },
    sponsored: false,
    deal: null,
};

export const REQUEST: RecommendationsRequest = {
    surface: 'property',
    trip: { destination: { city: 'Seoul' }, adults: 2, currency: 'USD', locale: 'en' },
    want: ['activity'],
    limit: 3,
};
