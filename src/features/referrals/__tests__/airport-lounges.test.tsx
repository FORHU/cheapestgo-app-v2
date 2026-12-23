import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, screen, within } from '@testing-library/react';
import { renderWithIntl } from '@/shared/testing/renderWithIntl';
import type { LoungeGroup } from '../hooks/useLounges';
import { airport, loungeAt } from './lounge-fixtures';

/**
 * One airport's offers, as the flight confirmation and My Trips draw them: a row per kind, every
 * one as a photo card, each opening LoungePair through our redirect page (which adds the brand's
 * tag). Until 2026-12-22 the section under the flight results drew them too; the results now show
 * each flight's own terminal's (flight-card-lounges.test.tsx).
 */

const api = vi.hoisted(() => ({ post: vi.fn() }));
vi.mock('@/shared/lib/http', () => ({ http: { get: vi.fn(async () => ({})), post: api.post, delete: vi.fn() } }));
vi.mock('@/shared/stores/search.store', () => ({ useUserCurrency: () => 'USD' }));
vi.mock('@/i18n/navigation', () => ({
    // next-intl's own, for `localePrefix: 'as-needed'`: English unprefixed, the rest under theirs.
    getPathname: ({ href, locale }: { href: string; locale: string }) => (locale === 'en' ? '' : `/${locale}`) + href,
    Link: ({ href, children, ...rest }: { href: string; children: React.ReactNode } & Record<string, unknown>) => (
        <a href={href} {...rest}>{children}</a>
    ),
}));
vi.mock('next/image', () => ({
    // eslint-disable-next-line @next/next/no-img-element
    default: ({ src, alt }: { src: string; alt: string }) => <img src={src} alt={alt} />,
}));

import { AirportGroup, loungesTitleKey } from '../components/airport-lounges';

const at = (code: string, city: string | null, count: number, leg: LoungeGroup['leg'] = 'outbound'): LoungeGroup =>
    ({ ...airport(code, city, count), leg });

beforeEach(() => {
    api.post.mockReset();
    window.dataLayer = [];
});

