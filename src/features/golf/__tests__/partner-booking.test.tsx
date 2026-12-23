import React from 'react';
import { fireEvent, screen } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderWithIntl } from '@/shared/testing/renderWithIntl';
import type { PartnerOfferDetails } from '@/features/golf/types';

vi.mock('@/i18n/navigation', () => ({
    getPathname: ({ href, locale }: { href: string; locale: string }) => (locale === 'en' ? href : `/${locale}${href}`),
}));

import { BookOnPartner, PartnerOfferSummary } from '@/features/golf/components/partner-booking';

/** "Book on Deemples ↗", and what a partner's price is made of. */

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

describe('PartnerOfferSummary', () => {
    const details = (over: Partial<PartnerOfferDetails> = {}): PartnerOfferDetails => ({
        minPlayers: 1, holes: 18, partyTotal: 8200, local: { currency: 'THB', partyTotal: 8200 },
        priceGroups: [], payAtCourse: [], note: null, ...over,
    });

    it('lists the price groups, what is paid at the course, and the note', () => {
        renderWithIntl(<PartnerOfferSummary currency="THB" details={details({
            priceGroups: [{ label: 'Resident', perPlayer: 3700 }, { label: 'Visitor', perPlayer: 4100 }],
            payAtCourse: [
                { label: 'Caddy', amount: 400, currency: 'THB', sharedBy: null },
                { label: 'Buggy', amount: 700, currency: 'THB', sharedBy: 2 },
            ],
            note: 'Collared shirts only.',
        })} />);
        expect(screen.getByText('Per player: Resident THB 3,700.00 · Visitor THB 4,100.00')).toBeInTheDocument();
        expect(screen.getByText('Paid at the course: Caddy THB 400.00, Buggy THB 700.00 (shared by 2)')).toBeInTheDocument();
        expect(screen.getByText('Collared shirts only.')).toBeInTheDocument();
    });

    it('says nothing when there is nothing to add', () => {
        const { container } = renderWithIntl(<PartnerOfferSummary currency="THB" details={details()} />);
        expect(container).toBeEmptyDOMElement();
    });
});
