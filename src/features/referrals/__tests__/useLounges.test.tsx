import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { airport, answer } from './lounge-fixtures';

/**
 * The lounges at the airports the trip leaves from: asked once per trip, beside the flight search,
 * and never an error anyone sees. Nothing is asked where lounges are not shown.
 */

const api = vi.hoisted(() => ({ post: vi.fn() }));
vi.mock('@/shared/lib/http', () => ({ http: { get: vi.fn(), post: api.post, delete: vi.fn() } }));
const visible = vi.hoisted(() => ({ value: true }));
vi.mock('@/shared/lib/features', () => ({ loungesVisible: () => visible.value }));

import { KEEP_MS, useLounges } from '../hooks/useLounges';
import type { LoungeAirport } from '../lib/loungepair';

const ROUND_TRIP: LoungeAirport[] = [{ code: 'MNL', leg: 'outbound' }, { code: 'ICN', leg: 'return' }];
const ROUTE = { origin: 'MNL', destination: 'ICN' };

function renderLounges(airports: LoungeAirport[], route: typeof ROUTE | null = ROUTE) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
    return renderHook(() => useLounges(airports, route), {
        wrapper: ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
    });
}

let warn: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
    api.post.mockReset();
    visible.value = true;
    warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
    warn.mockRestore();
    vi.useRealTimers();
});

describe('useLounges', () => {
    it("asks api-v2 once for the trip's airports, and answers those with lounges, in trip order, with their leg", async () => {
        api.post.mockResolvedValue(answer(airport('MNL', 'Manila', 2), airport('ICN', 'Seoul', 0)));
        const { result } = renderLounges(ROUND_TRIP);
        expect(result.current).toEqual({ status: 'loading' });

        await waitFor(() => expect(result.current.status).toBe('ready'));
        expect(api.post).toHaveBeenCalledTimes(1);
        expect(api.post).toHaveBeenCalledWith(
            '/referrals/lounges', { airports: ['MNL', 'ICN'], route: ROUTE }, expect.objectContaining({ signal: expect.any(AbortSignal) }),
        );
        expect(result.current).toEqual({ status: 'ready', groups: [{ ...airport('MNL', 'Manila', 2), leg: 'outbound' }] });
    });

    it('is hidden when no airport has lounges', async () => {
        api.post.mockResolvedValue(answer(airport('MNL', 'Manila', 0), airport('ICN', 'Seoul', 0)));
        const { result } = renderLounges(ROUND_TRIP);
        await waitFor(() => expect(result.current).toEqual({ status: 'hidden' }));
    });

    it('asks for the airport the trip lands at apart, and answers it in its place in the trip', async () => {
        api.post.mockResolvedValue({ ...answer(airport('MNL', 'Manila', 1), airport('ICN', 'Seoul', 2)), arrivals: [airport('ICN', 'Seoul', 1)] });
        const { result } = renderLounges([
            { code: 'MNL', leg: 'outbound' }, { code: 'ICN', leg: 'arrival' }, { code: 'ICN', leg: 'return' },
        ]);
        await waitFor(() => expect(result.current.status).toBe('ready'));
        expect(api.post).toHaveBeenCalledWith(
            '/referrals/lounges', { airports: ['MNL', 'ICN'], arrivals: ['ICN'], route: ROUTE }, expect.objectContaining({ signal: expect.any(AbortSignal) }),
        );
        const groups = result.current.status === 'ready' ? result.current.groups : [];
        expect(groups.map(g => [g.airport, g.leg, g.lounges.length])).toEqual([
            ['MNL', 'outbound', 1], ['ICN', 'arrival', 1], ['ICN', 'return', 2],
        ]);
    });

    it('takes an answer without arrivals for none', async () => {
        api.post.mockResolvedValue({ airports: [airport('MNL', 'Manila', 1)], partner: 'loungepair', mode: 'mock' });
        const { result } = renderLounges([{ code: 'MNL', leg: 'outbound' }, { code: 'ICN', leg: 'arrival' }]);
        await waitFor(() => expect(result.current.status).toBe('ready'));
        expect(result.current).toEqual({ status: 'ready', groups: [{ ...airport('MNL', 'Manila', 1), leg: 'outbound' }] });
    });

    it('is hidden, and says why in the console, when api-v2 fails', async () => {
        api.post.mockRejectedValue(new Error('offline'));
        const { result } = renderLounges(ROUND_TRIP);
        await waitFor(() => expect(result.current).toEqual({ status: 'hidden' }));
        expect(warn).toHaveBeenCalledWith('[lounges] airport lounges unavailable', expect.any(Error));
    });

    it("asks again before a price is older than LoungePair allows, and hides the section when it cannot", async () => {
        // api-v2 keeps an answer ten minutes; LoungePair allows 15 in all.
        expect(10 * 60_000 + KEEP_MS).toBeLessThan(15 * 60_000);

        vi.useFakeTimers({ shouldAdvanceTime: true });
        api.post.mockResolvedValue(answer(airport('MNL', 'Manila', 1), airport('ICN', 'Seoul', 0)));
        const { result } = renderLounges(ROUND_TRIP);
        await waitFor(() => expect(result.current.status).toBe('ready'));

        await act(() => vi.advanceTimersByTimeAsync(KEEP_MS));
        expect(api.post).toHaveBeenCalledTimes(2);
        expect(result.current.status).toBe('ready');

        api.post.mockRejectedValue(new Error('offline'));
        await act(() => vi.advanceTimersByTimeAsync(KEEP_MS));
        await waitFor(() => expect(result.current).toEqual({ status: 'hidden' }));
    });

    // The Lounges tab's "after landing at": no trip, and no airport it leaves from. api-v2 answers for
    // where a trip lands only beside one it leaves from, so the airport is asked about as both.
    it('asks about an airport for landing alone beside itself, and keeps only the landing answer', async () => {
        api.post.mockResolvedValue({ ...answer(airport('ICN', 'Seoul', 3)), arrivals: [airport('ICN', 'Seoul', 1)] });
        const { result } = renderLounges([{ code: 'ICN', leg: 'arrival' }], null);
        await waitFor(() => expect(result.current.status).toBe('ready'));
        expect(api.post).toHaveBeenCalledWith(
            '/referrals/lounges', { airports: ['ICN'], arrivals: ['ICN'] }, expect.objectContaining({ signal: expect.any(AbortSignal) }),
        );
        expect(result.current).toEqual({ status: 'ready', groups: [{ ...airport('ICN', 'Seoul', 1), leg: 'arrival' }] });
    });

    it('asks nothing without airports', () => {
        const { result } = renderLounges([]);
        expect(result.current).toEqual({ status: 'hidden' });
        expect(api.post).not.toHaveBeenCalled();
    });

    it('asks nothing where lounges are not shown', () => {
        visible.value = false;
        const { result } = renderLounges(ROUND_TRIP);
        expect(result.current).toEqual({ status: 'hidden' });
        expect(api.post).not.toHaveBeenCalled();
    });
});
