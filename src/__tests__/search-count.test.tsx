import { act, screen } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, expect, it, vi } from 'vitest';
import { renderWithIntl } from '@/shared/testing/renderWithIntl';
import HotelSearchPage from '@/app/[locale]/search/hotel-results-client';

const params = new URLSearchParams({ destination: 'Manila', lat: '14.590449', lng: '120.980362' });
vi.mock('next/navigation', () => ({ useSearchParams: () => params }));
vi.mock('@/i18n/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('next/dynamic', () => ({ default: () => () => null }));
vi.mock('@/features/search/components/search-top-bar', () => ({ SearchTopBar: () => null }));
vi.mock('@/shared/components/ThemeContext', () => ({ useTheme: () => ({ theme: 'light' }) }));

beforeAll(() => Object.defineProperty(HTMLElement.prototype, 'scrollTo', { configurable: true, value: vi.fn() }));
afterAll(() => Reflect.deleteProperty(HTMLElement.prototype, 'scrollTo'));
afterEach(() => { vi.unstubAllGlobals(); sessionStorage.clear(); });

function openSearch() {
    let controller!: ReadableStreamDefaultController<Uint8Array>;
    const stream = new ReadableStream<Uint8Array>({ start(c) { controller = c; } });
    vi.stubGlobal('fetch', async (url: string) => url.endsWith('/hotels/search/stream')
        ? new Response(stream) : Response.json([]));
    renderWithIntl(<HotelSearchPage />);
    return {
        send: (frame: object) => act(async () => {
            controller.enqueue(new TextEncoder().encode('data: ' + JSON.stringify(frame) + '\n\n'));
        }),
        close: () => act(async () => { controller.close(); }),
    };
}

const hotels = ['A', 'B', 'C'].map(id => ({
    id, name: 'Hotel ' + id, lat: 14.59, lng: 120.98, price: 40, currency: 'USD',
}));

it('shows the final map count as soon as the API finishes checking prices', async () => {
    const stream = openSearch();
    await stream.send({ type: 'hotels', data: hotels });
    expect(await screen.findByText('Checking 3…')).toBeInTheDocument();
    await stream.send({ type: 'done', collecting: false, tgxCount: 3 });
    expect(await screen.findByText('3 Stays')).toBeInTheDocument();
    expect(screen.queryByText('Checking 3…')).toBeNull();
    await stream.close();
});

it('updates the provisional count until a collecting stream finishes', async () => {
    const stream = openSearch();
    await stream.send({ type: 'hotels', data: hotels });
    await stream.send({ type: 'done', collecting: true });
    expect(await screen.findByText('Checking 3…')).toBeInTheDocument();
    await stream.send({ type: 'remove', ids: ['C'] });
    expect(await screen.findByText('Checking 2…')).toBeInTheDocument();
    await stream.close();
    expect(await screen.findByText('2 Stays')).toBeInTheDocument();
});
