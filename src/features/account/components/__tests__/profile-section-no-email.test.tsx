/**
 * The profile of an account made by SHOPRO sign-in: no email shown (it has none), and no
 * password reset, which would go by email.
 */
import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextIntlClientProvider } from 'next-intl';
import en from '@/locales/en.json';
import { useAuthStore } from '@/shared/auth/store';

vi.mock('@/features/account/components/delete-account-section', () => ({ DeleteAccountSection: () => null }));
vi.mock('@/features/shopro/components/shopro-connect-section', () => ({ ShoproConnectSection: () => null }));

import { ProfileSection } from '../profile-section';

const ui = () => render(<NextIntlClientProvider locale="en" messages={en}><ProfileSection /></NextIntlClientProvider>);

describe('ProfileSection', () => {
    beforeEach(() => useAuthStore.setState({ isLoading: false }));

    it('shows an account with no email as a SHOPRO member, without a password reset', () => {
        useAuthStore.setState({ user: { id: 'u1', email: null, role: 'user' } });
        ui();
        expect(screen.getByText('SHOPRO member')).toBeTruthy();
        expect(screen.getByTestId('profile-no-email')).toHaveTextContent(en.account.profile.noEmail);
        expect(screen.queryByRole('button', { name: 'Change Password' })).toBeNull();
        // A person icon, not a letter taken from the label.
        expect(screen.getByTestId('profile-avatar-person')).toBeTruthy();
    });

    it('shows the email and the password reset for an account that has one', () => {
        useAuthStore.setState({ user: { id: 'u2', email: 'ji@example.com', role: 'user' } });
        ui();
        expect(screen.getAllByText('ji@example.com').length).toBeGreaterThan(0);
        expect(screen.getByRole('button', { name: 'Change Password' })).toBeTruthy();
    });
});
