import React from 'react';
import { fireEvent, screen } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderWithIntl } from '@/shared/testing/renderWithIntl';

vi.mock('@/i18n/navigation', () => ({
    getPathname: ({ href, locale }: { href: string; locale: string }) => (locale === 'en' ? href : `/${locale}${href}`),
}));

import { BookOnPartner } from '@/features/golf/components/partner-booking';

/** "Book on Deemples ↗". */

const DEEMPLES = { id: 'deemples', name: 'Deemples', bookUrl: 'https://site.example/my/course/palm-ridge-golf-club' } as const;

beforeEach(() => {
    window.dataLayer = [];
});

describe('BookOnPartner', () => {
    it("opens our redirect page for the course's page on the partner's site, in a new tab", () => {
        renderWithIntl(<BookOnPartner partner={DEEMPLES} city="" />);
        const link = screen.getByRole('link', { name: /^Book on Deemples/ });
        expect(link).toHaveAttribute('href', `/go/deemples?to=${encodeURIComponent(DEEMPLES.bookUrl)}&from=course_page`);
        expect(link).toHaveAttribute('target', '_blank');
        expect(link).toHaveAttribute('rel', 'sponsored noopener');
        expect(link).toHaveTextContent('(opens in a new tab)');
    });

    it('counts the click as a referral link from the course page', () => {
        renderWithIntl(<BookOnPartner partner={DEEMPLES} city="Kuala Lumpur" date="2026-12-24" />);
        fireEvent.click(screen.getByRole('link'));
        expect(window.dataLayer).toEqual([{
            event: 'referral_link_clicked', referral_partner: 'deemples', category: 'golf_tee_time', placement: 'course_page',
            city: 'Kuala Lumpur', check_in: '2026-12-24',
        }]);
    });

    it('leaves out a city and a day it does not have', () => {
        renderWithIntl(<BookOnPartner partner={DEEMPLES} city="" />);
        fireEvent.click(screen.getByRole('link'));
        expect(window.dataLayer).toEqual([{
            event: 'referral_link_clicked', referral_partner: 'deemples', category: 'golf_tee_time', placement: 'course_page',
        }]);
    });
});
