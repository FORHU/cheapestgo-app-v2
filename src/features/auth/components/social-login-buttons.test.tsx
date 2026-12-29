/**
 * The Google button.
 *
 * This guards something that went wrong rather than something that might: partner sign-in sent
 * people to /login with a `returnTo`, the password form honoured it, and this button did not —
 * so the same screen ended two different ways depending on which control was pressed, and
 * Google users were dropped on the home page with the partner still waiting.
 */

import { render, screen, waitFor } from '@testing-library/react';
import { describe, it, expect, beforeEach } from 'vitest';
import { NextIntlClientProvider } from 'next-intl';
import { SocialLoginButtons as Buttons } from './social-login-buttons';
import { env } from '@/shared/lib/env';
import en from '@/locales/en.json';

/** The divider's "or" is translated, so the buttons need the messages. */
const SocialLoginButtons = (props: { label: string }) => (
    <NextIntlClientProvider locale="en" messages={en}><Buttons {...props} /></NextIntlClientProvider>
);

/** The component reads the validated env module, not `process.env`, so this asserts the same. */
const API = env.NEXT_PUBLIC_API_URL;

/** jsdom will not let `window.location` be assigned, but the search string is writable. */
function atUrl(search: string) {
    window.history.replaceState({}, '', `/login${search}`);
}

beforeEach(() => {
    atUrl('');
});

describe('SocialLoginButtons', () => {
    it('carries returnTo through to api-v2', async () => {
        atUrl('?returnTo=%2Fapi%2Fv2%2Foauth%2Fauthorize%3Fclient_id%3Dshopro');
        render(<SocialLoginButtons label="Sign in with Google" />);

        await waitFor(() => {
            const href = screen.getByRole('link').getAttribute('href') ?? '';
            const sent = new URL(href).searchParams.get('returnTo');
            expect(sent).toBe('/api/v2/oauth/authorize?client_id=shopro');
        });
    });

    it('carries `redirect` too, which is the name checkout uses', async () => {
        atUrl('?redirect=%2Fcheckout');
        render(<SocialLoginButtons label="Sign in with Google" />);

        await waitFor(() => {
            const href = screen.getByRole('link').getAttribute('href') ?? '';
            expect(new URL(href).searchParams.get('returnTo')).toBe('/checkout');
        });
    });

    it('sends nothing when there is nowhere to go back to', async () => {
        render(<SocialLoginButtons label="Sign in with Google" />);

        await waitFor(() => {
            const href = screen.getByRole('link').getAttribute('href') ?? '';
            expect(href).toBe(`${API}/auth/google`);
        });
    });

    it('refuses an off-site destination rather than passing it along', async () => {
        atUrl('?returnTo=https%3A%2F%2Fevil.example%2Fsteal');
        render(<SocialLoginButtons label="Sign in with Google" />);

        await waitFor(() => {
            const href = screen.getByRole('link').getAttribute('href') ?? '';
            // Not merely stripped from the query — the whole link is the plain one.
            expect(href).toBe(`${API}/auth/google`);
            expect(href).not.toContain('evil.example');
        });
    });
});
