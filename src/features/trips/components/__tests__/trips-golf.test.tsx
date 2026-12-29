/**
 * My Bookings while our own golf is kept and not shown (ADR-0010): no Golf tab, and our golf
 * bookings are not asked for, since golf is booked on Deemples' site. Once ours are shown, both are back.
 */
import React from 'react';
import { render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextIntlClientProvider } from 'next-intl';
import en from '@/locales/en.json';

const get = vi.fn();
vi.mock('@/shared/lib/http', () => ({
    http: { get: (...a: unknown[]) => get(...a), post: vi.fn() },
}));
// Stable, like the real one: the list's effect depends on the router.
const router = { push: vi.fn(), back: vi.fn(), replace: vi.fn() };
vi.mock('@/i18n/navigation', () => ({
    Link: ({ href, children, ...rest }: { href: string; children: React.ReactNode } & Record<string, unknown>) => (
        <a href={href} {...rest}>{children}</a>
    ),
    useRouter: () => router,
}));

import { TripsList } from '../trips-list';

const wrap = () =>
    render(<NextIntlClientProvider locale="en" messages={en as never}><TripsList /></NextIntlClientProvider>);
const tabs = async () =>
    within(await screen.findByRole('group', { name: 'My Bookings' })).getAllByRole('button').map((b) => b.textContent ?? '');
const askedForGolf = () => get.mock.calls.some(([path]) => String(path).startsWith('/golf/'));

beforeEach(() => {
    vi.clearAllMocks();
    get.mockImplementation(async () => ({ success: true, data: [] }));
});
afterEach(() => vi.unstubAllEnvs());

describe('My Bookings and golf', () => {
    it('has no Golf tab, and asks for no golf bookings, while our own golf is hidden', async () => {
        wrap();
        expect((await tabs()).some((t) => t.startsWith('Golf'))).toBe(false);
        await waitFor(() => expect(get).toHaveBeenCalledWith('/bookings'));
        expect(askedForGolf()).toBe(false);
    });

    it('has both once our own golf is shown', async () => {
        vi.stubEnv('NEXT_PUBLIC_SHOW_OWN_GOLF', 'true');
        wrap();
        expect((await tabs()).some((t) => t.startsWith('Golf'))).toBe(true);
        await waitFor(() => expect(askedForGolf()).toBe(true));
    });
});
