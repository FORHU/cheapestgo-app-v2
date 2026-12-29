/**
 * "Continue with SHOPRO": shown for AirangGo, never for CheapestGo, and pointing at api-v2's
 * start route with the destination carried along.
 */

import { render, screen, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { BrandProvider } from '@/shared/components/BrandProvider';
import { SocialLoginButtons } from '@/features/auth/components/social-login-buttons';
import { env } from '@/shared/lib/env';
import en from '@/locales/en.json';

const API = env.NEXT_PUBLIC_API_URL;

function renderFor(brand: string) {
    return render(
        <NextIntlClientProvider locale="en" messages={en}>
            <BrandProvider name={brand}>
                <SocialLoginButtons label="Sign in with Google" />
            </BrandProvider>
        </NextIntlClientProvider>,
    );
}

beforeEach(() => window.history.replaceState({}, '', '/login'));

describe('ShoproSignInButton', () => {
    it('is offered on AirangGo, beside Google', async () => {
        renderFor('AirangGo');
        const link = await screen.findByTestId('shopro-sign-in');
        expect(link).toHaveTextContent('Continue with SHOPRO');
        await waitFor(() => expect(link.getAttribute('href')).toBe(`${API}/auth/shopro/start`));
    });

    it('is offered on AirangGo when the build still carries the old name', () => {
        renderFor('GeomeeGo');
        expect(screen.getByTestId('shopro-sign-in')).toBeInTheDocument();
    });

    it('is never offered on CheapestGo', () => {
        renderFor('CheapestGo');
        expect(screen.queryByTestId('shopro-sign-in')).toBeNull();
        expect(screen.getAllByRole('link')).toHaveLength(1);
    });

    it('carries the destination, and refuses an off-site one', async () => {
        window.history.replaceState({}, '', '/login?redirect=%2Fcheckout');
        const { unmount } = renderFor('AirangGo');
        await waitFor(() => expect(screen.getByTestId('shopro-sign-in').getAttribute('href'))
            .toBe(`${API}/auth/shopro/start?returnTo=%2Fcheckout`));
        unmount();

        window.history.replaceState({}, '', '/login?returnTo=https%3A%2F%2Fevil.example');
        renderFor('AirangGo');
        await waitFor(() => expect(screen.getByTestId('shopro-sign-in').getAttribute('href'))
            .toBe(`${API}/auth/shopro/start`));
    });

    it('is hidden where the deployment has not switched SHOPRO sign-in on', () => {
        vi.stubEnv('NEXT_PUBLIC_SHOPRO_SIGN_IN', 'false');
        try {
            renderFor('AirangGo');
            expect(screen.queryByTestId('shopro-sign-in')).toBeNull();
        } finally {
            vi.unstubAllEnvs();
        }
    });

    it('is shown where the deployment has switched it on, even in a production build', () => {
        vi.stubEnv('NEXT_PUBLIC_SHOPRO_SIGN_IN', 'true');
        vi.stubEnv('NODE_ENV', 'production');
        try {
            renderFor('AirangGo');
            expect(screen.getByTestId('shopro-sign-in')).toBeInTheDocument();
        } finally {
            vi.unstubAllEnvs();
        }
    });

    it('is hidden in a production build that says nothing', () => {
        vi.stubEnv('NODE_ENV', 'production');
        try {
            renderFor('AirangGo');
            expect(screen.queryByTestId('shopro-sign-in')).toBeNull();
        } finally {
            vi.unstubAllEnvs();
        }
    });

    it('does not send someone linking an account back into another SHOPRO sign-in', async () => {
        window.history.replaceState({}, '', '/login?returnTo=%2Fauth%2Fshopro');
        renderFor('AirangGo');
        await waitFor(() => expect(screen.getByTestId('shopro-sign-in').getAttribute('href'))
            .toBe(`${API}/auth/shopro/start`));
    });

    it('is replaced by a note when the person came to sign in to the account they are linking SHOPRO to', async () => {
        window.history.replaceState({}, '', '/login?returnTo=%2Faccount%3FconnectShopro%3D1');
        renderFor('AirangGo');
        expect(await screen.findByTestId('shopro-linking-note')).toHaveTextContent('sign in to your existing AirangGo account');
        expect(screen.queryByTestId('shopro-sign-in')).toBeNull();
        // Google still carries the way back to the linking step.
        await waitFor(() => expect(new URL(screen.getByRole('link').getAttribute('href')!).searchParams.get('returnTo'))
            .toBe('/account?connectShopro=1'));
    });
});
