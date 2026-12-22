import React from 'react';
import { describe, it, expect, beforeEach } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import { renderWithIntl } from '@/shared/testing/renderWithIntl';
import { HotelReferrals } from '../components/hotel-referrals';
import type { KlookSearch } from '../lib/klook';

/** "Recommended Referrals" under the hotel list: the same three Klook offers as the map's menu. */

const SEOUL: KlookSearch = { city: 'Seoul', countryCode: 'KR', checkIn: '2027-01-12', checkOut: '2027-01-15', adults: 2, rooms: 1 };

beforeEach(() => { window.dataLayer = []; });

describe('the hotel Recommended Referrals section', () => {
    it("is headed, says where the booking happens, and lists Klook's three offers", () => {
        renderWithIntl(<HotelReferrals search={SEOUL} />);
        expect(screen.getByRole('region', { name: 'Recommended Referrals' })).toBeInTheDocument();
        expect(screen.getByText('Booked and paid on Klook. Prices are confirmed there.')).toBeInTheDocument();
        expect(screen.getAllByRole('link').map(l => l.textContent)).toEqual([
            expect.stringContaining('Hotels'),
            expect.stringContaining('Tours & things to do'),
            expect.stringContaining('Transport & airport transfers'),
        ]);
        expect(screen.getByText(/2 guests/)).toBeInTheDocument();
    });

    it('sends each offer through our redirect page, from the list section, in a new tab', () => {
        renderWithIntl(<HotelReferrals search={SEOUL} />);
        for (const link of screen.getAllByRole('link')) {
            const url = new URL(link.getAttribute('href')!, 'https://cheapestgo.com');
            expect(url.pathname).toBe('/go/klook');
            expect(url.searchParams.get('from')).toBe('list_section');
            expect(link).toHaveAttribute('target', '_blank');
            expect(link).toHaveAttribute('rel', 'sponsored noopener');
        }
    });

    it('reports a click', () => {
        renderWithIntl(<HotelReferrals search={SEOUL} />);
        fireEvent.click(screen.getByRole('link', { name: /Hotels/ }));
        expect(window.dataLayer).toContainEqual(expect.objectContaining({
            event: 'referral_link_clicked', category: 'hotels', placement: 'list_section',
        }));
    });
});
