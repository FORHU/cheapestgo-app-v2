import React from 'react';
import { fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithIntl } from '@/shared/testing/renderWithIntl';
import en from '@/locales/en.json';
import ko from '@/locales/ko.json';
import ja from '@/locales/ja.json';
import { useSearchStore } from '@/shared/stores/search.store';

/**
 * The Lounges tab's search, a sentence like Golf's: "Lounges [before flying out of] [Manila (MNL)]
 * for [1 person]." GO opens the lounges page for that airport, way and number of people.
 */

const push = vi.hoisted(() => vi.fn());
vi.mock('@/i18n/navigation', () => ({
    Link: ({ children, href, ...rest }: { children: React.ReactNode; href: string }) => <a href={href} {...rest}>{children}</a>,
    useRouter: () => ({ push }),
}));
const autocompleteDestinations = vi.hoisted(() => vi.fn());
vi.mock('@/features/search/api/destinations.api', () => ({ autocompleteDestinations }));

import { LoungeSentence } from '../components/lounge-sentence';

const L = en.search.lounges;
const go = () => screen.getByRole('button', { name: en.landing.search.go });

/** The flight search the visitor ran last, as the search store keeps it. */
function lastFlightFrom(title: string | null) {
    useSearchStore.setState(s => ({
        flightState: {
            ...s.flightState,
            flights: s.flightState.flights.map((f, i) => (i === 0
                ? { ...f, origin: title ? { title, subtitle: '', type: 'city' as const, countryCode: '' } : null }
                : f)),
        },
    }));
}

beforeEach(() => {
    push.mockReset();
    autocompleteDestinations.mockReset();
    autocompleteDestinations.mockResolvedValue([]);
    lastFlightFrom(null);
});
afterEach(() => lastFlightFrom(null));

describe('LoungeSentence', () => {
    it('reads as a sentence, with an airport already in it', () => {
        renderWithIntl(<LoungeSentence />);
        expect(screen.getByText(L.wayOut)).toBeInTheDocument();
        expect(screen.getByText('Manila (MNL)')).toBeInTheDocument();
        expect(screen.getByText('1 person')).toBeInTheDocument();
    });

    it('opens the lounges page for that airport, on the way out, for one', () => {
        renderWithIntl(<LoungeSentence />);
        fireEvent.click(go());
        expect(push).toHaveBeenCalledWith('/lounges?airport=MNL&way=out&people=1');
    });

    it('asks after landing instead, once that is picked', () => {
        renderWithIntl(<LoungeSentence />);
        fireEvent.click(screen.getByText(L.wayOut));
        fireEvent.click(screen.getByRole('radio', { name: /Just landed/ }));
        expect(screen.getByText(L.wayIn)).toBeInTheDocument();
        expect(screen.queryByRole('radio')).toBeNull();
        fireEvent.click(go());
        expect(push).toHaveBeenCalledWith('/lounges?airport=MNL&way=in&people=1');
    });

    it('takes another airport from the popular ones', () => {
        renderWithIntl(<LoungeSentence />);
        fireEvent.click(screen.getByText('Manila (MNL)'));
        expect(screen.getByText(en.search.popularAirports)).toBeInTheDocument();
        fireEvent.click(screen.getByRole('option', { name: /Singapore \(SIN\)/ }));
        expect(screen.getByText('Singapore (SIN)')).toBeInTheDocument();
        fireEvent.click(go());
        expect(push).toHaveBeenCalledWith('/lounges?airport=SIN&way=out&people=1');
    });

    it('finds an airport typed in, in the airport index', async () => {
        autocompleteDestinations.mockResolvedValue([
            { type: 'airport', title: 'Cebu (CEB)', subtitle: 'Mactan-Cebu International Airport · Philippines', code: 'CEB', countryCode: '' },
        ]);
        renderWithIntl(<LoungeSentence />);
        fireEvent.click(screen.getByText('Manila (MNL)'));
        fireEvent.change(screen.getByRole('combobox', { name: L.airport }), { target: { value: 'cebu' } });
        fireEvent.click(await screen.findByRole('option', { name: /Cebu \(CEB\)/ }));
        expect(autocompleteDestinations).toHaveBeenCalledWith('cebu', 'flights', undefined, expect.any(AbortSignal));
        fireEvent.click(go());
        expect(push).toHaveBeenCalledWith('/lounges?airport=CEB&way=out&people=1');
    });

    it('counts people from one to nine', () => {
        renderWithIntl(<LoungeSentence />);
        fireEvent.click(screen.getByText('1 person'));
        expect(screen.getByRole('button', { name: L.fewer })).toBeDisabled();
        for (let i = 0; i < 10; i++) fireEvent.click(screen.getByRole('button', { name: L.more }));
        expect(screen.getByRole('button', { name: L.more })).toBeDisabled();
        expect(screen.getByText('9 people')).toBeInTheDocument();
        fireEvent.click(go());
        expect(push).toHaveBeenCalledWith('/lounges?airport=MNL&way=out&people=9');
    });

    it('starts from the airport the last flight search left from', () => {
        lastFlightFrom('Cebu (CEB)');
        renderWithIntl(<LoungeSentence />);
        expect(screen.getByText('Cebu (CEB)')).toBeInTheDocument();
        fireEvent.click(go());
        expect(push).toHaveBeenCalledWith('/lounges?airport=CEB&way=out&people=1');
    });

    it('keeps its own airport when that search had none it can read', () => {
        lastFlightFrom('Somewhere');
        renderWithIntl(<LoungeSentence />);
        expect(screen.getByText('Manila (MNL)')).toBeInTheDocument();
    });

    it.each([
        ['Korean', { locale: 'ko', messages: ko }, 'Seoul (ICN)', ko.search.lounges.wayOut],
        ['Japanese', { locale: 'ja', messages: ja }, 'Tokyo (NRT)', ja.search.lounges.wayOut],
    ])('starts from the airport for a page in %s, and speaks it', (_lang, intl, airport, way) => {
        renderWithIntl(<LoungeSentence />, intl);
        expect(screen.getByText(airport)).toBeInTheDocument();
        expect(screen.getByText(way)).toBeInTheDocument();
    });
});
