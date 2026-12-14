/**
 * The footer's links. "Manage booking": a visitor known to be signed out goes to sign in first
 * and on to their bookings after, rather than to a bookings page with nothing it can show them.
 * The labels: each says what the page it opens is.
 */

import React from 'react';
import { screen } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderWithIntl } from '@/shared/testing/renderWithIntl';
import { useAuthStore } from '@/shared/stores/auth.store';
import ko from '@/locales/ko.json';

vi.mock('@/shared/components/BrandProvider', async () => {
    const { brandWordmark, brandProfile } = await import('@/shared/lib/brand');
    return {
        useBrandName:     () => 'CheapestGo',
        useBrandWordmark: () => brandWordmark('CheapestGo'),
        useBrandProfile:  () => brandProfile('CheapestGo'),
    };
});
vi.mock('@/i18n/navigation', () => ({
    Link: ({ children, href, ...rest }: { children: React.ReactNode; href: string }) => <a href={href} {...rest}>{children}</a>,
}));

import { LandingFooter } from './landing-footer';

const manageBooking = () => screen.getByRole('link', { name: 'Manage booking' });

describe('LandingFooter, Manage booking', () => {
    // As a page load starts: the session check not back yet.
    beforeEach(() => useAuthStore.setState({ user: null, isLoading: true }));

    it('goes to the bookings while the session is being checked', () => {
        renderWithIntl(<LandingFooter />);
        expect(manageBooking()).toHaveAttribute('href', '/trips');
    });

    it('goes to the bookings for someone signed in', () => {
        useAuthStore.setState({
            user: { id: 'u1', email: 'billy@example.com', firstName: 'Billy', lastName: 'Busilan', role: 'user' },
            isLoading: false,
        });
        renderWithIntl(<LandingFooter />);
        expect(manageBooking()).toHaveAttribute('href', '/trips');
    });

    it('goes to sign in first for a visitor known to be signed out', () => {
        useAuthStore.setState({ user: null, isLoading: false });
        renderWithIntl(<LandingFooter />);
        expect(manageBooking()).toHaveAttribute('href', '/login?redirect=%2Ftrips');
    });

    it('leaves the other links alone', () => {
        useAuthStore.setState({ user: null, isLoading: false });
        renderWithIntl(<LandingFooter />);
        expect(screen.getByRole('link', { name: 'Terms' })).toHaveAttribute('href', '/terms');
    });
});

describe('LandingFooter, labels', () => {
    it('names the Help Centre for what it is: the questions people ask most', () => {
        renderWithIntl(<LandingFooter />);
        expect(screen.getByRole('link', { name: 'FAQ' })).toHaveAttribute('href', '/help');
    });

    // "개인정보" alone is "personal information", not the policy the link opens.
    it('gives the privacy policy its full name in Korean, as the page itself does', () => {
        renderWithIntl(<LandingFooter />, { locale: 'ko', messages: ko as never });
        expect(screen.getByRole('link', { name: '자주 묻는 질문' })).toHaveAttribute('href', '/help');
        expect(screen.getByRole('link', { name: '개인정보처리방침' })).toHaveAttribute('href', '/privacy');
    });
});
