/**
 * The rest of a golf trip, beside the tee time: a hotel near the course for the night before and
 * after the round, and flights to the course's airport for a golfer from another country.
 */
import React from 'react';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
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

import { buttonVariants } from '@/shared/components/ui/button';
import { FLIGHT_FALLBACK_PHOTO, GolfTripExtras, flightPhotos, golfFlightHref, golfHotelHref, hotelPhotos, placePhotoUrl, tripDates } from '@/features/golf/components/golf-trip-extras';

const hkt = { type: 'airport', title: 'Phuket (HKT)', subtitle: 'Phuket International Airport · Thailand', code: 'HKT', countryCode: '' };

// The rounds below are on fixed days, and a trip never starts in the past, so the day is fixed too.
afterEach(() => { vi.useRealTimers(); });
beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-29T04:00:00Z') });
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
        // Phuket is an area we know, so its airport is not looked up by name.
        expect(autocompleteDestinations).not.toHaveBeenCalled();
    });

    it('looks a town we do not know up by name, for one of our own courses', async () => {
        renderWithIntl(<GolfTripExtras city="Kutchan" country="Japan" players={2} />);
        await waitFor(() => expect(autocompleteDestinations).toHaveBeenCalledWith('Kutchan', 'flights', undefined, expect.anything()));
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

    it('still offers a stay in the course town when nowhere near it is in our catalogue', async () => {
        holding({});
        autocompleteDestinations.mockResolvedValue([]);
        renderWithIntl(<GolfTripExtras city="Gotemba" country="Japan" address="Nakabata, Gotemba, Shizuoka" players={2} />);
        const card = await screen.findByRole('link', { name: /Stay near Gotemba/ });
        const qs = new URLSearchParams(card.getAttribute('href')!.split('?')[1]);
        expect(qs.get('destination')).toBe('Gotemba');
        expect(qs.get('countryCode')).toBe('JP');
        expect(screen.getByText('Make it a golf trip')).toBeInTheDocument();
    });

    it('holds the hotel card\'s place while it looks for hotels', async () => {
        http.get.mockImplementation(() => new Promise(() => {}));
        renderWithIntl(<GolfTripExtras partner city="Alor Gajah" country="Malaysia" address="Simpang Ampat, 78000 Alor Gajah, Melaka, Malaysia" players={2} />);
        expect(await screen.findByTestId('golf-trip-hotel-loading')).toBeInTheDocument();
        expect(await screen.findByRole('link', { name: /Fly to Kuala Lumpur \(KUL\)/ })).toBeInTheDocument();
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

    it('draws each call to action as the site\'s own brand button', async () => {
        renderWithIntl(<GolfTripExtras city="Phuket" country="Thailand" date="2027-01-01" players={2} photo={null} />);
        const brand = buttonVariants({ variant: 'brand' }).split(' ').filter((c) => c.startsWith('bg-') || c.startsWith('from-') || c.startsWith('to-'));
        expect(brand.length).toBeGreaterThan(0);
        for (const cta of [await screen.findByText('See hotels'), await screen.findByText('See flights')]) {
            for (const c of brand) expect(cta).toHaveClass(c);
        }
    });
});

describe('tripDates', () => {
    it('arrives the day before the round and leaves the day after', () => {
        expect(tripDates('2027-01-08', '2026-12-29')).toEqual({ from: '2027-01-07', to: '2027-01-09' });
    });

    it('never starts the trip on a day already gone', () => {
        // A round tomorrow: arriving today, not yesterday.
        expect(tripDates('2026-12-30', '2026-12-30')).toEqual({ from: '2026-12-30', to: '2026-12-31' });
        expect(tripDates('2026-12-31', '2026-12-31')).toEqual({ from: '2026-12-31', to: '2027-01-01' });
        expect(tripDates('2026-12-30', '2026-12-29')).toEqual({ from: '2026-12-29', to: '2026-12-31' });
    });

    it('starts the flight and the stay today for a round today', () => {
        const flight = new URLSearchParams(golfFlightHref('Manila (MNL)', 'Phuket (HKT)', '2026-12-29', 2, '2026-12-29').split('?')[1]);
        expect(flight.get('depart')).toBe('2026-12-29');
        expect(flight.get('return')).toBe('2026-12-30');
        const hotel = new URLSearchParams(golfHotelHref('Phuket', '2026-12-29', 2, 'TH', '2026-12-29').split('?')[1]);
        expect(hotel.get('checkIn')).toBe('2026-12-29');
        expect(hotel.get('checkOut')).toBe('2026-12-30');
    });
});

describe('a partner course', () => {
    it('with only a province for a town flies to the airport that serves it', async () => {
        holding({ Bangkok: 30 });
        renderWithIntl(
            <GolfTripExtras partner city="Pathumthani" country="Thailand" date="2027-01-08" players={2}
                address="99 Moo2 Tiwanon Road, Bang Kadi, Sub-District, Muang Pathum Thani District, Pathum Thani 12000" />,
        );
        const flight = await screen.findByRole('link', { name: /Fly to Bangkok \(BKK\)/ });
        expect(flight).toHaveAttribute('href', expect.stringContaining('destination=Bangkok+%28BKK%29'));
        const hotel = await screen.findByRole('link', { name: /Stay in Bangkok, near the course/ });
        expect(new URLSearchParams(hotel.getAttribute('href')!.split('?')[1]).get('countryCode')).toBe('TH');
        expect(autocompleteDestinations).not.toHaveBeenCalled();
    });

    it('with no town at all still gets both, from its address', async () => {
        holding({ Bangkok: 30 });
        renderWithIntl(<GolfTripExtras partner city="" country="Thailand" address="89/1, Hua Samrong, Plaeng Yao District, Chachoengsao 24190" date="2027-01-08" players={2} />);
        expect(await screen.findByRole('link', { name: /Fly to Bangkok \(BKK\)/ })).toBeInTheDocument();
        expect(await screen.findByRole('link', { name: /Stay in Bangkok, near the course/ })).toBeInTheDocument();
    });

    it('filed under Malaysia but on Batam flies to Batam and stays in Indonesia', async () => {
        holding({ Batam: 5 });
        renderWithIntl(
            <GolfTripExtras partner city="Batam" country="Malaysia" date="2027-01-08" players={2}
                address="Jl. Diponegoro No.24, Tj. Riau, Kec. Sekupang, Kota Batam, Kepulauan Riau 29425, Indonesia" />,
        );
        expect(await screen.findByRole('link', { name: /Fly to Batam \(BTH\)/ })).toBeInTheDocument();
        const hotel = await screen.findByRole('link', { name: /Stay near Batam/ });
        expect(new URLSearchParams(hotel.getAttribute('href')!.split('?')[1]).get('countryCode')).toBe('ID');
        expect(http.get).toHaveBeenCalledWith('/hotels/count?city=Batam&cc=ID', expect.anything());
    });

    it('in no area we know is offered no flight, and its town is not looked up as an airport', async () => {
        holding({});
        renderWithIntl(<GolfTripExtras partner city="Atlantis" country="Thailand" players={2} />);
        expect(await screen.findByRole('link', { name: /Stay near Atlantis/ })).toBeInTheDocument();
        expect(autocompleteDestinations).not.toHaveBeenCalled();
        expect(screen.queryByRole('link', { name: /Fly to/ })).toBeNull();
    });

    it('offers both where we hold no hotels near it: the stay goes to the area\'s main town', async () => {
        holding({});
        renderWithIntl(<GolfTripExtras partner city="Alor Gajah" country="Malaysia" address="Simpang Ampat, 78000 Alor Gajah, Melaka, Malaysia" date="2027-01-08" players={2} />);
        expect(await screen.findByRole('link', { name: /Fly to Kuala Lumpur \(KUL\)/ })).toBeInTheDocument();
        await waitFor(() => expect(http.get).toHaveBeenCalledWith('/hotels/count?city=Melaka&cc=MY', expect.anything()));
        const hotel = await screen.findByRole('link', { name: /Stay in Melaka, near the course/ });
        const qs = new URLSearchParams(hotel.getAttribute('href')!.split('?')[1]);
        expect(qs.get('destination')).toBe('Melaka');
        expect(qs.get('countryCode')).toBe('MY');
        expect(qs.get('checkIn')).toBe('2027-01-07');
    });

    it('on Bintan flies to Singapore, says the ferry is next, and stays in Lagoi', async () => {
        holding({ Lagoi: 29 });
        renderWithIntl(
            <GolfTripExtras partner city="Bintan" country="Indonesia" date="2027-01-08" players={2}
                address="Jl. Perigi Raja, Lagoi North Bintan, Kabupaten Bintan, Kepulauan Riau 29152, Indonesia" />,
        );
        const flight = await screen.findByRole('link', { name: /Fly to Singapore \(SIN\)/ });
        expect(flight).toHaveTextContent('then the ferry to Bintan');
        expect(flight).toHaveAttribute('href', expect.stringContaining('destination=Singapore+%28SIN%29'));
        const hotel = await screen.findByRole('link', { name: /Stay in Lagoi, near the course/ });
        expect(new URLSearchParams(hotel.getAttribute('href')!.split('?')[1]).get('countryCode')).toBe('ID');
    });
});
