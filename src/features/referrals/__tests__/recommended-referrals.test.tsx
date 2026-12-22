import React from 'react';
import { screen, waitFor, fireEvent, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderWithIntl } from '@/shared/testing/renderWithIntl';
import { QUERY, deepLink, referralOffer } from './fixtures';

/**
 * "Recommended Referrals": the partner's fares for the search on the page, drawn with the flight
 * offers' own card. It loads on its own, shows every offer cheapest first, sends a click to our
 * "Taking you to Aviasales" page in a new tab, and is simply not there when the partner has
 * nothing or fails.
 */

const api = vi.hoisted(() => ({ post: vi.fn() }));

vi.mock('@/shared/lib/http', () => ({ http: { get: vi.fn(async () => ({})), post: api.post, delete: vi.fn() } }));
vi.mock('@/shared/auth/store', () => ({ useAuthStore: () => ({ user: null }) }));
vi.mock('@/shared/stores/search.store', () => ({ useUserCurrency: () => 'USD' }));
vi.mock('@/i18n/navigation', () => ({
    useRouter: () => ({ push: vi.fn() }),
    Link: ({ children, href }: { children: React.ReactNode; href: string }) => <a href={href}>{children}</a>,
    // next-intl's own, for `localePrefix: 'as-needed'`: English unprefixed, the rest under theirs.
    getPathname: ({ href, locale }: { href: string; locale: string }) => (locale === 'en' ? '' : `/${locale}`) + href,
}));

import { RecommendedReferrals } from '../components/recommended-referrals';

const answer = (offers: ReturnType<typeof referralOffer>[], mode = 'data') =>
    ({ offers, partner: offers.length ? 'aviasales' : null, mode: offers.length ? mode : null });

const events = () => (window.dataLayer ?? []) as Record<string, unknown>[];

let warn: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
    api.post.mockReset();
    window.dataLayer = [];
    warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => warn.mockRestore());

