/**
 * `/lounges`, the lounges page's address since lounges became a service of their own, and
 * `/flights/lounges`, where it was before, which now forwards there for good.
 *
 * Shut where lounges are not shown, as golf is: the tab and the home page's face only stop people
 * finding it, the layout is what stops them reaching it by its address.
 */

import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

const visible = vi.hoisted(() => ({ value: true }));
vi.mock('@/shared/lib/features', () => ({ loungesVisible: () => visible.value }));
const notFound = vi.hoisted(() => vi.fn(() => { throw new Error('NEXT_NOT_FOUND'); }));
vi.mock('next/navigation', () => ({ notFound }));
const permanentRedirect = vi.hoisted(() => vi.fn());
vi.mock('@/i18n/navigation', () => ({ permanentRedirect }));
vi.mock('next-intl/server', () => ({ getTranslations: async () => (key: string) => `t:${key}` }));
vi.mock('@/features/referrals/components/lounges-view', () => ({ LoungesView: () => null }));

import LoungesLayout from './layout';
import LoungesPage, { generateMetadata } from './page';
import OldLoungesPage from '../flights/lounges/page';

beforeEach(() => {
    visible.value = true;
    notFound.mockClear();
    permanentRedirect.mockClear();
});

const searching = (query: Record<string, string | string[]>) => Promise.resolve(query);

describe('the /lounges layout', () => {
    it('lets the page through where lounges are shown', () => {
        const page = <p>lounges</p>;
        expect(LoungesLayout({ children: page })).toEqual(<>{page}</>);
        expect(notFound).not.toHaveBeenCalled();
    });

    it('is no page where lounges are not shown', () => {
        visible.value = false;
        expect(() => LoungesLayout({ children: <p>lounges</p> })).toThrow('NEXT_NOT_FOUND');
    });
});

describe('the /lounges page', () => {
    it('reads a lounge search from its address', async () => {
        const page = await LoungesPage({ searchParams: searching({ airport: 'icn', way: 'in', people: '2' }) });
        expect(page.props.page).toEqual({ door: 'search', airport: 'ICN', way: 'in', people: 2 });
    });

    it("reads a flight's from its address", async () => {
        const depart = new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10);
        const page = await LoungesPage({ searchParams: searching({ origin: 'MNL', destination: 'ICN', depart, airport: 'MNL' }) });
        expect(page.props.page).toMatchObject({ door: 'flight', trip: { airport: { code: 'MNL', leg: 'outbound' } } });
    });

    it('is a page with no airport yet when its address names none', async () => {
        const page = await LoungesPage({ searchParams: searching({}) });
        expect(page.props.page).toEqual({ door: 'search', airport: null, way: 'out', people: 1 });
    });

    it('is one traveller\'s search, which search engines are asked to leave out', async () => {
        expect(await generateMetadata()).toEqual({
            title: 't:title',
            robots: { index: false, follow: false },
            alternates: { canonical: '/lounges' },
        });
    });
});

describe('the old /flights/lounges address', () => {
    it('forwards for good to /lounges, the query and the language kept', async () => {
        await OldLoungesPage({
            params: Promise.resolve({ locale: 'ko' }),
            searchParams: searching({ origin: 'Manila (MNL)', destination: 'ICN', airport: 'MNL', cabin: ['economy', 'business'] }),
        });
        expect(permanentRedirect).toHaveBeenCalledWith({
            href: { pathname: '/lounges', query: { origin: 'Manila (MNL)', destination: 'ICN', airport: 'MNL', cabin: ['economy', 'business'] } },
            locale: 'ko',
        });
    });

    it('forwards an address with no query to /lounges itself', async () => {
        await OldLoungesPage({ params: Promise.resolve({ locale: 'en' }), searchParams: searching({}) });
        expect(permanentRedirect).toHaveBeenCalledWith({ href: { pathname: '/lounges', query: {} }, locale: 'en' });
    });
});
