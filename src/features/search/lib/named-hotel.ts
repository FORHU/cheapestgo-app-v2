import { withRetailPrice, type PropertyApiResponse } from '@/features/hotels/types/property.types';
import type { MappableProperty } from '@/shared/components/map/types';
import { convertCurrency } from '@/shared/lib/currency';

export function namedHotelResult(
    id: string, name: string, data: PropertyApiResponse, fallback?: { lat: number; lng: number },
): MappableProperty | null {
    if (data.error || !Array.isArray(data.rooms)) throw new Error('Invalid property response');
    const offers = data.rooms.flatMap<{ offerId: string; price: number; currency: string }>(room => room.rates?.length ? room.rates.map(withRetailPrice) : [withRetailPrice({
        offerId: room.offerId ?? room.id, currency: room.currency, price: room.price, retail: room.retail,
    })]).filter(rate => rate.offerId && rate.currency && Number.isFinite(rate.price) && rate.price > 0);
    if (!offers.length) return null;
    const best = offers.reduce((a, b) => convertCurrency(b.price, b.currency, a.currency) < a.price ? b : a);
    const c = data.content;
    const rating = Number(data.reviews?.rating) || undefined;
    const coords = [c, fallback].find(p => p?.lat != null && p.lng != null &&
        Number.isFinite(Number(p.lat)) && Number.isFinite(Number(p.lng)) &&
        Math.abs(Number(p.lat)) <= 90 && Math.abs(Number(p.lng)) <= 180 && (Number(p.lat) || Number(p.lng)));
    return {
        id, name: c?.name || name, price: best.price, currency: best.currency,
        coordinates: { lat: Number(coords?.lat ?? 0), lng: Number(coords?.lng ?? 0) },
        images: c?.images, image: c?.images?.[0],
        city: c?.city ?? undefined, country: c?.country ?? undefined, location: c?.address ?? undefined,
        rating, reviewCount: data.reviews?.reviews_count, starRating: c?.star_rating ?? undefined,
        detail: { address: c?.address ?? null, description: c?.description ?? null },
    };
}