describe('the Recommended Referrals section', () => {
    it('asks api-v2, not the partner, with the search on the page', async () => {
        api.post.mockResolvedValue(answer([referralOffer('5J188', 190)]));
        renderWithIntl(<RecommendedReferrals query={QUERY} />);
        await screen.findByRole('heading', { name: 'Recommended Referrals' });
        expect(api.post).toHaveBeenCalledTimes(1);
        expect(api.post).toHaveBeenCalledWith('/referrals/flights', QUERY, expect.objectContaining({ signal: expect.any(AbortSignal) }));
    });

    it('shows skeletons under its heading while the partner answers', async () => {
        api.post.mockReturnValue(new Promise(() => {}));
        renderWithIntl(<RecommendedReferrals query={QUERY} />);
        const section = await screen.findByRole('region', { name: 'Recommended Referrals' });
        expect(section).toHaveAttribute('aria-busy', 'true');
        expect(within(section).getByRole('status')).toHaveTextContent('Finding partner fares…');
        expect(within(section).queryByRole('link', { name: /Book on Aviasales/ })).not.toBeInTheDocument();
    });

    it('lists every offer, cheapest first, with the partner\'s note under the heading', async () => {
        api.post.mockResolvedValue(answer([
            referralOffer('KE624', 412),
            referralOffer('5J188', 190),
            referralOffer('UO535', 260, { stops: 1 }),
        ]));
        renderWithIntl(<RecommendedReferrals query={QUERY} />);

        const links = await screen.findAllByRole('link', { name: /Book on Aviasales/ });
        expect(links).toHaveLength(3);
        expect(links.map(a => new URL(a.getAttribute('href')!, 'https://x').searchParams.get('to'))).toEqual([
            deepLink('5J188'),
            deepLink('UO535'),
            deepLink('KE624'),
        ]);
        expect(screen.getByText(
            'These deals are booked on Aviasales. Prices may change and are confirmed on the partner\'s site.',
        )).toBeInTheDocument();
    });

    it('sends "Book on Aviasales" to our redirect page in a new tab, the partner\'s link riding along', async () => {
        api.post.mockResolvedValue(answer([referralOffer('5J188', 190)]));
        renderWithIntl(<RecommendedReferrals query={QUERY} />);

        // jsdom's name computation trims each part; a browser keeps the space between them.
        const link = await screen.findByRole('link', { name: /^Book on Aviasales\s*\(opens in a new tab\)$/ });
        expect(link).toHaveAttribute('href', `/go/aviasales?${new URLSearchParams({ to: deepLink('5J188') })}`);
        expect(link).toHaveAttribute('target', '_blank');
        expect(link.getAttribute('rel')).toContain('noopener');
        expect(link.getAttribute('rel')).toContain('sponsored');
    });

    it('labels a recently found price, and claims no refund terms for the partner\'s fare', async () => {
        api.post.mockResolvedValue(answer([referralOffer('5J188', 190), referralOffer('KE624', 412, { recentlyFound: false })]));
        renderWithIntl(<RecommendedReferrals query={QUERY} />);

        await screen.findAllByRole('link', { name: /Book on Aviasales/ });
        expect(screen.getAllByText('Recently found price')).toHaveLength(1);
        expect(screen.queryByText('Non-refundable')).not.toBeInTheDocument();
        // Not the Duffel card's own button: nothing here is booked on this site.
        expect(screen.queryByRole('button', { name: /select/i })).not.toBeInTheDocument();
    });

    it('shows ten offers, then ten more for each "Show More"', async () => {
        const many = Array.from({ length: 23 }, (_, i) => referralOffer(`5J${100 + i}`, 150 + i));
        api.post.mockResolvedValue(answer(many));
        renderWithIntl(<RecommendedReferrals query={QUERY} />);

        expect(await screen.findAllByRole('link', { name: /Book on Aviasales/ })).toHaveLength(10);
        fireEvent.click(screen.getByRole('button', { name: 'Show More (13 remaining)' }));
        expect(screen.getAllByRole('link', { name: /Book on Aviasales/ })).toHaveLength(20);
        fireEvent.click(screen.getByRole('button', { name: 'Show More (3 remaining)' }));
        expect(screen.getAllByRole('link', { name: /Book on Aviasales/ })).toHaveLength(23);
        expect(screen.queryByRole('button', { name: /Show More/ })).not.toBeInTheDocument();
    });

    it('reports a card past the first ten at its place in the whole list', async () => {
        const many = Array.from({ length: 12 }, (_, i) => referralOffer(`5J${100 + i}`, 150 + i));
        api.post.mockResolvedValue(answer(many));
        renderWithIntl(<RecommendedReferrals query={QUERY} />);

        fireEvent.click(await screen.findByRole('button', { name: /Show More/ }));
        fireEvent.click(screen.getAllByRole('link', { name: /Book on Aviasales/ })[11]);
        expect(events().find(e => e.event === 'referral_clicked')).toMatchObject({ position: 12, offer_id: 'aviasales:5J111' });
    });

    it('is not there at all when the partner has no offers', async () => {
        api.post.mockResolvedValue(answer([]));
        const { container } = renderWithIntl(<RecommendedReferrals query={QUERY} />);
        await waitFor(() => expect(api.post).toHaveBeenCalled());
        await waitFor(() => expect(container).toBeEmptyDOMElement());
        expect(events()).toEqual([]);
    });

    it('is not there at all when the call fails — logged, never shown to the traveller', async () => {
        api.post.mockRejectedValue(new Error('504 Gateway Timeout'));
        const { container } = renderWithIntl(<RecommendedReferrals query={QUERY} />);
        await waitFor(() => expect(warn).toHaveBeenCalledWith('[referrals] flight offers unavailable', expect.any(Error)));
        await waitFor(() => expect(container).toBeEmptyDOMElement());
    });

    it('asks nothing when there is no route to ask about', () => {
        const { container } = renderWithIntl(<RecommendedReferrals query={null} />);
        expect(container).toBeEmptyDOMElement();
        expect(api.post).not.toHaveBeenCalled();
    });
});

describe('the Recommended Referrals analytics', () => {
    it('reports the section shown once, with its offers and the search', async () => {
        api.post.mockResolvedValue(answer([referralOffer('KE624', 412), referralOffer('5J188', 190)]));
        renderWithIntl(<RecommendedReferrals query={QUERY} />);

        await screen.findAllByRole('link', { name: /Book on Aviasales/ });
        await waitFor(() => expect(events().filter(e => e.event === 'referral_section_shown')).toHaveLength(1));
        expect(events()[0]).toEqual({
            event: 'referral_section_shown',
            referral_partner: 'Aviasales',
            referral_mode: 'data',
            route: 'MNL-ICN',
            depart_date: '2027-01-12',
            offer_count: 2,
            cheapest_price: 190,
            currency: 'USD',
        });
    });

    it('reports a click with the price, the route and where the card stood', async () => {
        api.post.mockResolvedValue(answer([referralOffer('5J188', 190), referralOffer('UO535', 260, { stops: 1 })]));
        renderWithIntl(<RecommendedReferrals query={QUERY} />);

        const links = await screen.findAllByRole('link', { name: /Book on Aviasales/ });
        fireEvent.click(links[1]);

        expect(events().find(e => e.event === 'referral_clicked')).toEqual({
            event: 'referral_clicked',
            referral_partner: 'Aviasales',
            referral_mode: 'data',
            route: 'MNL-ICN',
            depart_date: '2027-01-12',
            offer_id: 'aviasales:UO535',
            price: 260,
            currency: 'USD',
            position: 2,
            airline: 'UO',
            stops: 1,
        });
    });
});
