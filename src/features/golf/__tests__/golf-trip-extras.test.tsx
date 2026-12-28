/**
 * The rest of a golf trip, beside the tee time: a hotel near the course for the night before and
 * after the round, and flights to the course's airport for a golfer from another country.
 */
import React from 'react';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderWithIntl } from '@/shared/testing/renderWithIntl';
import { useSearchStore } from '@/shared/stores/search.store';

const autocompleteDestinations = vi.hoisted(() => vi.fn());
vi.mock('@/features/search/api/destinations.api', () => ({ autocompleteDestinations }));
// api-v2's catalogue count, by city: places not listed hold no hotels.
const http = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('@/shared/lib/http', () => ({ http }));
const holding = (counts: Record<string, number>) => http.get.mockImplementation(async (path: string) => {
    const city = new URLSearchParams(path.split('?')[1]).get('city') ?? '';
    return { count: counts[city] ?? 0 };
});
vi.mock('@/i18n/navigation', () => ({
    Link: ({ children, href, ...rest }: { children: React.ReactNode; href: string }) => <a href={href} {...rest}>{children}</a>,
}));

import { FLIGHT_FALLBACK_PHOTO, GolfTripExtras, flightPhotos, golfFlightHref, golfHotelHref, hotelPhotos, placePhotoUrl } from '@/features/golf/components/golf-trip-extras';

const hkt = { type: 'airport', title: 'Phuket (HKT)', subtitle: 'Phuket International Airport · Thailand', code: 'HKT', countryCode: '' };

beforeEach(() => {
    autocompleteDestinations.mockReset();
    autocompleteDestinations.mockResolvedValue([hkt]);
    http.get.mockReset();
    holding({ Phuket: 12, Clark: 3, Kutchan: 2 });
    useSearchStore.setState((s) => ({ flightState: { ...s.flightState, flights: s.flightState.flights.map((f) => ({ ...f, origin: null })) } }));
});

describe('golfHotelHref', () => {
    it('searches the course city from the night before the round to the day after, for the party', () => {
        const qs = new URLSearchParams(golfHotelHref('Phuket', '2027-01-01', 3).split('?')[1]);
        expect(Object.fromEntries(qs)).toEqual({ destination: 'Phuket', checkIn: '2026-12-31', checkOut: '2027-01-02', adults: '3', children: '0', rooms: '1' });
    });

    it('leaves the dates to the results page without a day', () => {
        expect(golfHotelHref('Phuket', undefined, 2)).not.toContain('checkIn');
    });
});

describe('golfFlightHref', () => {
    it('is a round trip arriving the day before and leaving the day after', () => {
        const qs = new URLSearchParams(golfFlightHref('Manila (MNL)', 'Phuket (HKT)', '2027-01-01', 2).split('?')[1]);
        expect(qs.get('depart')).toBe('2026-12-31');
        expect(qs.get('return')).toBe('2027-01-02');
        expect(qs.get('tripType')).toBe('round-trip');
        expect(qs.get('adults')).toBe('2');
    });
});

describe('GolfTripExtras', () => {
    it('offers a hotel near the course and, from another country, flights to its airport', async () => {
        renderWithIntl(<GolfTripExtras city="Phuket" country="Thailand" date="2027-01-01" players={2} />);
        expect(await screen.findByRole('link', { name: /Stay near Phuket/ })).toHaveAttribute('href', expect.stringContaining('checkIn=2026-12-31'));
        const flight = await screen.findByRole('link', { name: /Fly to Phuket \(HKT\)/ });
        expect(flight).toHaveAttribute('href', expect.stringContaining('destination=Phuket+%28HKT%29'));
        expect(autocompleteDestinations).toHaveBeenCalledWith('Phuket', 'flights', undefined, expect.anything());
    });

    it('offers no flight to a course in the visitor\'s own country', async () => {
        const mnl = { type: 'airport', title: 'Clark (CRK)', subtitle: 'Clark International Airport · Philippines', code: 'CRK', countryCode: '' };
        autocompleteDestinations.mockResolvedValue([mnl]);
        renderWithIntl(<GolfTripExtras city="Clark" country="Philippines" date="2027-01-01" players={2} />);
        await waitFor(() => expect(autocompleteDestinations).toHaveBeenCalled());
        await new Promise((r) => setTimeout(r, 0));
        expect(await screen.findByRole('link', { name: /Stay near Clark/ })).toBeInTheDocument();
        expect(screen.queryByRole('link', { name: /Fly to/ })).toBeNull();
    });

    it('offers no flight where the course\'s city has no airport to search', async () => {
        autocompleteDestinations.mockResolvedValue([]);
        renderWithIntl(<GolfTripExtras city="Kutchan" country="Japan" players={2} />);
        await waitFor(() => expect(autocompleteDestinations).toHaveBeenCalled());
        await new Promise((r) => setTimeout(r, 0));
        expect(await screen.findByRole('link', { name: /Stay near Kutchan/ })).toHaveTextContent('Hotels close to the course');
        expect(screen.queryByRole('link', { name: /Fly to/ })).toBeNull();
    });
});

