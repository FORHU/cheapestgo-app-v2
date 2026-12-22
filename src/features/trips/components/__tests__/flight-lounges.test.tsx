/**
 * The lounges on a flight's own page under My Trips: the same offers as on its confirmation, for as
 * long as the trip is going ahead and the airport is still to be left.
 */
import React from 'react';
import { act, fireEvent, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithIntl } from '@/shared/testing/renderWithIntl';
import { airport, answer } from '@/features/referrals/__tests__/lounge-fixtures';

const get = vi.fn();
const post = vi.fn();
vi.mock('@/shared/lib/http', () => ({
    http: { get: (...a: unknown[]) => get(...a), post: (...a: unknown[]) => post(...a) },
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }));
const router = { push: vi.fn(), back: vi.fn(), replace: vi.fn() };
vi.mock('@/i18n/navigation', () => ({
    getPathname: ({ href }: { href: string }) => href,
    Link: ({ href, children, ...rest }: { href: string; children: React.ReactNode } & Record<string, unknown>) => (
        <a href={href} {...rest}>{children}</a>
    ),
    useRouter: () => router,
}));
vi.mock('next/image', () => ({
    // eslint-disable-next-line @next/next/no-img-element
    default: ({ src, alt }: { src: string; alt: string }) => <img src={src} alt={alt} />,
}));

import { BookingDetail } from '../booking-detail';

const DAY = 86_400_000;
const inDays = (days: number) => new Date(Date.now() + days * DAY).toISOString();

const segment = (index: number, origin: string, destination: string, days: number, terminal: string | null = null) => ({
    segment_index: index, origin, destination, airline: 'ZZ', flight_number: `ZZ22${index}`,
    departure: inDays(days), arrival: inDays(days + 0.2), origin_terminal: terminal, destination_terminal: null,
});

const flight = (over: Record<string, unknown> = {}) => ({
    id: 'row-1', type: 'flight', status: 'ticketed', pnr: 'XK4P2Q', provider: 'duffel', trip_type: 'round-trip',
    total_price: '100.00', charged_price: '102.50', currency: 'USD', created_at: inDays(-1),
    flight_segments: [segment(0, 'MNL', 'SIN', 10, '3'), segment(1, 'SIN', 'MNL', 17)],
    passengers: [{ first_name: 'Juan', last_name: 'dela Cruz', type: 'adult' }],
    ...over,
});

function open(row: Record<string, unknown>) {
    get.mockImplementation(async (path: string) => ({ success: true, data: path.startsWith('/golf/') ? [] : [row] }));
    return renderWithIntl(<BookingDetail id="row-1" />);
}

const asked = () => post.mock.calls.filter(c => c[0] === '/referrals/lounges').map(c => c[1].airports);
/** The page's panel, by its heading: the page's panels are not landmarks. */
const panel = async () => (await screen.findByRole('heading', { name: 'Airport lounges' })).closest('section')!;
const settle = () => act(() => new Promise(resolve => setTimeout(resolve, 40)));

beforeEach(() => {
    vi.clearAllMocks();
    window.dataLayer = [];
    post.mockImplementation(async (path: string, body: { airports: string[] }) => {
        if (path === '/flights/refresh-status') return { status: 'ticketed', changed: false };
        if (path === '/referrals/lounges') return answer(...[airport('MNL', 'Manila', 3), airport('SIN', 'Singapore', 2)].filter(a => body.airports.includes(a.airport)));
        throw new Error(`unexpected POST ${path}`);
    });
});

describe("the lounges on a flight's page", () => {
    it("shows every lounge at the airports still to be left, the traveller's terminal first", async () => {
        open(flight());
        await screen.findByText('Flying home from Singapore (SIN)');
        const lounges = within(await panel());
        expect(lounges.getByText('Flying out of Manila (MNL)')).toBeInTheDocument();
        expect(lounges.getByText('Booked and paid on LoungePair. Prices are confirmed there.')).toBeInTheDocument();
        expect(lounges.getByText('Your flight leaves from Terminal 3, so lounges there come first.')).toBeInTheDocument();
        expect(lounges.getAllByRole('link').map(a => a.getAttribute('title'))).toEqual(['Lounge 3', 'Lounge 1', 'Lounge 2', 'Lounge 1', 'Lounge 2']);
    });

    it('comes after the payment and the documents', async () => {
        open(flight());
        const lounges = await panel();
        expect(screen.getByRole('heading', { name: 'Payment' }).compareDocumentPosition(lounges)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    });

    it('opens LoungePair in a new tab, and reports it as from this page', async () => {
        open(flight());
        const [first] = within(await panel()).getAllByRole('link');
        expect(first).toHaveAttribute('target', '_blank');
        fireEvent.click(first);
        expect(window.dataLayer).toEqual([expect.objectContaining({ event: 'lounge_clicked', placement: 'trip_page', airport: 'MNL', lounge_id: 'MNL-3' })]);
    });

    it('keeps only the way home once the traveller has flown out', async () => {
        open(flight({ flight_segments: [segment(0, 'MNL', 'SIN', -3, '3'), segment(1, 'SIN', 'MNL', 4)] }));
        expect(await screen.findByText('Flying home from Singapore (SIN)')).toBeInTheDocument();
        expect(asked()).toEqual([['SIN']]);
    });

    it('is not asked for once the trip is over', async () => {
        open(flight({ flight_segments: [segment(0, 'MNL', 'SIN', -9), segment(1, 'SIN', 'MNL', -2)] }));
        await screen.findByRole('heading', { name: 'Payment' });
        await settle();
        expect(asked()).toEqual([]);
        expect(screen.queryByRole('heading', { name: 'Airport lounges' })).toBeNull();
    });

    it.each(['cancelled', 'cancel_requested', 'cancel_failed', 'refund_pending', 'refund_failed', 'refunded', 'failed'])(
        'is not asked for on a booking that is %s', async status => {
            open(flight({ status }));
            await screen.findByRole('heading', { name: 'Payment' });
            await settle();
            expect(asked()).toEqual([]);
        },
    );

    it.each(['confirmed', 'booked', 'pnr_created', 'awaiting_ticket'])('is there on one that is %s, before its ticket', async status => {
        open(flight({ status }));
        expect(await panel()).toBeInTheDocument();
    });

    it("is not on a hotel's page", async () => {
        open({
            id: 'row-1', type: 'hotel', status: 'confirmed', booking_id: 'CG-1', property_name: 'Hotel', currency: 'USD',
            total_price: 100, check_in: inDays(3), check_out: inDays(5), guests_adults: 2, guests_children: 0, created_at: inDays(-1),
        });
        await screen.findByRole('heading', { name: 'Payment' });
        await settle();
        expect(asked()).toEqual([]);
    });
});
