import type { AirportLounges, Lounge, LoungesResponse } from '../api/lounges.api';

/** Lounge `n` at an airport: the first has a photo and a location, the rest neither. */
export const loungeAt = (code: string, n: number, over: Partial<Lounge> = {}): Lounge => ({
    id: `${code}-${n}`,
    name: `Lounge ${n}`,
    terminal: `Terminal ${n}`,
    location: n === 1 ? 'Airside, near gate 11' : null,
    image: n === 1 ? 'https://images.loungepair.com/1.jpg' : null,
    price: { amount: 30 + n, currency: 'USD' },
    url: `https://www.loungepair.com/at/${code}/lounge-${n}/`,
    ...over,
});

/** An airport with `count` lounges, cheapest first. */
export const airport = (code: string, city: string | null, count: number): AirportLounges => ({
    airport: code,
    city,
    airportUrl: `https://www.loungepair.com/at/${code}/`,
    lounges: Array.from({ length: count }, (_, i) => loungeAt(code, i + 1)),
});

export const answer = (...airports: AirportLounges[]): LoungesResponse =>
    ({ airports, partner: 'loungepair', mode: 'mock' });
