/**
 * SHOPRO in account settings (AirangGo): "Connect SHOPRO" for an account with its own sign-in,
 * and, on the account SHOPRO's Travel button made, the way to the account the person already had.
 */

import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import en from '@/locales/en.json';

const state = vi.hoisted(() => ({
    user: null as null | { id: string; email: string | null; role: 'user' },
    linked: false,
    verified: true,
    logout: vi.fn(async () => {}),
}));

vi.mock('@/shared/lib/http', () => ({ http: { get: vi.fn(async () => ({ details: { shoproLinked: state.linked, emailVerified: state.verified } })) } }));
vi.mock('@/shared/auth/store', () => ({ useAuthStore: () => ({ user: state.user, logout: state.logout }) }));

import { BrandProvider } from '@/shared/components/BrandProvider';
import { env } from '@/shared/lib/env';
import { ShoproConnectSection } from './shopro-connect-section';

const ui = (brand = 'AirangGo') => render(
    <NextIntlClientProvider locale="en" messages={en}>
        <BrandProvider name={brand}>
            <ShoproConnectSection />
        </BrandProvider>
    </NextIntlClientProvider>,
);

beforeEach(() => {
    state.user = { id: 'u1', email: 'ji@example.com', role: 'user' };
    state.linked = false;
    state.verified = true;
    state.logout.mockClear();
    window.history.replaceState({}, '', '/account');
});

describe('ShoproConnectSection', () => {
    it('offers Connect SHOPRO through SHOPRO, coming back to the account page', async () => {
        ui();
        const link = await screen.findByRole('link', { name: 'Connect SHOPRO' });
        expect(link.getAttribute('href')).toBe(`${env.NEXT_PUBLIC_API_URL}/auth/shopro/start?connect=1&returnTo=%2Faccount`);
    });

    it('asks for the address to be confirmed before offering Connect SHOPRO, and offers it once it is', async () => {
        state.verified = false;
        ui();
        expect(await screen.findByTestId('shopro-needs-confirm')).toHaveTextContent('Confirm your email address above first');
        expect(screen.queryByRole('link', { name: 'Connect SHOPRO' })).toBeNull();
        const { act } = await import('@testing-library/react');
        act(() => { window.dispatchEvent(new Event('account:email-confirmed')); });
        expect(await screen.findByRole('link', { name: 'Connect SHOPRO' })).toBeTruthy();
    });

    it('says when the account is connected, and when trips were moved here', async () => {
        state.linked = true;
        window.history.replaceState({}, '', '/account?shopro=merged');
        ui();
        expect(await screen.findByRole('status')).toHaveTextContent('the trips you booked through SHOPRO have moved here');
        expect(screen.queryByRole('link', { name: 'Connect SHOPRO' })).toBeNull();
    });

    it('explains a refused connection', async () => {
        window.history.replaceState({}, '', '/account?error=shopro_linked_elsewhere&ref=0123456789ab');
        ui();
        expect(await screen.findByRole('alert')).toHaveTextContent('already connected to another AirangGo account');
    });

    it('on the account SHOPRO made, signs out and opens sign-in for the account the person already had', async () => {
        state.user = { id: 'u2', email: null, role: 'user' };
        state.linked = true;
        const assign = vi.fn();
        vi.stubGlobal('location', { ...window.location, assign, search: '' });
        ui();
        fireEvent.click(await screen.findByRole('button', { name: 'Sign in to my other account' }));
        await waitFor(() => expect(assign).toHaveBeenCalledWith('/login?returnTo=%2Faccount%3FconnectShopro%3D1'));
        expect(state.logout).toHaveBeenCalled();
        vi.unstubAllGlobals();
    });

    it('back from signing in to the other account, sets out the last step with Connect SHOPRO, and connects nothing by itself', async () => {
        window.history.replaceState({}, '', '/account?connectShopro=1');
        Element.prototype.scrollIntoView = vi.fn();
        ui();
        expect(await screen.findByText('Last step: connect SHOPRO to this account')).toBeTruthy();
        const link = screen.getByRole('link', { name: 'Connect SHOPRO' });
        expect(link.getAttribute('href')).toBe(`${env.NEXT_PUBLIC_API_URL}/auth/shopro/start?connect=1&returnTo=%2Faccount`);
        await waitFor(() => expect(Element.prototype.scrollIntoView).toHaveBeenCalled());
    });

    it('is never shown on CheapestGo', async () => {
        ui('CheapestGo');
        await new Promise(r => setTimeout(r, 0));
        expect(screen.queryByTestId('shopro-connect')).toBeNull();
        expect(screen.queryByTestId('shopro-merge')).toBeNull();
    });
});
