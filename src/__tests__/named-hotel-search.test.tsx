import React from 'react';
import { fireEvent, screen } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, expect, it, vi } from 'vitest';
import { renderWithIntl } from '@/shared/testing/renderWithIntl';
import type { MappableProperty } from '@/shared/components/map/types';
import HotelSearchPage from '@/app/[locale]/search/page';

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
        { offerId: 'refundable', price: 2468, currency: 'PHP' },
        { offerId: 'room-only', price: 2418, currency: 'PHP' },
    ] }],
};

beforeAll(() => Object.defineProperty(HTMLElement.prototype, 'scrollTo', { configurable: true, value: vi.fn() }));
afterAll(() => Reflect.deleteProperty(HTMLElement.prototype, 'scrollTo'));
afterEach(() => vi.unstubAllGlobals());

it('opens the exact hotel on the map with its dated rate, including after a supplier retry', async () => {
    const fetcher = vi.fn().mockResolvedValueOnce(Response.json({ ratesFailed: true, rooms: [] }))
        .mockResolvedValueOnce(Response.json(available));
    vi.stubGlobal('fetch', fetcher);
    renderWithIntl(<HotelSearchPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('A Hotel Baguio 2418 PHP @16.41219,120.59158')).toBeVisible();
    expect(fetcher).toHaveBeenCalledTimes(2);
    for (const [url] of fetcher.mock.calls) {
        expect(String(url)).toMatch(/\/hotels\/property\/6900272\?checkIn=2099-01-19&checkOut=2099-01-21&adults=2&children=1$/);
    }
});

it('shows the date editor when a named hotel has no rooms', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ ...available, rooms: [] })));
    renderWithIntl(<HotelSearchPage />);
    expect(await screen.findByText('No rooms available for the selected dates.')).toBeVisible();
    expect(screen.getByRole('button', { name: /change dates/i })).toBeVisible();
    expect(screen.queryByText(/2418 PHP/)).toBeNull();
});
