/** The flight results page on a round trip: the outbound first, then a return sold with it. */
import React from 'react';
import { act, render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextIntlClientProvider } from 'next-intl';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import en from '@/locales/en.json';
import { answer } from '@/features/referrals/__tests__/lounge-fixtures';

const { push, post } = vi.hoisted(() => ({ push: vi.fn(), post: vi.fn() }));

// The page's address, followed through pushState and Back as Next follows it.
vi.mock('next/navigation', async () => {
    const { useMemo, useSyncExternalStore } = await import('react');
    const listeners = new Set<() => void>();
    const native = window.history.pushState.bind(window.history);
    window.history.pushState = (...args) => { native(...args); listeners.forEach((l) => l()); };
    window.addEventListener('popstate', () => listeners.forEach((l) => l()));
    const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
    return {
        useSearchParams: () => {
            const search = useSyncExternalStore(subscribe, () => window.location.search);
            return useMemo(() => new URLSearchParams(search), [search]);
        },
    };
});
vi.mock('@/i18n/navigation', () => ({
    Link: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a>,
    useRouter: () => ({ push, replace: vi.fn(), back: vi.fn() }),
    getPathname: ({ href }: { href: string }) => href,
}));
vi.mock('@/shared/lib/http', () => ({ http: { post: (...a: unknown[]) => post(...a), get: vi.fn(async () => ({})) } }));
vi.mock('@/shared/auth/store', () => ({ useAuthStore: () => ({ user: null, isLoading: false }) }));
vi.mock('@/shared/components/ThemeContext', () => ({ useTheme: () => ({ theme: 'light', toggleTheme: vi.fn() }) }));
vi.mock('@/features/flights/components/flight-search-top-bar', () => ({ FlightSearchTopBar: () => null }));
vi.mock('@/features/flights/components/PriceAlertButton', () => ({ PriceAlertButton: () => null }));
vi.mock('@/features/referrals/components/recommended-referrals', () => ({ RecommendedReferrals: () => null }));

import { FlightSearchClient } from '@/app/[locale]/flights/search/flight-search-client';

vi.stubGlobal('scrollTo', vi.fn());
vi.setConfig({ testTimeout: 20_000 });
const SHOWN = { timeout: 5_000 };

const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
const SEARCH = `origin=MNL&destination=ICN&depart=${day(90)}&return=${day(97)}&tripType=round-trip&adults=1`;

const seg = (segmentIndex: number, flightNumber: string, airlineName: string, origin: string, destination: string, time: string) => ({
    segmentIndex, airline: 'ZZ', airlineName, flightNumber, origin, destination,
    departure: { airport: origin, time }, arrival: { airport: destination, time }, duration: 240, stops: 0, cabinClass: 'economy',
});
function pair(offerId: string, total: number, out: string, back: string, refundable = false) {
    return {
        offerId, provider: 'duffel', price: { total, base: total, taxes: 0, currency: 'USD', pricePerAdult: total },
        segments: [
            seg(0, out, `${out} Air`, 'MNL', 'ICN', `${day(90)}T08:00:00`),
            seg(1, back, `${back} Air`, 'ICN', 'MNL', `${day(97)}T18:00:00`),
        ],
        totalDuration: 480, sliceDurations: [240, 240], totalStops: 0, refundable,
        normalizedPriceUsd: total, bestScore: 0, physicalFlightId: offerId,
    };
}
const OFFERS = [
    pair('o1', 300, 'OUT1', 'BACK1'), pair('o2', 340, 'OUT1', 'BACK2', true),
    pair('o3', 500, 'OUT2', 'BACK1'), pair('o4', 520, 'OUT2', 'BACK3'),
];

const cards = () => screen.getAllByRole('article').map((c) => c.querySelector('h3')?.textContent);
const select = (i: number) => fireEvent.click(screen.getAllByRole('article')[i].querySelector<HTMLButtonElement>('button.h-11')!);
const searches = () => post.mock.calls.filter((c) => c[0] === '/api/flights/search');

/** What the airline answers about an offer's price: by default, nothing it can say. */
let prices: Record<string, object> = {};
/** Held, the airline has not answered yet. */
let held: Promise<void> | null = null;
const checks = () => post.mock.calls.filter((c) => c[0] === '/api/flights/revalidate').map((c) => c[1].flightPayload);

const open = (search = SEARCH) => {
    window.history.replaceState(null, '', `/flights/search?${search}`);
    render(
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
            <NextIntlClientProvider locale="en" messages={en as never}><FlightSearchClient /></NextIntlClientProvider>
        </QueryClientProvider>,
    );
};
const outboundStep = () => screen.findByRole('heading', { name: /Choose your outbound flight/ }, SHOWN);
const returnStep = () => screen.findByRole('heading', { name: /Choose your return flight/ }, SHOWN);

beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    prices = {};
    held = null;
    post.mockImplementation(async (path: string, body: { flightPayload: { offerId: string } }) => {
        if (path === '/api/flights/search') return { offers: OFFERS };
        if (path === '/api/flights/revalidate') await held;
        if (path === '/api/flights/revalidate') return prices[body.flightPayload.offerId] ?? { priceChanged: false };
        if (path === '/referrals/lounges') return answer();
        throw new Error(`unexpected POST ${path}`);
    });
});

