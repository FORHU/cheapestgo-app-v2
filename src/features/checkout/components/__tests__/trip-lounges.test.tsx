import React from 'react';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithIntl } from '@/shared/testing/renderWithIntl';
import ko from '@/locales/ko.json';
import type { NormalizedSegment } from '@/shared/types';
import { checkoutPalette } from '@/features/checkout/lib/palette';
import { airport, answer, loungeAt } from '@/features/referrals/__tests__/lounge-fixtures';

/**
 * The lounges on the flight confirmation: at the airports the booked trip leaves from, those in the
 * traveller's own terminal first, now that the airline has said which it is.
 */

const api = vi.hoisted(() => ({ post: vi.fn() }));
vi.mock('@/shared/lib/http', () => ({ http: { get: vi.fn(async () => ({})), post: api.post, delete: vi.fn() } }));
vi.mock('@/shared/stores/search.store', () => ({ useUserCurrency: () => 'USD' }));
vi.mock('@/i18n/navigation', () => ({
    getPathname: ({ href, locale }: { href: string; locale: string }) => (locale === 'en' ? '' : `/${locale}`) + href,
    Link: ({ href, children, ...rest }: { href: string; children: React.ReactNode } & Record<string, unknown>) => (
        <a href={href} {...rest}>{children}</a>
    ),
}));
vi.mock('next/image', () => ({
    // eslint-disable-next-line @next/next/no-img-element
    default: ({ src, alt }: { src: string; alt: string }) => <img src={src} alt={alt} />,
}));

import { TripLounges } from '../trip-lounges';

const leg = (origin: string, destination: string, slice = 0, terminal?: string): NormalizedSegment => ({
    segmentIndex: slice, airline: 'ZZ', origin, destination, duration: 60, stops: 0,
    departure: { airport: origin, terminal, time: '2027-01-07T10:00:00' },
    arrival: { airport: destination, time: '2027-01-07T12:00:00' },
});
const palette = checkoutPalette('light');
const settle = () => act(() => new Promise(resolve => setTimeout(resolve, 20)));

/** Answers each airport asked about with the lounges given for it. */
const lounges = (...at: ReturnType<typeof airport>[]) => api.post.mockImplementation(
    async (_path: string, body: { airports: string[] }) => answer(...at.filter(a => body.airports.includes(a.airport))),
);

let warn: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
    api.post.mockReset();
    window.dataLayer = [];
    warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => warn.mockRestore());

