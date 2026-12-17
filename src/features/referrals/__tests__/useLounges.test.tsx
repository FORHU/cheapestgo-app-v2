import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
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

import { useLounges } from '../hooks/useLounges';
import type { LoungeAirport } from '../lib/loungepair';

const ROUND_TRIP: LoungeAirport[] = [{ code: 'MNL', leg: 'outbound' }, { code: 'ICN', leg: 'return' }];

function renderLounges(airports: LoungeAirport[]) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
    return renderHook(() => useLounges(airports), {
        wrapper: ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
    });
}

let warn: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
    api.post.mockReset();
    visible.value = true;
    warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => warn.mockRestore());

describe('useLounges', () => {
    it("asks api-v2 once for the trip's airports, and answers those with lounges, in trip order, with their leg", async () => {
        api.post.mockResolvedValue(answer(airport('MNL', 'Manila', 2), airport('ICN', 'Seoul', 0)));
        const { result } = renderLounges(ROUND_TRIP);
        expect(result.current).toEqual({ status: 'loading' });

        await waitFor(() => expect(result.current.status).toBe('ready'));
        expect(api.post).toHaveBeenCalledTimes(1);
        expect(api.post).toHaveBeenCalledWith('/referrals/lounges', { airports: ['MNL', 'ICN'] }, expect.objectContaining({ signal: expect.any(AbortSignal) }));
        expect(result.current).toEqual({ status: 'ready', groups: [{ ...airport('MNL', 'Manila', 2), leg: 'outbound' }] });
    });

    it('is hidden when no airport has lounges', async () => {
        api.post.mockResolvedValue(answer(airport('MNL', 'Manila', 0), airport('ICN', 'Seoul', 0)));
        const { result } = renderLounges(ROUND_TRIP);
        await waitFor(() => expect(result.current).toEqual({ status: 'hidden' }));
    });

    it('is hidden, and says why in the console, when api-v2 fails', async () => {
        api.post.mockRejectedValue(new Error('offline'));
        const { result } = renderLounges(ROUND_TRIP);
        await waitFor(() => expect(result.current).toEqual({ status: 'hidden' }));
        expect(warn).toHaveBeenCalledWith('[lounges] airport lounges unavailable', expect.any(Error));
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
