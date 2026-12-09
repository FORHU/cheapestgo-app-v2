import React from 'react';
import { screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, it, expect, vi } from 'vitest';
import { renderWithIntl } from '@/shared/testing/renderWithIntl';

vi.mock('@/i18n/navigation', () => ({
    Link: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
        <a href={href} {...rest}>{children}</a>
    ),
}));
const post = vi.hoisted(() => vi.fn());
vi.mock('@/shared/lib/http', () => ({ http: { post } }));

import { RecommendationsStrip } from '../components/recommendations-strip';
import { TripRecommendations } from '../components/trip-recommendations';
import { REQUEST, ownHotelPick, partnerPick } from './fixtures';

const hotelHref = (id: string) => `/property/${id}`;

describe('RecommendationsStrip', () => {
    it('renders nothing without picks', () => {
        const { container } = renderWithIntl(<RecommendationsStrip picks={[]} />);
        expect(container).toBeEmptyDOMElement();
    });

    it('titles the picks and discloses the partner ones', () => {
        renderWithIntl(<RecommendationsStrip picks={[ownHotelPick, partnerPick()]} hotelHref={hotelHref} />);
        expect(screen.getByRole('heading', { name: 'Picked for your trip' })).toBeInTheDocument();
        expect(screen.getAllByRole('article')).toHaveLength(2);
        expect(screen.getByText(/may earn a commission/i)).toBeInTheDocument();
    });

    it('has no disclosure when every pick is our own', () => {
        renderWithIntl(<RecommendationsStrip picks={[ownHotelPick]} hotelHref={hotelHref} />);
        expect(screen.queryByText(/commission/i)).not.toBeInTheDocument();
    });

    it('sets up to four picks in one row on a wide screen, and five or more in rows of three', () => {
        const picks = (n: number) => Array.from({ length: n }, (_, i) => partnerPick({ title: `Partner ${i + 1}` }));
        const grid = () => screen.getAllByRole('article')[0].parentElement!;

        const { unmount } = renderWithIntl(<RecommendationsStrip picks={picks(4)} />);
        expect(grid()).toHaveClass('lg:grid-cols-4');
        unmount();

        renderWithIntl(<RecommendationsStrip picks={picks(6)} />);
        expect(grid()).toHaveClass('lg:grid-cols-3');
        expect(grid()).not.toHaveClass('lg:grid-cols-4');
    });

    it('drops picks the page cannot act on, and renders nothing when none are left', () => {
        const { container } = renderWithIntl(<RecommendationsStrip picks={[ownHotelPick]} />);
        expect(container).toBeEmptyDOMElement();
    });
});

describe('TripRecommendations', () => {
    it("shows the API's picks for the page's request", async () => {
        post.mockResolvedValue({ requestId: 'r', ranker: 'grok', picks: [partnerPick()] });
        renderWithIntl(
            <QueryClientProvider client={new QueryClient()}>
                <TripRecommendations request={REQUEST} />
            </QueryClientProvider>,
        );
        expect(await screen.findByRole('link', { name: /open getyourguide/i })).toBeInTheDocument();
        expect(post).toHaveBeenCalledWith('/recommendations', REQUEST);
    });
});