describe('the lounges on the flight confirmation', () => {
    it('shows every lounge at each airport the trip leaves from, and says who sells the passes', async () => {
        lounges(airport('MNL', 'Manila', 3), airport('SIN', 'Singapore', 6));
        renderWithIntl(<TripLounges palette={palette} slices={[[leg('MNL', 'SIN')], [leg('SIN', 'MNL', 1)]]} />);
        const section = await screen.findByRole('region', { name: 'Airport lounges' });
        await waitFor(() => expect(within(section).getAllByRole('heading', { level: 3 }).map(h => h.textContent)).toEqual([
            'Flying out of Manila (MNL)', 'Flying home from Singapore (SIN)',
        ]));
        expect(within(section).getAllByRole('link')).toHaveLength(9);
        expect(within(section).getByText('Booked and paid on LoungePair. Prices are confirmed there.')).toBeInTheDocument();
    });

    it('asks about each airport with the flight that leaves it', async () => {
        lounges();
        renderWithIntl(<TripLounges palette={palette} slices={[[leg('CEB', 'MNL'), leg('MNL', 'SIN')], [leg('SIN', 'CEB', 1)]]} />);
        await settle();
        expect(api.post.mock.calls.map(c => c[1])).toEqual([
            { airports: ['CEB'], route: { origin: 'CEB', destination: 'MNL' } },
            { airports: ['SIN'], route: { origin: 'SIN', destination: 'CEB' } },
        ]);
    });

    it("puts the lounges in the traveller's terminal first, and says why", async () => {
        lounges(airport('MNL', 'Manila', 3));
        renderWithIntl(<TripLounges palette={palette} slices={[[leg('MNL', 'SIN', 0, '3')]]} />);
        await screen.findByRole('region', { name: 'Airport lounges' });
        expect(screen.getAllByRole('link').map(a => a.getAttribute('title'))).toEqual(['Lounge 3', 'Lounge 1', 'Lounge 2']);
        expect(screen.getByText('Your flight leaves from Terminal 3, so lounges there come first.')).toBeInTheDocument();
    });

    it('only names the terminal when no lounge is in it, and says nothing when the airline gives none', async () => {
        lounges(airport('MNL', 'Manila', 2), airport('SIN', 'Singapore', 2));
        renderWithIntl(<TripLounges palette={palette} slices={[[leg('MNL', 'SIN', 0, '4')], [leg('SIN', 'MNL', 1)]]} />);
        await screen.findByText('Your flight leaves from Terminal 4.');
        await screen.findByText('Flying home from Singapore (SIN)');
        expect(screen.getAllByText(/Your flight leaves/)).toHaveLength(1);
        expect(screen.getAllByRole('link').map(a => a.getAttribute('title'))).toEqual(['Lounge 1', 'Lounge 2', 'Lounge 1', 'Lounge 2']);
    });

    it('opens LoungePair in a new tab, so the receipt stays, and reports it as from the confirmation', async () => {
        lounges({ ...airport('MNL', 'Manila', 0), lounges: [loungeAt('MNL', 1), loungeAt('MNL', 2)] });
        renderWithIntl(<TripLounges palette={palette} slices={[[leg('MNL', 'SIN', 0, '2')]]} />);
        const first = (await screen.findAllByRole('link'))[0];
        expect(first).toHaveAttribute('target', '_blank');
        expect(first).toHaveAttribute('rel', 'sponsored noopener');
        expect(first.getAttribute('href')).toMatch(/^\/go\/loungepair\?/);
        fireEvent.click(first);
        // Second cheapest at the airport, though it is the first card here.
        expect(window.dataLayer).toEqual([{
            event: 'lounge_clicked', referral_partner: 'loungepair', placement: 'booking_confirmed', airport: 'MNL', leg: 'outbound', kind: 'lounge',
            lounge_id: 'MNL-2', position: 2, price: 32, currency: 'USD',
        }]);
    });

    it('is not there when no airport has lounges, or when api-v2 fails', async () => {
        lounges(airport('MNL', 'Manila', 0));
        const none = renderWithIntl(<TripLounges palette={palette} slices={[[leg('MNL', 'SIN')]]} />);
        await settle();
        expect(none.container).toBeEmptyDOMElement();
        none.unmount();

        api.post.mockRejectedValue(new Error('down'));
        const failed = renderWithIntl(<TripLounges palette={palette} slices={[[leg('MNL', 'SIN')]]} />);
        await settle();
        expect(failed.container).toBeEmptyDOMElement();
    });

    it('keeps one airport when the other cannot be read', async () => {
        api.post.mockImplementation(async (_path: string, body: { airports: string[] }) => {
            if (body.airports[0] === 'MNL') throw new Error('down');
            return answer(airport('SIN', 'Singapore', 2));
        });
        renderWithIntl(<TripLounges palette={palette} slices={[[leg('MNL', 'SIN')], [leg('SIN', 'MNL', 1)]]} />);
        expect(await screen.findByText('Flying home from Singapore (SIN)')).toBeInTheDocument();
        expect(screen.queryByText(/Manila/)).toBeNull();
    });

    it("speaks the reader's language", async () => {
        lounges(airport('MNL', 'Manila', 3));
        renderWithIntl(<TripLounges palette={palette} slices={[[leg('MNL', 'SIN', 0, '3')]]} />, { locale: 'ko', messages: ko as never });
        await screen.findByRole('region', { name: ko.flights.lounges.title });
        expect(screen.getByText(/터미널 3/)).toBeInTheDocument();
    });

    it('is "Airport lounges and more" when an airport has more than lounges, a row each', async () => {
        lounges({ ...airport('MNL', 'Manila', 0), lounges: [loungeAt('MNL', 1), loungeAt('MNL', 2, { kind: 'spa' })] });
        renderWithIntl(<TripLounges palette={palette} slices={[[leg('MNL', 'SIN')]]} />);
        await screen.findByRole('region', { name: 'Airport lounges and more' });
        expect(screen.getAllByRole('heading', { level: 4 }).map(h => h.textContent)).toEqual(['Lounges', 'Spas']);
    });
});
