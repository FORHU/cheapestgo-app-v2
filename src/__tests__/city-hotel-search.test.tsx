import React from 'react';
import { act, screen, waitFor } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, expect, it, vi } from 'vitest';
import { renderWithIntl } from '@/shared/testing/renderWithIntl';
import type { MappableProperty } from '@/shared/components/map/types';
import HotelSearchPage from '@/app/[locale]/search/hotel-results-client';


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
    await frame({ type: 'done', tgxCount: 1, collecting: true, contentPending: true });
    await waitFor(() => expect(cached()).toHaveLength(1));
    // Availability is final even if the optional photo service is slow or goes offline.
    await act(async () => { controller.error(new Error('photo connection closed')); });
    expect(screen.getByText('Jung-gu Hotel 120')).toBeInTheDocument();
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

it.each([
    ['country', 'Philippines', 'PH', '', ''],
    ['province', 'California', 'US', 'ne:USA-3521', ''],
    ['district', 'Poblacion', 'PH', 'ph:1380300020', 'Makati'],
])('preserves the selected %s through the browser request and its results', async (level,name,country,id,parent) => {
    const previous = params.toString();
    const calls: Record<string,unknown>[] = [];
    try {
        params.set('destination',name);
        params.set('countryCode',country);
        params.set('placeId',id);
        params.set('rung',level);
        if (level === 'country') {
            // Older country picks only set the type.
            params.delete('rung');
            params.set('destinationType','country');
        }
        if (parent) {
            params.set('canonicalCity',parent);
            params.set('districtName',name);
        }
        params.set('lat', level === 'province' ? '37.77' : '14.56');
        params.set('lng', level === 'province' ? '-122.42' : '121.03');
        const [lat,lng] = level === 'province' ? [34.05,-118.24] : level === 'country' ? [10.31,123.89] : [14.5677,121.0296];
        const frames = [
            {type:'hotels',source:'availability',data:[{ id:'333', name:'Confirmed stay', lat,lng, price:95,currency:'USD' }]},
            {type:'done',tgxCount:1},
        ].map(v=>'data: '+JSON.stringify(v)+'\n\n').join('');
        vi.stubGlobal('fetch', async (url:string, init:RequestInit) => {
            if (!url.endsWith('/hotels/search/stream')) return Response.json([]);
            calls.push(JSON.parse(String(init.body)));
            return new Response(frames);
        });
        renderWithIntl(<HotelSearchPage />);
        expect(await screen.findByText('Confirmed stay 95')).toBeInTheDocument();
        expect(calls[0]).toMatchObject({destination:name,rung:level,countryCode:country});
        if (id) expect(calls[0].placeId).toBe(id);
        if (parent) expect(calls[0]).toMatchObject({canonicalCity:parent,districtName:name});
        expect(calls[0].cityScope).toBeUndefined();
    } finally {
        for(const key of [...params.keys()]) params.delete(key);
        new URLSearchParams(previous).forEach((v,k)=>params.set(k,v));
    }
});
