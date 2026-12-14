/**
 * The Saved and Alerts tabs say when their list has loaded: the account page's ad waits for that,
 * so the skeleton giving way to the list never moves it.
 */
import React from 'react';
import { act, render } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextIntlClientProvider } from 'next-intl';
import en from '@/locales/en.json';

const get = vi.hoisted(() => vi.fn());

vi.mock('@/i18n/navigation', () => ({
    Link: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a>,
}));
vi.mock('@/shared/lib/http', () => ({ http: { get, delete: vi.fn() } }));

import { SavedTripsSection } from '../saved-trips-section';
import { PriceAlertsSection } from '../price-alerts-section';

beforeEach(() => { get.mockReset(); });

describe.each([
    ['Saved', SavedTripsSection],
    ['Alerts', PriceAlertsSection],
] as const)('the %s tab', (_, Section) => {
    it('says it has loaded once its list has arrived, not before', async () => {
        let answer!: (v: unknown) => void;
        get.mockReturnValue(new Promise(resolve => { answer = resolve; }));
        const onLoaded = vi.fn();
        render(<NextIntlClientProvider locale="en" messages={en as never}><Section onLoaded={onLoaded} /></NextIntlClientProvider>);
        expect(onLoaded).not.toHaveBeenCalled();

        await act(async () => { answer([]); });
        expect(onLoaded).toHaveBeenCalled();
    });

    it('says so when the load failed too', async () => {
        get.mockRejectedValue(new Error('down'));
        const onLoaded = vi.fn();
        render(<NextIntlClientProvider locale="en" messages={en as never}><Section onLoaded={onLoaded} /></NextIntlClientProvider>);
        await act(async () => { await Promise.resolve(); });
        expect(onLoaded).toHaveBeenCalled();
    });
});