describe("an airport's lounges", () => {
    it('says which way the traveller is flying, and where', () => {
        renderWithIntl(<>
            <AirportGroup group={at('MNL', 'Manila', 1)} placement="trip_page" />
            <AirportGroup group={at('ICN', 'Seoul', 1, 'arrival')} placement="trip_page" />
            <AirportGroup group={at('ICN', null, 1, 'return')} placement="trip_page" />
        </>);
        expect(screen.getAllByRole('heading', { level: 3 }).map(h => h.textContent)).toEqual([
            'Flying out of Manila (MNL)', 'Landing in Seoul (ICN)', 'Flying home from ICN',
        ]);
    });

    it('splits an airport into a row per kind, lounges first', () => {
        const group = { ...at('MNL', 'Manila', 0), lounges: [loungeAt('MNL', 1, { kind: 'spa' }), loungeAt('MNL', 2), loungeAt('MNL', 3, { kind: 'sleep' }), loungeAt('MNL', 4)] };
        renderWithIntl(<AirportGroup group={group} placement="trip_page" />);
        expect(screen.getAllByRole('heading', { level: 4 }).map(h => h.textContent)).toEqual(['Lounges', 'Spas', 'Sleep pods']);
        expect(screen.getAllByRole('link', { name: /Lounge \d/ }).map(a => a.getAttribute('title')))
            .toEqual(['Lounge 2', 'Lounge 4', 'Lounge 1', 'Lounge 3']);
    });

    it('has no kind headings where there are only lounges', () => {
        renderWithIntl(<AirportGroup group={at('MNL', 'Manila', 2)} placement="trip_page" />);
        expect(screen.queryAllByRole('heading', { level: 4 })).toEqual([]);
    });

    it('is titled "and more" once anything at the airports is not a lounge', () => {
        expect(loungesTitleKey([at('MNL', 'Manila', 2)])).toBe('title');
        expect(loungesTitleKey([{ ...at('MNL', 'Manila', 0), lounges: [loungeAt('MNL', 1, { kind: 'spa' })] }])).toBe('titleMore');
    });

    it('shows every lounge LoungePair has at the airport, and no "See all"', () => {
        renderWithIntl(<AirportGroup group={at('MNL', 'Manila', 9)} placement="trip_page" />);
        expect(screen.getAllByRole('link', { name: /Lounge \d/ })).toHaveLength(9);
        expect(screen.getAllByRole('link')).toHaveLength(9);
    });

    it('draws a lounge as a photo card: its name, its price and its terminal on the photo, in that order', () => {
        renderWithIntl(<AirportGroup group={at('MNL', 'Manila', 2)} placement="trip_page" />);

        const first = screen.getByRole('link', { name: /Lounge 1/ });
        const [name, price, terminal] = [
            within(first).getByText('Lounge 1'), within(first).getByText('From $31'), within(first).getByText('Terminal 1'),
        ];
        expect(name.compareDocumentPosition(price) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        expect(price.compareDocumentPosition(terminal) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        expect(name).not.toHaveClass('sr-only');
        expect(first).toHaveAttribute('title', 'Lounge 1');
        expect(first.querySelector('img')).toHaveAttribute('src', 'https://images.loungepair.com/1.jpg');

        // No photo: the card keeps its shape, with a sofa where the photo would be.
        const second = screen.getByRole('link', { name: /Lounge 2/ });
        expect(within(second).getByText('Lounge 2')).toBeInTheDocument();
        expect(within(second).getByText('Terminal 2')).toBeInTheDocument();
        expect(second.querySelector('img')).toBeNull();
    });

    it('names where the lounge is when LoungePair gives no terminal', () => {
        const group = { ...at('MNL', 'Manila', 0), lounges: [loungeAt('MNL', 1, { terminal: null })] };
        renderWithIntl(<AirportGroup group={group} placement="trip_page" />);
        const card = screen.getByRole('link', { name: /Lounge 1/ });
        expect(within(card).getByText('Airside, near gate 11')).toBeInTheDocument();
    });

    it('shows the name and the place when LoungePair gives no price', () => {
        const group = { ...at('MNL', 'Manila', 0), lounges: [loungeAt('MNL', 1, { price: null })] };
        renderWithIntl(<AirportGroup group={group} placement="trip_page" />);
        const card = screen.getByRole('link', { name: /Lounge 1/ });
        expect(within(card).queryByText(/^From /)).toBeNull();
        expect(within(card).getByText('Lounge 1', { selector: ':not(.sr-only)' })).toBeInTheDocument();
    });

    it('sends each lounge through our redirect page, in a new tab, marked sponsored', () => {
        renderWithIntl(<AirportGroup group={at('MNL', 'Manila', 2)} placement="trip_page" />);
        const links = screen.getAllByRole('link');
        expect(links).toHaveLength(2);
        links.forEach((link, i) => {
            const url = new URL(link.getAttribute('href')!, 'https://cheapestgo.com');
            expect(url.pathname).toBe('/go/loungepair');
            expect(url.searchParams.get('to')).toBe(`https://www.loungepair.com/at/MNL/lounge-${i + 1}/`);
            expect(link).toHaveAttribute('target', '_blank');
            expect(link).toHaveAttribute('rel', 'sponsored noopener');
            expect(link).toHaveTextContent('(opens in a new tab)');
        });
    });

    it('reports a click on a lounge, with where it stood', () => {
        renderWithIntl(<AirportGroup group={at('MNL', 'Manila', 5)} placement="trip_page" />);
        fireEvent.click(screen.getByRole('link', { name: /Lounge 5/ }));
        expect(window.dataLayer).toEqual([{
            event: 'lounge_clicked', referral_partner: 'loungepair', placement: 'trip_page', airport: 'MNL', leg: 'outbound', kind: 'lounge',
            lounge_id: 'MNL-5', position: 5, price: 35, currency: 'USD',
        }]);
    });

    it("opens the airport's own page, carrying the search, where there are lounges to compare", () => {
        renderWithIntl(<>
            <AirportGroup group={at('MNL', 'Manila', 2)} search="origin=MNL&destination=ICN&depart=2027-01-12" placement="trip_page" />
            <AirportGroup group={at('ICN', 'Seoul', 1, 'return')} search="origin=MNL&destination=ICN&depart=2027-01-12" placement="trip_page" />
            <AirportGroup group={at('ICN', 'Seoul', 2, 'arrival')} search="origin=MNL&destination=ICN&depart=2027-01-12" placement="trip_page" />
        </>);
        const link = screen.getByRole('link', { name: 'Compare lounges at Manila (MNL)' });
        expect(link).toHaveAttribute('href', '/flights/lounges?origin=MNL&destination=ICN&depart=2027-01-12&airport=MNL');
        expect(link).not.toHaveAttribute('target');
        // Seoul has the one on the way home, and the compare page is not for where the trip lands.
        expect(screen.queryByRole('link', { name: /Compare lounges at Seoul/ })).toBeNull();
    });
});
