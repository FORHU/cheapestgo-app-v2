/**
 * The account page's way to confirm an address that has never been proved: a code is emailed,
 * entered, and the rest of the page hears that the address is confirmed.
 */

import { render, screen, fireEvent } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import en from '@/locales/en.json';

const state = vi.hoisted(() => ({ verified: false }));
const codes = vi.hoisted(() => ({ startConfirmation: vi.fn(), confirmEmail: vi.fn() }));

vi.mock('@/shared/lib/http', () => ({ http: { get: vi.fn(async () => ({ details: { emailVerified: state.verified } })) } }));
vi.mock('@/features/auth/lib/email-code', async importOriginal => ({
    ...await importOriginal<typeof import('@/features/auth/lib/email-code')>(),
    emailCodeApi: codes,
}));

import { ConfirmEmailBox } from '../confirm-email-box';

const ui = () => render(
    <NextIntlClientProvider locale="en" messages={en}>
        <ConfirmEmailBox email="ji@example.com" />
    </NextIntlClientProvider>,
);

beforeEach(() => { vi.clearAllMocks(); state.verified = false; });

describe('ConfirmEmailBox', () => {
    it('shows nothing for an address already confirmed', async () => {
        state.verified = true;
        ui();
        await new Promise(r => setTimeout(r, 0));
        expect(screen.queryByTestId('confirm-email')).toBeNull();
    });

    it('sends a code, takes it, and tells the page the address is confirmed', async () => {
        const heard = vi.fn();
        window.addEventListener('account:email-confirmed', heard);
        codes.startConfirmation.mockResolvedValue({ email: 'ji@example.com', codeExpiresAt: '' });
        codes.confirmEmail.mockResolvedValue({ emailVerified: true });
        ui();

        fireEvent.click(await screen.findByRole('button', { name: en.auth.code.sendCode }));
        expect(codes.startConfirmation).toHaveBeenCalledWith('en');
        fireEvent.change(await screen.findByLabelText(en.auth.code.label), { target: { value: '123456' } });
        fireEvent.click(screen.getByRole('button', { name: en.auth.code.confirm }));

        expect(await screen.findByTestId('email-confirmed')).toHaveTextContent(en.auth.code.confirmed);
        expect(codes.confirmEmail).toHaveBeenCalledWith('123456');
        expect(heard).toHaveBeenCalled();
        window.removeEventListener('account:email-confirmed', heard);
    });
});
