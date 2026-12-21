/**
 * The first-visit page: a new SHOPRO member proves an email and goes on; an existing customer
 * is sent to sign in and comes back to link; an expired sign-in says so.
 */

import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import en from '@/locales/en.json';

const api = vi.hoisted(() => ({
    pending: vi.fn(), sendCode: vi.fn(), verify: vi.fn(), link: vi.fn(),
}));
vi.mock('../api/shopro.api', () => ({ shoproApi: api }));

const session = vi.hoisted(() => ({ user: null as null | { email: string } }));
vi.mock('@/shared/stores/auth.store', () => ({
    useAuthStore: (pick: (s: typeof session) => unknown) => pick(session),
}));

import { ShoproFirstVisit } from './shopro-first-visit';

const assign = vi.fn();
beforeEach(() => {
    vi.clearAllMocks();
    session.user = null;
    Object.defineProperty(window, 'location', { configurable: true, value: { ...window.location, assign, origin: 'http://localhost:3000' } });
});

const show = () => render(
    <NextIntlClientProvider locale="en" messages={en}><ShoproFirstVisit /></NextIntlClientProvider>,
);

describe('ShoproFirstVisit', () => {
    it('a new member gives an email, types the code and goes where they were heading', async () => {
        api.pending.mockResolvedValue({ pending: true, codeSentTo: null });
        api.sendCode.mockResolvedValue({ success: true, codeSentTo: 'new@example.com' });
        api.verify.mockResolvedValue({ success: true, returnTo: '/hotels', linkedExisting: false });
        show();

        fireEvent.change(await screen.findByLabelText('Email'), { target: { value: 'new@example.com' } });
        fireEvent.click(screen.getByRole('button', { name: 'Send code' }));
        expect(await screen.findByText('We sent a 6-digit code to new@example.com.')).toBeInTheDocument();

        fireEvent.change(screen.getByLabelText('Verification code'), { target: { value: '12-34 56' } });
        fireEvent.click(screen.getByRole('button', { name: 'Verify and continue' }));
        await waitFor(() => expect(api.verify).toHaveBeenCalledWith('123456'));
        await waitFor(() => expect(assign).toHaveBeenCalledWith('/hotels'));
    });

    it('shows a wrong code as wrong, and stays', async () => {
        api.pending.mockResolvedValue({ pending: true, codeSentTo: 'x@example.com' });
        api.verify.mockRejectedValue(Object.assign(new Error('no'), { code: 'CODE_INVALID' }));
        show();
        fireEvent.change(await screen.findByLabelText('Verification code'), { target: { value: '000000' } });
        fireEvent.click(screen.getByRole('button', { name: 'Verify and continue' }));
        expect(await screen.findByRole('alert')).toHaveTextContent("That code isn't right.");
        expect(assign).not.toHaveBeenCalled();
    });

    it('sends an existing customer to sign in, and links once they are back signed in', async () => {
        api.pending.mockResolvedValue({ pending: true, codeSentTo: null });
        const { unmount } = show();
        fireEvent.click(await screen.findByTestId('shopro-sign-in-existing'));
        expect(assign).toHaveBeenCalledWith('/login?returnTo=%2Fauth%2Fshopro');
        unmount();

        session.user = { email: 'me@example.com' };
        api.link.mockResolvedValue({ success: true, returnTo: '/', linkedExisting: true });
        show();
        expect(await screen.findByText("You're signed in as me@example.com. Connect this account to SHOPRO?")).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Connect to SHOPRO' }));
        await waitFor(() => expect(assign).toHaveBeenCalledWith('/'));
    });

    it('says when nothing is waiting', async () => {
        api.pending.mockResolvedValue({ pending: false });
        show();
        expect(await screen.findByText('Nothing is waiting')).toBeInTheDocument();
    });
});
