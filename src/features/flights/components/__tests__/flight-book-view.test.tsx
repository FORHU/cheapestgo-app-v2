/**
 * `/flights/book` only hands a chosen flight over to checkout. It used to render nothing while it
 * did, and the page under it — the layout's footer — was all a phone showed until checkout arrived.
 */
import React from 'react';
import { screen } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderWithIntl } from '@/shared/testing/renderWithIntl';

const redirect = vi.hoisted(() => vi.fn());
vi.mock('@/i18n/navigation', () => ({ redirect }));
vi.mock('@/shared/components/ThemeContext', () => ({ useTheme: () => ({ theme: 'light', toggleTheme: vi.fn() }) }));

import FlightBookPage from '@/app/[locale]/flights/book/page';
import CheckoutLoading from '@/app/[locale]/checkout/loading';

beforeEach(() => {
    redirect.mockReset();
});

describe('handing a flight over to checkout', () => {
    it('redirects before hydration with the locale and all passenger parameters', async () => {
        const query = { offerId: 'off_1', origin: 'MNL', destination: 'NRT', childAge: ['4', '7'] };
        await FlightBookPage({ params: Promise.resolve({ locale: 'ko' }), searchParams: Promise.resolve(query) });
        expect(redirect).toHaveBeenCalledWith({ locale: 'ko', href: { pathname: '/checkout', query } });
    });

    it('goes home when there is no flight to book', async () => {
        await FlightBookPage({ params: Promise.resolve({ locale: 'en' }), searchParams: Promise.resolve({}) });
        expect(redirect).toHaveBeenCalledWith({ locale: 'en', href: '/' });
    });
});

describe('the checkout route, while it loads', () => {
    it('draws the checkout loading, a screen tall, so the footer is not all there is', () => {
        const { container } = renderWithIntl(<CheckoutLoading />);
        expect(screen.getByRole('status', { name: 'Loading checkout…' })).toBeInTheDocument();
        expect(container.querySelector('[data-checkout-skeleton]')).toHaveClass('min-h-screen');
    });
});
