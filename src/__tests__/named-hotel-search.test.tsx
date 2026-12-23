import React from 'react';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, expect, it, vi } from 'vitest';
import { renderWithIntl } from '@/shared/testing/renderWithIntl';
import type { MappableProperty } from '@/shared/components/map/types';
import HotelSearchPage from '@/app/[locale]/search/hotel-results-client';

const params = new URLSearchParams({
    destination: 'A Hotel Baguio', hotelId: '6900272', checkIn: '2099-01-19', checkOut: '2099-01-21',
    adults: '2', children: '1',
});
vi.mock('next/navigation', () => ({ useSearchParams: () => params }));
vi.mock('@/i18n/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('@/shared/components/ThemeContext', () => ({ useTheme: () => ({ theme: 'light' }) }));
vi.mock('@/shared/hooks/useMediaQuery', () => ({ useIsMobile: () => false }));
vi.mock('@/features/search/components/search-top-bar', () => ({ SearchTopBar: () => null }));
vi.mock('next/dynamic', () => ({ default: () =>
    ({ properties, selectedId }: { properties: MappableProperty[]; selectedId: string | null }) => {
        const hotel = properties.find(p => p.id === selectedId);
        return hotel ? <output>{`${hotel.name} ${hotel.price} ${hotel.currency} @${hotel.coordinates.lat},${hotel.coordinates.lng}`}</output> : null;
    },
}));

const available = {
    content: { name: 'A Hotel Baguio', lat: 16.41219, lng: 120.59158 },
    rooms: [{ id: 'standard', rates: [
        { offerId: 'refundable', price: 2468, currency: 'PHP', retail: { nightly: 2686, total: 5372, currency: 'PHP' } },
        { offerId: 'room-only', price: 2418, currency: 'PHP', retail: { nightly: 2630, total: 5260, currency: 'PHP' } },
    ] }],
};

beforeAll(() => Object.defineProperty(HTMLElement.prototype, 'scrollTo', { configurable: true, value: vi.fn() }));
afterAll(() => Reflect.deleteProperty(HTMLElement.prototype, 'scrollTo'));
afterEach(() => vi.unstubAllGlobals());

/**
 * The page fades in, so `findByText` resolves while an ancestor is still at `opacity: 0`
 * and `toBeVisible()` fails on it. The find retries; a one-shot assertion on its result
 * does not. Both have to retry together, or the test passes alone and fails under load.
 */
const seen = (text: string) => waitFor(() => expect(screen.getByText(text)).toBeVisible());

it('opens the exact hotel on the map with its dated rate, including after a supplier retry', async () => {
    const fetcher = vi.fn().mockResolvedValueOnce(Response.json({ ratesFailed: true, rooms: [] }))
        .mockResolvedValueOnce(Response.json(available));
    vi.stubGlobal('fetch', fetcher);
    renderWithIntl(<HotelSearchPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Retry' }));
    await seen('A Hotel Baguio 2630 PHP @16.41219,120.59158');
    expect(fetcher).toHaveBeenCalledTimes(2);
    for (const [url] of fetcher.mock.calls) {
        expect(String(url)).toMatch(/\/hotels\/property\/6900272\?checkIn=2099-01-19&checkOut=2099-01-21&adults=2&children=1&currency=[A-Z]{3}$/);
    }
});

it('keeps the first mobile map lightweight until the traveler asks to explore it', async () => {
    vi.stubGlobal('matchMedia', () => ({
        matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn(),
    }));
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json(available)));
    renderWithIntl(<HotelSearchPage />);
    const open = await screen.findByRole('button', { name: 'Explore interactive map' });
    expect(screen.queryByText('A Hotel Baguio 2630 PHP @16.41219,120.59158')).toBeNull();
    fireEvent.click(open);
    await seen('A Hotel Baguio 2630 PHP @16.41219,120.59158');
    expect(screen.queryByRole('button', { name: 'Explore interactive map' })).toBeNull();
});

it('shows the date editor when a named hotel has no rooms', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ ...available, rooms: [] })));
    renderWithIntl(<HotelSearchPage />);
    await seen('No rooms available for the selected dates.');
    expect(screen.getByRole('button', { name: /change dates/i })).toBeVisible();
    expect(screen.queryByText(/2630 PHP/)).toBeNull();
});
