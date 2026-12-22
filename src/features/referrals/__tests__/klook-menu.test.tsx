import React from 'react';
import { describe, it, expect, beforeEach } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { renderWithIntl } from '@/shared/testing/renderWithIntl';
import { KlookMenu } from '../components/klook-menu';
import type { KlookSearch } from '../lib/klook';

/**
 * The Klook menu on the hotel map's top bar: closed until pressed, then Klook's three offers for
 * the city, each through our "Taking you to Klook…" page in a new tab.
 */

const SEOUL: KlookSearch = { city: 'Seoul', countryCode: 'KR', checkIn: '2027-01-12', checkOut: '2027-01-15', adults: 2, rooms: 1 };

const open = () => {
    const button = screen.getByRole('button', { name: 'Offers on Klook' });
    fireEvent.click(button);
    return button;
};

beforeEach(() => { window.dataLayer = []; });

describe('the Klook menu', () => {
    it("is closed until pressed, then lists Klook's three offers for the city", () => {
        renderWithIntl(<KlookMenu search={SEOUL} tone="dark" />);
        const button = screen.getByRole('button', { name: 'Offers on Klook' });
        expect(button).toHaveAttribute('aria-expanded', 'false');
        expect(screen.queryByText('Seoul on Klook')).not.toBeInTheDocument();

        fireEvent.click(button);

        expect(button).toHaveAttribute('aria-expanded', 'true');
        expect(screen.getByText('Seoul on Klook')).toBeInTheDocument();
        expect(screen.getAllByRole('link').map(l => l.textContent)).toEqual([
            expect.stringContaining('Hotels'),
            expect.stringContaining('Tours & things to do'),
            expect.stringContaining('Transport & airport transfers'),
        ]);
        expect(screen.getByText(/2 guests/)).toBeInTheDocument();
        expect(screen.getByText('Booked and paid on Klook. Prices are confirmed there.')).toBeInTheDocument();
    });

    it('sends each offer through our redirect page, from the map menu, in a new tab', () => {
        renderWithIntl(<KlookMenu search={SEOUL} tone="dark" />);
        open();
        for (const link of screen.getAllByRole('link')) {
            const url = new URL(link.getAttribute('href')!, 'https://cheapestgo.com');
            expect(url.pathname).toBe('/go/klook');
            expect(url.searchParams.get('from')).toBe('map_menu');
            expect(url.searchParams.get('to')).toMatch(/^https:\/\/www\.klook\.com\//);
            expect(link).toHaveAttribute('target', '_blank');
            expect(link).toHaveAttribute('rel', 'sponsored noopener');
        }
    });

    it('reports its opening', () => {
        renderWithIntl(<KlookMenu search={SEOUL} tone="dark" />);
        open();
        expect(window.dataLayer).toEqual([{ event: 'referral_menu_opened', referral_partner: 'klook', city: 'Seoul' }]);
    });

    it('closes on Esc, handing focus back to its button', async () => {
        renderWithIntl(<KlookMenu search={SEOUL} tone="dark" />);
        const button = open();

        fireEvent.keyDown(document, { key: 'Escape' });

        expect(button).toHaveAttribute('aria-expanded', 'false');
        expect(button).toHaveFocus();
        await waitFor(() => expect(screen.queryByText('Seoul on Klook')).not.toBeInTheDocument());
    });

    it('closes on a press outside it', async () => {
        renderWithIntl(<KlookMenu search={SEOUL} tone="dark" />);
        const button = open();

        fireEvent.mouseDown(document.body);

        expect(button).toHaveAttribute('aria-expanded', 'false');
        await waitFor(() => expect(screen.queryByText('Seoul on Klook')).not.toBeInTheDocument());
    });

    it('closes when an offer is chosen, and reports which', () => {
        renderWithIntl(<KlookMenu search={SEOUL} tone="dark" />);
        const button = open();

        fireEvent.click(screen.getByRole('link', { name: /Tours & things to do/ }));

        expect(button).toHaveAttribute('aria-expanded', 'false');
        expect(window.dataLayer).toContainEqual({
            event: 'referral_link_clicked', referral_partner: 'klook', category: 'things_to_do', placement: 'map_menu',
            city: 'Seoul', check_in: '2027-01-12', check_out: '2027-01-15',
        });
    });

    it('names no city for a map area', () => {
        renderWithIntl(<KlookMenu search={{ ...SEOUL, city: null, countryCode: null }} tone="light" />);
        open();
        expect(screen.getByText('Explore on Klook')).toBeInTheDocument();
    });
});
