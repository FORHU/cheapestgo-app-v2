/**
 * The rest of a golf trip, beside the tee time: a hotel near the course for the night before and
 * after the round, and flights to the course's airport for a golfer from another country.
 */
import React from 'react';
import { screen, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderWithIntl } from '@/shared/testing/renderWithIntl';
import { useSearchStore } from '@/shared/stores/search.store';

const autocompleteDestinations = vi.hoisted(() => vi.fn());
vi.mock('@/features/search/api/destinations.api', () => ({ autocompleteDestinations }));
vi.mock('@/i18n/navigation', () => ({
    Link: ({ children, href, ...rest }: { children: React.ReactNode; href: string }) => <a href={href} {...rest}>{children}</a>,
}));

import { FLIGHT_FALLBACK_PHOTO, GolfTripExtras, flightPhoto, golfFlightHref, golfHotelHref, hotelPhoto } from '@/features/golf/components/golf-trip-extras';

const hkt = { type: 'airport', title: 'Phuket (HKT)', subtitle: 'Phuket International Airport · Thailand', code: 'HKT', countryCode: '' };

beforeEach(() => {
    autocompleteDestinations.mockReset();
    autocompleteDestinations.mockResolvedValue([hkt]);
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
        expect(screen.getByRole('link', { name: /Stay near Phuket/ })).toHaveAttribute('href', expect.stringContaining('checkIn=2026-12-31'));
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
        expect(screen.queryByRole('link', { name: /Fly to/ })).toBeNull();
        expect(screen.getByRole('link', { name: /Stay near Clark/ })).toBeInTheDocument();
    });

    it('offers no flight where the course\'s city has no airport to search', async () => {
        autocompleteDestinations.mockResolvedValue([]);
        renderWithIntl(<GolfTripExtras city="Kutchan" country="Japan" players={2} />);
        await waitFor(() => expect(autocompleteDestinations).toHaveBeenCalled());
        await new Promise((r) => setTimeout(r, 0));
        expect(screen.queryByRole('link', { name: /Fly to/ })).toBeNull();
        expect(screen.getByRole('link', { name: /Stay near Kutchan/ })).toHaveTextContent('Hotels close to the course');
    });
});

describe('trip card photos', () => {
    it("shows the hotel card the city's own photo, else the course's, never another city's", () => {
        expect(hotelPhoto('Seoul', 'https://img/course.jpg')).toBe('/images/destinations/seoul.jpg');
        expect(hotelPhoto('Gotemba', 'https://img/course.jpg')).toBe('https://img/course.jpg');
        expect(hotelPhoto('Gotemba', null)).toBeNull();
    });

    it('shows the flight card where it lands, by airport then city, else a plane wing', () => {
        expect(flightPhoto('HKT', 'Phuket')).toBe('/images/destinations/phuket.jpg');
        expect(flightPhoto('CTS', 'Kutchan')).toBe('/images/destinations/sapporo.jpg');
        expect(flightPhoto(undefined, 'Lapu-Lapu')).toBe(FLIGHT_FALLBACK_PHOTO);
    });

    it('names each card with a button-like call to action', async () => {
        renderWithIntl(<GolfTripExtras city="Phuket" country="Thailand" date="2027-01-01" players={2} photo={null} />);
        expect(await screen.findByText('See hotels')).toBeInTheDocument();
        await waitFor(() => expect(screen.getByText('See flights')).toBeInTheDocument());
    });
});
