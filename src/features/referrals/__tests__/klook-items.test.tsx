import React from 'react';
import { describe, it, expect, beforeEach } from 'vitest';
import { renderWithIntl } from '@/shared/testing/renderWithIntl';
import { stayDates, useKlookItems, type KlookItem } from '../components/klook-items';
import type { KlookSearch } from '../lib/klook';

const SEOUL: KlookSearch = { city: 'Seoul', countryCode: 'KR', checkIn: '2027-01-12', checkOut: '2027-01-15', adults: 2, rooms: 1 };

/** Renders the hook and hands back what it returned. */
function itemsFor(search: KlookSearch, placement: 'map_menu' | 'list_section'): KlookItem[] {
    let items: KlookItem[] = [];
    function Probe() {
        items = useKlookItems(search, placement);
        return null;
    }
    renderWithIntl(<Probe />);
    return items;
}

beforeEach(() => { window.dataLayer = []; });

describe('stayDates', () => {
    it('says the stay in the page language', () => {
        const said = stayDates('2027-01-12', '2027-01-15', 'en');
        expect(said).toMatch(/Jan/);
        expect(said).toMatch(/12/);
        expect(said).toMatch(/15/);
    });

    it('says nothing without both dates, or with one that is not a date', () => {
        expect(stayDates(null, '2027-01-15', 'en')).toBeNull();
        expect(stayDates('2027-01-12', null, 'en')).toBeNull();
        expect(stayDates('soon', '2027-01-15', 'en')).toBeNull();
    });
});

describe('useKlookItems', () => {
    it('labels the three offers, with the stay under Hotels only', () => {
        const items = itemsFor(SEOUL, 'map_menu');
        expect(items.map(i => i.label)).toEqual(['Hotels', 'Tours & things to do', 'Transport & airport transfers']);
        expect(items[0].detail).toMatch(/2 guests$/);
        expect(items[1].detail).toBeNull();
        expect(items[2].detail).toBeNull();
    });

    it('sends each through our redirect page, saying where it was clicked', () => {
        for (const item of itemsFor(SEOUL, 'list_section')) {
            const url = new URL(item.href, 'https://cheapestgo.com');
            expect(url.pathname).toBe('/go/klook');
            expect(url.searchParams.get('from')).toBe('list_section');
            expect(url.searchParams.get('to')).toMatch(/^https:\/\/www\.klook\.com\//);
        }
    });

    it('reports a click with its category and placement', () => {
        itemsFor(SEOUL, 'map_menu')[2].onClick();
        expect(window.dataLayer).toEqual([{
            event: 'referral_link_clicked', referral_partner: 'klook', category: 'transport', placement: 'map_menu',
            city: 'Seoul', check_in: '2027-01-12', check_out: '2027-01-15',
        }]);
    });
});
