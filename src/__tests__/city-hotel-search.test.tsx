import React from 'react';
import { act, screen, waitFor } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, expect, it, vi } from 'vitest';
import { renderWithIntl } from '@/shared/testing/renderWithIntl';
import type { MappableProperty } from '@/shared/components/map/types';
import HotelSearchPage from '@/app/[locale]/search/page';


const params = new URLSearchParams({ destination: 'Seoul', countryCode: 'KR', placeId: 'KR-11', rung: 'city',
    checkIn: '2099-01-19', checkOut: '2099-01-21', lat: '37.56', lng: '126.98', adults: '2', rooms: '2' });
vi.mock('next/navigation', () => ({ useSearchParams: () => params }));
vi.mock('@/i18n/navigation', () => ({ useRouter: () => ({ replace: vi.fn() }) }));
vi.mock('@/shared/components/ThemeContext', () => ({ useTheme: () => ({ theme: 'light' }) }));
vi.mock('@/shared/hooks/useMediaQuery', () => ({ useIsMobile: () => false }));
vi.mock('@/features/search/components/search-top-bar', () => ({ SearchTopBar: () => null }));
vi.mock('next/dynamic', () => ({ default: () =>
    ({ properties = [] }: { properties?: MappableProperty[] }) =>
        <output>{properties.map(p => p.name + ' ' + p.price).join(', ')}</output>,
}));
beforeAll(() => Object.defineProperty(HTMLElement.prototype, 'scrollTo', { configurable: true, value: vi.fn() }));
afterAll(() => Reflect.deleteProperty(HTMLElement.prototype, 'scrollTo'));
afterEach(() => { vi.unstubAllGlobals(); sessionStorage.clear(); params.delete('nearby'); });

it('renders the first confirmed city rate while the stream is open and isolates a nearby search', async () => {
    let controller!: ReadableStreamDefaultController<Uint8Array>;
    const requests: Record<string, unknown>[] = [];
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
        if (!url.endsWith('/hotels/search/stream')) return Response.json([]);
        requests.push(JSON.parse(String(init.body)));
        return new Response(new ReadableStream({ start(c) { controller = c; } }));
    });
    const frame = async (data: object) => act(async () => {
        controller.enqueue(new TextEncoder().encode('data: ' + JSON.stringify(data) + '\n\n'));
    });
    const hotel = { id: '111', name: 'Jung-gu Hotel', lat: 37.55, lng: 126.98, currency: 'USD' };
    const first = renderWithIntl(<HotelSearchPage />);
    await waitFor(() => expect(requests[0]).toMatchObject({ cityScope: 'city', placeId: 'KR-11', rooms: 2 }));
    await frame({ type: 'hotels', source: 'catalog', data: [
        { ...hotel, id: '222', name: 'Awaiting supplier', price: 0, priceLoading: true }, { ...hotel, price: 0, priceLoading: true }] });
    await frame({ type: 'hotels', source: 'availability', data: [{ ...hotel, price: 120, offerId: 'TGX:off' }] });
    expect(await screen.findByText('Jung-gu Hotel 120, Awaiting supplier 0')).toBeInTheDocument();
    const cached = () => Object.keys(sessionStorage).filter(k => k.startsWith('cg.search.v1.'));
    expect(cached()).toHaveLength(0);
    await frame({ type: 'remove', ids: ['222'] });
    await frame({ type: 'done', tgxCount: 1 });
    await waitFor(() => expect(cached()).toHaveLength(1));
    first.unmount();
    params.set('nearby', '1');
    renderWithIntl(<HotelSearchPage />);
    await waitFor(() => expect(requests[1]).toMatchObject({ cityScope: 'nearby' }));
    expect(screen.queryByText('Jung-gu Hotel 120')).toBeNull();
    await frame({ type: 'hotels', source: 'availability', data: [{ ...hotel, name: 'Incheon Hotel', price: 90 }] });
    await frame({ type: 'done', tgxCount: 1, incomplete: true });
    expect(await screen.findByText(/Includes nearby cities/)).toBeInTheDocument();
    expect(await screen.findByText('Some hotels could not be checked. Showing confirmed prices.')).toBeInTheDocument();
    expect(cached()).toHaveLength(1);
});
