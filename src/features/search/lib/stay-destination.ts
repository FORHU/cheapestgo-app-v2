import type { Destination } from '@/shared/types';

/** A named place and a property with the same name also need an explicit choice. */
export function exactDestination<T extends Destination>(query: string, suggestions: T[]): T | undefined {
    const normalize = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase();
    const name = normalize(query);
    const exact = suggestions.filter(s => normalize(s.title) === name);
    return exact.length === 1 ? exact[0] : undefined;
}

export function stayHref(destination: Destination, params: URLSearchParams): string {
    if (destination.type === 'country') {
        params.set('destinationType', 'country');
        params.set('rung', 'country');
    }
    if (destination.districtName) {
        params.set('destination', destination.districtName);
        if (!destination.rung || destination.rung === 'city') params.set('rung', 'district');
    }
    if (destination.countryCode) params.set('countryCode', destination.countryCode);
    if (destination.id && destination.type !== 'hotel') params.set('placeId', destination.id);
    if (destination.type === 'hotel' && destination.id) {
        params.set('hotelId', destination.id);
        params.set('destination', destination.title);
    }
    return `/search?${params}`;
}
