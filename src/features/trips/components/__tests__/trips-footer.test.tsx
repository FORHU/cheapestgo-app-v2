/**
 * What goes under My Bookings (the page's ad) waits for the list: drawn under the loading
 * skeletons, it would be moved when they gave way to rows of another height.
 */
import React from 'react';
import { act, render, screen } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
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

beforeEach(() => { vi.clearAllMocks(); });

describe('the footer under My Bookings', () => {
    it('is held back while the list loads, and shown once it has loaded', async () => {
        let answer!: (v: unknown) => void;
        get.mockImplementation((path: string) => path.startsWith('/golf/')
            ? Promise.resolve({ success: true, data: [] })
            : new Promise(resolve => { answer = resolve; }));
        render(
            <NextIntlClientProvider locale="en" messages={en as never}>
                <TripsList footer={<p>the footer</p>} />
            </NextIntlClientProvider>,
        );
        expect(screen.queryByText('the footer')).not.toBeInTheDocument();

        await act(async () => { answer({ success: true, data: [] }); });
        expect(await screen.findByText('the footer')).toBeInTheDocument();
    });

    it('is shown under a list that failed to load as well', async () => {
        get.mockImplementation((path: string) => path.startsWith('/golf/')
            ? Promise.resolve({ success: true, data: [] })
            : Promise.reject(Object.assign(new Error('down'), { status: 503 })));
        render(
            <NextIntlClientProvider locale="en" messages={en as never}>
                <TripsList footer={<p>the footer</p>} />
            </NextIntlClientProvider>,
        );
        expect(await screen.findByText('the footer')).toBeInTheDocument();
    });
});
