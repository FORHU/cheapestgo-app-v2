import React from 'react';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { renderWithIntl } from '@/shared/testing/renderWithIntl';
import { earliestBookableDay } from '@/shared/lib/stay';
import type { SearchFrame } from '@/features/hotels/lib/search-stream';

const frames: { current: SearchFrame[] } = { current: [] };
const asked: { current: Record<string, unknown> | null } = { current: null };
const searches: Record<string, unknown>[] = [];

vi.mock('@/features/hotels/lib/search-stream', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/features/hotels/lib/search-stream')>()),
    searchFrames: async function* (body: Record<string, unknown>) {
        asked.current = body;
        searches.push(body);
        for (const frame of frames.current) yield frame;
    },
}));
// The suite runs on React 18, which has no `use`; the page only reads the route's params with it.
vi.mock('react', async (importOriginal) => {
    const react = await importOriginal<typeof import('react')>();
    return { ...react, default: react, use: (value: { slug: string }) => value };
});
vi.mock('@/shared/components/ThemeContext', () => ({ useTheme: () => ({ theme: 'light' }) }));
// The date control itself is the search page's, tested there; here it only hands back a stay.
vi.mock('@/features/search/components/stay-editor', () => ({
    StayEditor: ({ value, onApply }: { value: { checkIn: string }; onApply: (s: object) => void }) => (
        <button onClick={() => onApply({ checkIn: '2099-03-06', checkOut: '2099-03-09', adults: 3, children: 1, rooms: 2 })}>
            {`dates ${value.checkIn}`}
        </button>
    ),
}));
vi.mock('@/shared/components/header', () => ({ Header: () => null }));
vi.mock('@/features/hotels/components/hotel-results', () => ({
    HotelResults: ({ hotels, loading, error }: { hotels: { name: string }[]; loading: boolean; error: string | null }) => (
        <output>{loading ? 'loading' : error ?? (hotels.map(h => h.name).join(', ') || 'none')}</output>
    ),
}));

const { DestinationView } = await import('../destination-view');

const stay = (id: string, extra: Record<string, unknown>) =>
    ({ id, name: `Hotel ${id}`, price: 40, currency: 'USD', images: [], ...extra });

function render() {
    renderWithIntl(
        <DestinationView params={{ slug: 'siargao' } as unknown as Promise<{ slug: string }>} />,
    );
}

afterEach(() => { frames.current = []; asked.current = null; searches.length = 0; });

it('lists only the stays the supplier priced, never the catalogue it sent first', async () => {
    frames.current = [
        // The catalogue: last known prices, not an answer for these dates.
        { type: 'hotels', data: [stay('A', { priceLoading: true }), stay('B', { priceLoading: true }), stay('C', { priceLoading: true })] },
        // Priced on an availability card, and in a prices frame.
        { type: 'hotels', data: [stay('A', { priceLoading: false, price: 77 })] },
        { type: 'prices', data: [{ hotelId: 'C', price: 88, currency: 'USD' }] },
        { type: 'done', collecting: false },
    ];
    render();
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Hotel A, Hotel C'));
});

it('says prices could not be checked rather than listing unpriced stays when the supplier fails', async () => {
    frames.current = [
        { type: 'hotels', data: [stay('A', { priceLoading: true })] },
        { type: 'done', collecting: false, tgxFailed: true },
    ];
    render();
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Room availability could not be checked.'));
});

it('asks for a stay the supplier sells, not tomorrow', async () => {
    frames.current = [{ type: 'done', collecting: false }];
    render();
    await waitFor(() => expect(asked.current).not.toBeNull());
    expect(String(asked.current?.checkIn) >= earliestBookableDay()).toBe(true);
});

it('searches again, live, for the stay the visitor picks', async () => {
    frames.current = [{ type: 'done', collecting: false }];
    render();
    await waitFor(() => expect(searches).toHaveLength(1));
    fireEvent.click(screen.getByRole('button', { name: /^dates / }));
    await waitFor(() => expect(searches).toHaveLength(2));
    expect(searches[1]).toMatchObject({ checkIn: '2099-03-06', checkOut: '2099-03-09', adults: 3, children: 1, rooms: 2 });
    expect(screen.getByRole('button', { name: 'dates 2099-03-06' })).toBeTruthy();
});
