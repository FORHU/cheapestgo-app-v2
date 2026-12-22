import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { LoungeFetch, LoungeLogAnswer } from '@/features/admin/api/lounge-log.api';

const api = vi.hoisted(() => ({ log: vi.fn() }));
vi.mock('@/features/admin/api/lounge-log.api', () => ({ adminLoungesApi: api }));

import { LoungeLogView, REFRESH_MS } from '@/features/admin/components/lounge-log-view';

/**
 * The back office's LoungePair log: every fetch of the last 15 minutes, which failed, what each kept
 * and what each dropped and why.
 */

const fetched = (over: Partial<LoungeFetch> = {}): LoungeFetch => ({
    id: 'f-mnl', at: '2026-12-22T06:00:00.000Z', airport: 'MNL', city: 'Manila', partner: 'loungepair', mode: 'live',
    outcome: 'answered', ms: 180, error: null,
    lounges: [{ id: 'garden', name: 'Garden Lounge', kind: 'lounge', terminal: 'Terminal 3', price: { amount: 30, currency: 'USD' } }],
    dropped: [{ id: 'showers', name: 'Transit Showers', reason: 'bad_link', detail: 'showers.example' }],
    ...over,
});

const failed = fetched({
    id: 'f-hkg', airport: 'HKG', city: 'Hong Kong', outcome: 'failed', ms: 5001,
    error: 'TimeoutError: The operation was aborted due to timeout', lounges: [], dropped: [],
});
const quiet = fetched({ id: 'f-icn', airport: 'ICN', city: 'Seoul', dropped: [] });

const answer = (over: Partial<LoungeLogAnswer> = {}): LoungeLogAnswer => ({
    provider: { setting: 'loungepair', configured: true, pausedUntil: null },
    available: true, keptMinutes: 15, fetches: [failed, fetched(), quiet], ...over,
});

const rowOf = async (airport: string) => (await screen.findByText(airport)).closest('tr')!;
const airportsListed = () => screen.getAllByRole('button', { name: /^Show / }).map(b => b.textContent);

beforeEach(() => {
    api.log.mockReset().mockResolvedValue(answer());
});
afterEach(() => vi.useRealTimers());

describe('LoungeLogView', () => {
    it('says what the provider is and that entries go after 15 minutes', async () => {
        render(<LoungeLogView />);
        expect(await screen.findByText('Live')).toBeInTheDocument();
        expect(screen.getByText('Credentials set')).toBeInTheDocument();
        expect(screen.getByText(/deleted after 15 minutes, as LoungePair's terms require/)).toBeInTheDocument();
    });

    it('counts the fetches, the failed ones and the offers dropped', async () => {
        render(<LoungeLogView />);
        expect(within(await screen.findByTestId('stat-fetches')).getByText('3')).toBeInTheDocument();
        expect(within(screen.getByTestId('stat-failed')).getByText('1')).toBeInTheDocument();
        expect(within(screen.getByTestId('stat-dropped')).getByText('1')).toBeInTheDocument();
    });

    it('lists each fetch, newest first, with its result, counts and error', async () => {
        render(<LoungeLogView />);
        const hkg = await rowOf('HKG');
        expect(within(hkg).getByText('Failed')).toBeInTheDocument();
        expect(within(hkg).getByText('TimeoutError: The operation was aborted due to timeout')).toBeInTheDocument();
        const mnl = await rowOf('MNL');
        expect(within(mnl).getByText('Answered')).toBeInTheDocument();
        expect(within(mnl).getByText('Manila')).toBeInTheDocument();
        expect(airportsListed()).toEqual(['HKG', 'MNL', 'ICN']);
    });

    it('opens a fetch to show each lounge kept and each offer dropped, with the reason', async () => {
        render(<LoungeLogView />);
        await userEvent.click(await screen.findByRole('button', { name: 'Show MNL' }));
        const detail = screen.getByTestId('fetch-f-mnl');
        expect(within(detail).getByText('Garden Lounge')).toBeInTheDocument();
        expect(within(detail).getByText('USD 30')).toBeInTheDocument();
        expect(within(detail).getByText('Transit Showers')).toBeInTheDocument();
        expect(within(detail).getByText('Not a LoungePair link: showers.example')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Show MNL' })).toHaveAttribute('aria-expanded', 'true');
    });

    it('keeps only the problems when asked: failures and fetches that dropped something', async () => {
        render(<LoungeLogView />);
        await userEvent.click(await screen.findByRole('checkbox', { name: 'Problems only' }));
        expect(airportsListed()).toEqual(['HKG', 'MNL']);
    });

    it('keeps the airports whose code starts with what is typed', async () => {
        render(<LoungeLogView />);
        await userEvent.type(await screen.findByRole('textbox', { name: 'Airport' }), 'ic');
        expect(airportsListed()).toEqual(['ICN']);
    });

    it('says when nothing was fetched in the last 15 minutes', async () => {
        api.log.mockResolvedValue(answer({ fetches: [] }));
        render(<LoungeLogView />);
        expect(await screen.findByText(/No fetches in the last 15 minutes/)).toBeInTheDocument();
    });

    it('says when the log cannot be read', async () => {
        api.log.mockResolvedValue(answer({ available: false, fetches: [] }));
        render(<LoungeLogView />);
        expect(await screen.findByText(/The log isn't available because Redis isn't connected/)).toBeInTheDocument();
    });

    it('says when api-v2 cannot be reached, and tries again when asked', async () => {
        api.log.mockRejectedValueOnce(new Error('Not Found'));
        render(<LoungeLogView />);
        expect(await screen.findByText("Couldn't load the log.")).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
        expect(await screen.findByText('MNL')).toBeInTheDocument();
    });

    it('says until when LoungePair is not asked, and when credentials are missing', async () => {
        api.log.mockResolvedValue(answer({ provider: { setting: 'loungepair', configured: false, pausedUntil: '2026-12-22T06:05:00.000Z' } }));
        render(<LoungeLogView />);
        expect(await screen.findByText('Credentials missing')).toBeInTheDocument();
        expect(screen.getByText(/^Paused until /)).toBeInTheDocument();
    });

    it('asks again every 30 seconds, and on Refresh', async () => {
        vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
        render(<LoungeLogView />);
        await screen.findByText('MNL');
        expect(api.log).toHaveBeenCalledTimes(1);
        await act(async () => { vi.advanceTimersByTime(REFRESH_MS); });
        expect(api.log).toHaveBeenCalledTimes(2);
        await userEvent.click(screen.getByRole('button', { name: 'Refresh' }));
        expect(api.log).toHaveBeenCalledTimes(3);
    });
});
