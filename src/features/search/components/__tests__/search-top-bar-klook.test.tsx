import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { screen } from '@testing-library/react';
import { renderWithIntl } from '@/shared/testing/renderWithIntl';

/** The Klook menu is the map view's: the bar draws it only when the page hands it a search. */

vi.mock('next/navigation', async (importOriginal) => ({
    ...(await importOriginal<typeof import('next/navigation')>()),
    useSearchParams: () => new URLSearchParams(),
}));
vi.mock('@/i18n/navigation', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/i18n/navigation')>()),
    usePathname: () => '/search',
}));
// The field has its own tests and its own data; the bar's cluster is what is under test here.
vi.mock('../search-bar', () => ({ SearchBar: () => null }));

import { SearchTopBar } from '../search-top-bar';

const BAR = {
    tone: 'dark', onBack: vi.fn(), summary: 'Seoul', searching: false, onSearchSubmit: vi.fn(),
    theme: 'light', onToggleTheme: vi.fn(), view: 'map', onViewChange: vi.fn(),
} as const;
const SEOUL = { city: 'Seoul', countryCode: 'KR', checkIn: '2027-01-12', checkOut: '2027-01-15', adults: 2, rooms: 1 };

describe('SearchTopBar and the Klook menu', () => {
    it('draws the menu when given a search', () => {
        renderWithIntl(<SearchTopBar {...BAR} klook={SEOUL} />);
        expect(screen.getByRole('button', { name: 'Offers on Klook' })).toBeInTheDocument();
    });

    it('draws none without one', () => {
        renderWithIntl(<SearchTopBar {...BAR} />);
        expect(screen.queryByRole('button', { name: 'Offers on Klook' })).not.toBeInTheDocument();
    });
});
