import { useEffect, useState } from 'react';
import { http } from '@/shared/lib/http';

/**
 * Where the golf trip card's hotel search should go: the first place near the course that we hold
 * hotels for.
 *
 * The hotel results page searches our catalogue by city name. A course's own town often has none
 * (on staging, Lapu-Lapu, Clark and Phuket among them), and sending a golfer there ends on "No
 * accommodations found". So the card asks api-v2's catalogue count (`/hotels/count`, no supplier
 * call) for the course's city, then for the places its address names after the city, nearest first
 * ("Punta Engaño Road, Lapu-Lapu, Cebu" → Cebu), and offers the first that has hotels. With none, the
 * card is left out rather than lead to an empty page.
 */
export interface HotelStay {
    /** The place the hotel search names. */
    city:        string;
    countryCode: string | null;
    /** True when it is not the course's own town but a place near it. */
    nearby:      boolean;
}

/** "Philippines" → "PH", from the browser's own region names; null where it does not know the name. */
export function countryCodeOf(country: string): string | null {
    const name = country.trim().toLowerCase();
    if (!name) return null;
    let names: Intl.DisplayNames;
    try { names = new Intl.DisplayNames(['en'], { type: 'region' }); } catch { return null; }
    for (let a = 65; a <= 90; a++) {
        for (let b = 65; b <= 90; b++) {
            const code = String.fromCharCode(a, b);
            let label: string | undefined;
            try { label = names.of(code); } catch { continue; }
            if (label && label !== code && label.toLowerCase() === name) return code;
        }
    }
    return null;
}

/**
 * The places to try, in order: the course's city, then each part of its address after the city
 * (larger areas, nearest first). The street before the city is not a place to stay in.
 */
export function stayCandidates(city: string, address: string | null | undefined): string[] {
    const parts = (address ?? '').split(',').map((p) => p.trim()).filter(Boolean);
    const at = parts.findIndex((p) => p.toLowerCase() === city.trim().toLowerCase());
    const after = at >= 0 ? parts.slice(at + 1) : parts.slice(1);
    const seen = new Set<string>();
    return [city, ...after].map((p) => p.trim()).filter((p) => {
        const key = p.toLowerCase();
        if (!p || seen.has(key)) return false;
        seen.add(key);
        return true;
    });
}

/** How many hotels our catalogue holds for a place; 0 when the count cannot be had. */
async function hotelCount(city: string, countryCode: string | null, signal: AbortSignal): Promise<number> {
    const qs = new URLSearchParams({ city });
    if (countryCode) qs.set('cc', countryCode);
    try {
        const { count } = await http.get<{ count: number }>(`/hotels/count?${qs.toString()}`, { signal });
        return typeof count === 'number' ? count : 0;
    } catch {
        return 0;
    }
}

/** The first candidate with hotels, asked one at a time so a hit costs one request. */
export async function findHotelStay(
    city: string, country: string, address: string | null | undefined, signal: AbortSignal,
): Promise<HotelStay | null> {
    const countryCode = countryCodeOf(country);
    for (const [i, place] of stayCandidates(city, address).entries()) {
        if (signal.aborted) return null;
        if (await hotelCount(place, countryCode, signal) > 0) return { city: place, countryCode, nearby: i > 0 };
    }
    return null;
}

/** `undefined` while it is being asked, `null` when nowhere near the course has hotels. */
export function useHotelStay(city: string, country: string, address?: string | null): HotelStay | null | undefined {
    const [stay, setStay] = useState<HotelStay | null | undefined>(undefined);
    useEffect(() => {
        setStay(undefined);
        if (!city) { setStay(null); return; }
        const ctl = new AbortController();
        findHotelStay(city, country, address, ctl.signal).then((s) => { if (!ctl.signal.aborted) setStay(s); });
        return () => ctl.abort();
    }, [city, country, address]);
    return stay;
}