describe('where the hotel card sends a golfer', () => {
    it('sends them to the nearest place on the address with hotels when the course town has none', async () => {
        holding({ Cebu: 41 });
        autocompleteDestinations.mockResolvedValue([]);
        renderWithIntl(<GolfTripExtras city="Lapu-Lapu" country="Philippines" address="Punta Engaño Road, Lapu-Lapu, Cebu" date="2027-01-14" players={1} />);
        const card = await screen.findByRole('link', { name: /Stay in Cebu, near the course/ });
        const qs = new URLSearchParams(card.getAttribute('href')!.split('?')[1]);
        expect(qs.get('destination')).toBe('Cebu');
        expect(qs.get('countryCode')).toBe('PH');
        expect(http.get).toHaveBeenCalledWith('/hotels/count?city=Lapu-Lapu&cc=PH', expect.anything());
    });

    it('offers no hotel card, and no heading, when nowhere near the course has hotels', async () => {
        holding({});
        autocompleteDestinations.mockResolvedValue([]);
        renderWithIntl(<GolfTripExtras city="Gotemba" country="Japan" address="Nakabata, Gotemba, Shizuoka" players={2} />);
        await waitFor(() => expect(http.get).toHaveBeenCalledTimes(2));
        await new Promise((r) => setTimeout(r, 0));
        expect(screen.queryByRole('link', { name: /Stay/ })).toBeNull();
        expect(screen.queryByText('Make it a golf trip')).toBeNull();
    });
});

describe('trip card photos', () => {
    it('shows the hotel card a real hotel in the course city, then the course itself', () => {
        expect(hotelPhotos('Clark', 'Philippines', 'https://img/course.jpg'))
            .toEqual([placePhotoUrl('hotel in Clark, Philippines'), 'https://img/course.jpg']);
        expect(hotelPhotos('Clark', 'Philippines', null)).toEqual([placePhotoUrl('hotel in Clark, Philippines')]);
    });

    it('shows the flight card the arrival airport itself, then a plane wing, never another city', () => {
        expect(flightPhotos('Clark International Airport', 'Clark', 'Philippines'))
            .toEqual([placePhotoUrl('Clark International Airport, Philippines'), FLIGHT_FALLBACK_PHOTO]);
        expect(flightPhotos(undefined, 'Gotemba', 'Japan')).toEqual([placePhotoUrl('Gotemba airport, Japan'), FLIGHT_FALLBACK_PHOTO]);
    });

    it('asks api-v2 for a 404 on a miss, so the next photo can load', () => {
        expect(placePhotoUrl('hotel in Clark, Philippines')).toMatch(/\/photos\/destination\?q=hotel%20in%20Clark%2C%20Philippines&fallback=404$/);
    });

    it('moves to the next photo when one fails to load', async () => {
        const { container } = renderWithIntl(<GolfTripExtras city="Phuket" country="Thailand" players={2} photo="https://img/course.jpg" />);
        await screen.findByRole('link', { name: /Stay near Phuket/ });
        const first = container.querySelector('img');
        expect(first?.getAttribute('src')).toBe(placePhotoUrl('hotel in Phuket, Thailand'));
        fireEvent.error(first!);
        await waitFor(() => expect(container.querySelector('img')?.getAttribute('src')).toBe('https://img/course.jpg'));
    });

    it('names each card with a button-like call to action', async () => {
        renderWithIntl(<GolfTripExtras city="Phuket" country="Thailand" date="2027-01-01" players={2} photo={null} />);
        expect(await screen.findByText('See hotels')).toBeInTheDocument();
        await waitFor(() => expect(screen.getByText('See flights')).toBeInTheDocument());
    });
});
