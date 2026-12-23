/**
 * Deleting the account from the account page: the confirmation, the password where the account
 * has one, and the API's refusals said in words.
 */
import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextIntlClientProvider } from 'next-intl';
import en from '@/locales/en.json';

const api = vi.hoisted(() => ({
    hasPassword: true as boolean,
    deleteError: null as null | { code: string },
    deleted: [] as unknown[],
}));

vi.mock('@/shared/lib/http', () => ({
    http: {
        get: vi.fn(async () => ({ details: { hasPassword: api.hasPassword } })),
        delete: vi.fn(async (_path: string, init: { body: unknown }) => {
            if (api.deleteError) throw Object.assign(new Error('refused'), api.deleteError);
            api.deleted.push(init.body);
            return { success: true, deleted: true };
        }),
    },
}));
vi.mock('@/shared/lib/bookingInProgress', () => ({ clearBookingInProgress: vi.fn() }));

import { DeleteAccountSection } from '../delete-account-section';

const ui = () => render(
    <NextIntlClientProvider locale="en" messages={en}>
        <DeleteAccountSection />
    </NextIntlClientProvider>,
);
const button = () => screen.getByRole('button', { name: 'Delete my account' });

beforeEach(() => {
    api.hasPassword = true;
    api.deleteError = null;
    api.deleted.length = 0;
});

describe('DeleteAccountSection', () => {
    it('says bookings are kept, and stays disabled until the box is ticked and the password entered', async () => {
        ui();
        expect(screen.getByText(/Booking and payment records are kept/)).toBeTruthy();
        await screen.findByLabelText('Password');
        expect((button() as HTMLButtonElement).disabled).toBe(true);

        fireEvent.click(screen.getByRole('checkbox'));
        expect((button() as HTMLButtonElement).disabled).toBe(true);

        fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'Password1' } });
        expect((button() as HTMLButtonElement).disabled).toBe(false);
    });

    it('sends the confirmation and password, then says the account is gone', async () => {
        ui();
        await screen.findByLabelText('Password');
        fireEvent.click(screen.getByRole('checkbox'));
        fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'Password1' } });
        fireEvent.click(button());

        expect(await screen.findByText('Your account has been deleted.')).toBeTruthy();
        expect(api.deleted).toEqual([{ confirm: true, password: 'Password1' }]);
    });

    it('asks only for the box on an account with no password', async () => {
        api.hasPassword = false;
        ui();
        await waitFor(() => fireEvent.click(screen.getByRole('checkbox')));
        expect(screen.queryByLabelText('Password')).toBeNull();
        await waitFor(() => expect((button() as HTMLButtonElement).disabled).toBe(false));
        fireEvent.click(button());

        expect(await screen.findByText('Your account has been deleted.')).toBeTruthy();
        expect(api.deleted).toEqual([{ confirm: true }]);
    });

    it('says a wrong password in words and deletes nothing', async () => {
        api.deleteError = { code: 'INVALID_CREDENTIALS' };
        ui();
        await screen.findByLabelText('Password');
        fireEvent.click(screen.getByRole('checkbox'));
        fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'nope' } });
        fireEvent.click(button());

        expect((await screen.findByRole('alert')).textContent).toBe('That password is incorrect.');
        expect(screen.queryByText('Your account has been deleted.')).toBeNull();
    });
});
