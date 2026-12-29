/**
 * The photographer's credit beside a photo api-v2 found, as Google's Places terms and Commons
 * licences ask: read from the credit endpoint for the very query the image used.
 */
import React from 'react';
import { screen, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderWithIntl } from '@/shared/testing/renderWithIntl';
import { PhotoCredit, photoCreditUrl } from '@/shared/components/photos/photo-credit';

const fetchMock = vi.fn();
beforeEach(() => { fetchMock.mockReset(); vi.stubGlobal('fetch', fetchMock); });
afterEach(() => vi.unstubAllGlobals());

const ok = (body: unknown) => Promise.resolve(new Response(JSON.stringify(body)));

describe('photoCreditUrl', () => {
    it("asks the destination photo's own query at the credit endpoint, without the fallback flag", () => {
        expect(photoCreditUrl('https://api.example/api/v2/photos/destination?q=Clark%20Airport&fallback=404'))
            .toEqual({ url: 'https://api.example/api/v2/photos/destination/credit?q=Clark+Airport', kind: 'destination' });
    });

    it('resolves a path on our own host, as the trending tiles give it', () => {
        expect(photoCreditUrl('/api/v2/photos/destination?q=Seoul')?.url).toMatch(/\/api\/v2\/photos\/destination\/credit\?q=Seoul$/);
    });

    it("asks a nearby place's details for its credit", () => {
        expect(photoCreditUrl('https://api.example/api/v2/photos/poi?name=Cafe&lat=1&lng=2'))
            .toEqual({ url: 'https://api.example/api/v2/photos/poi?name=Cafe&lat=1&lng=2&full=true', kind: 'poi' });
    });

    it('asks nothing for our own photos or a supplier\'s', () => {
        expect(photoCreditUrl('/images/destinations/seoul.jpg')).toBeNull();
        expect(photoCreditUrl('https://cdn.hotel.example/room.jpg')).toBeNull();
        expect(photoCreditUrl(null)).toBeNull();
    });
});

describe('PhotoCredit', () => {
    it("shows Google's photographer", async () => {
        fetchMock.mockImplementation(() => ok({ credit: { name: 'Lea Santos', url: null, source: 'google', license: null } }));
        renderWithIntl(<PhotoCredit src="https://api.example/api/v2/photos/destination?q=Clark-1" />);
        expect(await screen.findByText('Photo: Lea Santos · Google Maps')).toBeInTheDocument();
    });

    it("shows a Commons photo's author and licence", async () => {
        fetchMock.mockImplementation(() => ok({ credit: { name: 'Jo Cruz', url: null, source: 'wikimedia', license: 'CC BY-SA 4.0' } }));
        renderWithIntl(<PhotoCredit src="https://api.example/api/v2/photos/destination?q=Clark-2" />);
        expect(await screen.findByText('Photo: Jo Cruz, CC BY-SA 4.0 · Wikimedia Commons')).toBeInTheDocument();
    });

    it("reads a nearby place's credit from its details", async () => {
        fetchMock.mockImplementation(() => ok({ name: 'Cafe', photoCredit: { name: 'Ana', url: null, source: 'google', license: null } }));
        renderWithIntl(<PhotoCredit src="https://api.example/api/v2/photos/poi?name=Cafe-3&lat=1&lng=2" />);
        expect(await screen.findByText('Photo: Ana · Google Maps')).toBeInTheDocument();
    });

    it('shows nothing, and asks nothing, for a photo of our own', async () => {
        const { container } = renderWithIntl(<PhotoCredit src="/images/destinations/seoul.jpg" />);
        await waitFor(() => expect(fetchMock).not.toHaveBeenCalled());
        expect(container).toBeEmptyDOMElement();
    });

    it('shows nothing when api-v2 has no credit, or sends something that is not one', async () => {
        fetchMock.mockImplementation(() => ok({ credit: { name: '<b>x</b>', source: 'elsewhere' } }));
        const { container } = renderWithIntl(<PhotoCredit src="https://api.example/api/v2/photos/destination?q=Clark-5" />);
        await waitFor(() => expect(fetchMock).toHaveBeenCalled());
        expect(container).toBeEmptyDOMElement();
    });
});
