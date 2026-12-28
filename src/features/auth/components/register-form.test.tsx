import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextIntlClientProvider } from 'next-intl';
import en from '@/locales/en.json';
import { RegisterForm } from './register-form';

/**
 * The sign-up form. What it sends has to be in api-v2's field names: the API strips keys it
 * does not know, so a name sent as `firstName` is dropped and the account is saved nameless,
 * with a 201 and no error to show for it.
 */

const mutate = vi.hoisted(() => vi.fn());
const finish = vi.hoisted(() => vi.fn());
const codes = vi.hoisted(() => ({ confirmSignup: vi.fn(), resendSignup: vi.fn() }));

vi.mock('@/features/auth/hooks/use-auth', () => ({
    useStartSignup: () => ({ mutate, isPending: false }),
    useFinishSignup: () => finish,
}));
vi.mock('../lib/email-code', async importOriginal => ({
    ...await importOriginal<typeof import('../lib/email-code')>(),
    emailCodeApi: codes,
}));
vi.mock('./social-login-buttons', () => ({ SocialLoginButtons: () => null }));
vi.mock('@/i18n/navigation', () => ({
    Link: ({ href, ...rest }: React.AnchorHTMLAttributes<HTMLAnchorElement>) => <a href={href} {...rest} />,
}));

const fill = (label: string, value: string) =>
    fireEvent.change(screen.getByLabelText(label), { target: { value } });

const renderForm = () =>
    render(
        <NextIntlClientProvider locale="en" messages={en as never}>
            <RegisterForm />
        </NextIntlClientProvider>,
    );

const submit = (fields: { first?: string; last?: string; confirm?: string }) => {
    renderForm();
    if (fields.first !== undefined) fill(en.auth.firstName, fields.first);
    if (fields.last !== undefined) fill(en.auth.lastName, fields.last);
    fill(en.auth.signIn.emailLabel, 'jose@example.com');
    fill(en.auth.password, 'Passw0rdX');
    fill(en.auth.confirmPassword, fields.confirm ?? 'Passw0rdX');
    fireEvent.click(screen.getByRole('button', { name: en.auth.createAccount }));
};

beforeEach(() => { vi.clearAllMocks(); window.sessionStorage.clear(); });

describe('the sign-up form', () => {
    it.each([
        ['', en.auth.confirmPasswordRequired],
        ['different', en.auth.passwordsDoNotMatch],
    ])('requires a matching confirmation before creating an account (%s)', (confirm, message) => {
        submit({ first: 'José', confirm });
        expect(screen.getByText(message)).toBeInTheDocument();
        expect(mutate).not.toHaveBeenCalled();

        fill(en.auth.confirmPassword, 'Passw0rdX');
        fireEvent.click(screen.getByRole('button', { name: en.auth.createAccount }));
        expect(mutate).toHaveBeenCalledTimes(1);
    });

    it('can reveal each entry while the other stays masked', () => {
        renderForm();
        const password = screen.getByLabelText(en.auth.password);
        const confirmation = screen.getByLabelText(en.auth.confirmPassword);
        expect(password).toHaveAttribute('autocomplete', 'new-password');
        expect(confirmation).toHaveAttribute('autocomplete', 'new-password');
        fill(en.auth.password, 'Passw0rdX');
        fill(en.auth.confirmPassword, 'Passw0rdX');
        expect(password).toHaveAttribute('type', 'password');
        expect(confirmation).toHaveAttribute('type', 'password');

        fireEvent.click(screen.getByRole('button', { name: en.auth.showConfirmation }));
        expect(confirmation).toHaveAttribute('type', 'text');
        expect(password).toHaveAttribute('type', 'password');
        fireEvent.click(screen.getByRole('button', { name: en.auth.hideConfirmation }));
        fireEvent.click(screen.getByRole('button', { name: en.auth.showPassword }));
        expect(password).toHaveAttribute('type', 'text');
        expect(confirmation).toHaveAttribute('type', 'password');
        fireEvent.click(screen.getByRole('button', { name: en.auth.hidePassword }));
        expect(password).toHaveAttribute('type', 'password');
        expect(password).toHaveValue('Passw0rdX');
        expect(confirmation).toHaveValue('Passw0rdX');
        expect(mutate).not.toHaveBeenCalled();
    });

    it('sends the names under the keys the API reads', () => {
        submit({ first: 'José', last: 'Nguyễn' });
        expect(mutate).toHaveBeenCalledWith({
            email: 'jose@example.com',
            password: 'Passw0rdX',
            first_name: 'José',
            last_name: 'Nguyễn',
            locale: 'en',
        }, expect.anything());
    });

    it('leaves out a last name that was not given, which the API would refuse as blank', () => {
        submit({ first: ' José ', last: '  ' });
        expect(mutate).toHaveBeenCalledWith({
            email: 'jose@example.com',
            password: 'Passw0rdX',
            first_name: 'José',
            last_name: undefined,
            locale: 'en',
        }, expect.anything());
    });

    it('refuses a first name that is only spaces', () => {
        submit({ first: '   ' });
        expect(mutate).not.toHaveBeenCalled();
        expect(screen.getByText(en.auth.firstNameRequired)).toBeInTheDocument();
    });

    it('stops both names at the 30 characters the API allows', async () => {
        const user = userEvent.setup();
        renderForm();

        const allowed = 'a'.repeat(30);
        for (const label of [en.auth.firstName, en.auth.lastName]) {
            const input = screen.getByLabelText(label);
            await user.type(input, allowed + 'x');
            expect(input).toHaveValue(allowed);
        }
    });

    it('asks for the emailed code before there is an account, and signs in once it is right', async () => {
        mutate.mockImplementation((_body, { onSuccess }) => onSuccess({ pendingToken: 'tok', email: 'jose@example.com', codeExpiresAt: '' }));
        submit({ first: 'José' });

        expect(await screen.findByTestId('signup-code')).toHaveTextContent('jose@example.com');
        expect(finish).not.toHaveBeenCalled();

        codes.confirmSignup.mockRejectedValueOnce(Object.assign(new Error('x'), { code: 'CODE_INVALID', body: { attemptsLeft: 4 } }));
        fill(en.auth.code.label, '123456');
        fireEvent.click(screen.getByRole('button', { name: en.auth.code.finishSignup }));
        expect(await screen.findByText('That code isn’t right. 4 tries left.')).toBeInTheDocument();

        const user = { id: 'u1', email: 'jose@example.com', role: 'user' };
        codes.confirmSignup.mockResolvedValueOnce({ user });
        fill(en.auth.code.label, '654321');
        fireEvent.click(screen.getByRole('button', { name: en.auth.code.finishSignup }));
        await vi.waitFor(() => expect(finish).toHaveBeenCalledWith(user));
        expect(codes.confirmSignup).toHaveBeenLastCalledWith('tok', '654321');
        expect(window.sessionStorage.getItem('signup:pending')).toBeNull();
    });

    it('keeps the code step through a reload, and lets the person start again with another email', async () => {
        window.sessionStorage.setItem('signup:pending', JSON.stringify({ pendingToken: 'tok', email: 'jose@example.com', sentAt: Date.now() }));
        renderForm();
        expect(await screen.findByTestId('signup-code')).toBeInTheDocument();
        // The minute the API asks for before another code.
        expect(screen.getByRole('button', { name: /Send a new code in/ })).toBeDisabled();

        fireEvent.click(screen.getByRole('button', { name: en.auth.code.changeEmail }));
        expect(screen.getByRole('button', { name: en.auth.createAccount })).toBeInTheDocument();
        expect(window.sessionStorage.getItem('signup:pending')).toBeNull();
    });
});
