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

vi.mock('@/features/auth/hooks/use-auth',() => ({ useRegister: () => ({ mutate, isPending: false }) }));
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

beforeEach(() => mutate.mockClear());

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
        });
    });

    it('leaves out a last name that was not given, which the API would refuse as blank', () => {
        submit({ first: ' José ', last: '  ' });
        expect(mutate).toHaveBeenCalledWith({
            email: 'jose@example.com',
            password: 'Passw0rdX',
            first_name: 'José',
            last_name: undefined,
        });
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
});