describe('choosing a round trip', () => {
    it('lists each outbound once, at the least the trip can cost', async () => {
        open();
        await outboundStep();
        expect(cards()).toEqual(['OUT1 Air', 'OUT2 Air']);
        expect(screen.getByText('$300')).toBeInTheDocument();
        expect(screen.queryByText('$340')).not.toBeInTheDocument();
        expect(screen.getAllByText('From')).toHaveLength(2);
    });

    it('then lists only the returns sold with it, and checks out the pair chosen, both flights in it', async () => {
        open();
        await outboundStep();
        select(0);

        expect(await returnStep()).toHaveFocus();
        await waitFor(() => expect(cards()).toEqual(['BACK1 Air', 'BACK2 Air']));
        expect(screen.getByText(/OUT1 Air · OUT1/)).toBeInTheDocument();
        expect(push).not.toHaveBeenCalled();
        expect(searches()).toHaveLength(1);

        select(1);
        await waitFor(() => expect(push).toHaveBeenCalledTimes(1));
        const qs = new URLSearchParams(String(push.mock.calls[0][0]).split('?')[1]);
        expect(qs.get('offerId')).toBe('o2');
        expect(qs.get('totalAmount')).toBe('340');
        expect(qs.get('destination')).toBe('ICN');
        expect(qs.get('search')).toBe(SEARCH);
        // The airline is asked about, and checkout given, the whole offer rather than the leg shown.
        expect(checks().at(-1)).toEqual(OFFERS[1]);
        expect(JSON.parse(sessionStorage.getItem('selectedFlight')!).segments).toHaveLength(2);
    });

    it('goes back to the outbounds by Change and by the browser\'s Back, without searching again', async () => {
        open();
        await outboundStep();
        select(1);
        await returnStep();
        fireEvent.click(screen.getByRole('button', { name: 'Change' }));
        await outboundStep();

        select(0);
        await returnStep();
        act(() => window.history.back());
        await outboundStep();
        expect(searches()).toHaveLength(1);
    });

    it('keeps "refundable only" from one flight to the next', async () => {
        open();
        await outboundStep();
        fireEvent.click(screen.getByRole('switch', { name: 'Refundable' }));
        await waitFor(() => expect(cards()).toEqual(['OUT1 Air']));
        expect(screen.getByText('$340')).toBeInTheDocument();
        select(0);
        await returnStep();
        await waitFor(() => expect(cards()).toEqual(['BACK2 Air']));
    });

    it('asks the airline for the returns\' prices before showing them, dropping those sold out', async () => {
        prices = { o1: { offerExpired: true }, o2: { newPrice: 355, priceChanged: true } };
        let answerNow = () => {};
        held = new Promise((r) => { answerNow = r; });
        open();
        await outboundStep();
        select(0);
        await returnStep();
        expect(screen.queryAllByRole('article')).toHaveLength(0);
        expect(screen.getAllByText(/Checking the fare/).length).toBeGreaterThan(0);
        answerNow();

        await waitFor(() => expect(cards()).toEqual(['BACK2 Air']));
        expect(screen.getByText('$355')).toBeInTheDocument();
        expect(screen.queryByText('That fare is no longer available')).not.toBeInTheDocument();

        // Just confirmed, so neither asked again nor put to the traveller as a change.
        const asked = checks().length;
        select(0);
        await waitFor(() => expect(push).toHaveBeenCalledTimes(1));
        expect(String(push.mock.calls[0][0])).toContain('totalAmount=355');
        expect(checks()).toHaveLength(asked);
    });

    it('goes back to the outbounds still sold when an outbound has no return left, and says why until the next pick', async () => {
        prices = { o1: { offerExpired: true }, o2: { offerExpired: true } };
        open();
        await outboundStep();
        select(0);
        expect(await screen.findByText('That fare is no longer available', undefined, SHOWN)).toBeInTheDocument();
        await outboundStep();
        await waitFor(() => expect(cards()).toEqual(['OUT2 Air']));
        expect(window.location.search).not.toContain('outbound=');
        expect(searches()).toHaveLength(1);

        select(0);
        await returnStep();
        expect(screen.queryByText('That fare is no longer available')).not.toBeInTheDocument();
        await waitFor(() => expect(cards()).toEqual(['BACK1 Air', 'BACK3 Air']));
    });

    it('asks for an outbound again when the one in the address is no longer sold', async () => {
        open(`${SEARCH}&outbound=GONE@2020-01-01T00:00:00`);
        await outboundStep();
    });

    it('leaves a one way as it was: no steps', async () => {
        post.mockImplementation(async (path: string) => {
            if (path === '/api/flights/search') return { offers: OFFERS.slice(0, 1).map((o) => ({ ...o, segments: o.segments.slice(0, 1) })) };
            return path === '/referrals/lounges' ? answer() : { priceChanged: false };
        });
        open(SEARCH.replace(/&return=[^&]+/, ''));
        await screen.findByRole('article', undefined, SHOWN);
        expect(screen.queryByText(/Step 1 of 2/)).not.toBeInTheDocument();
        select(0);
        await waitFor(() => expect(push).toHaveBeenCalledTimes(1));
    });
});
