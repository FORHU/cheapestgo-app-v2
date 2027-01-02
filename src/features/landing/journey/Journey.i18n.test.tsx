import React from 'react';
import { act, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, it, expect, vi, beforeEach } from 'vitest';
import { renderWithIntl, withIntl } from '@/shared/testing/renderWithIntl';
import { GOLF_FACE } from '@/features/golf/lib/last-search';
import { useSearchStore } from '@/shared/stores/search.store';
import en from '@/locales/en.json';
import ko from '@/locales/ko.json';
import ja from '@/locales/ja.json';

/**
 * The Journey speaks the visitor's language.
 *
 * Its hero, every stage's heading and caption, the stay strip and the altitude readout were
 * English literals, so the language selector translated the header and
 * footer around a page that stayed English. These render it against the real message files.
 */

const progress = vi.hoisted(() => ({ journey: 0, reduced: false }));

vi.mock('./useJourneyProgress', () => ({
    useJourneyProgress: () => ({ journey: progress.journey, trackPx: 4000, stills: progress.reduced }),
}));
const snap = vi.hoisted(() => ({ goToStop: vi.fn() }));
vi.mock('./useSectionSnap', () => ({ useSectionSnap: () => snap.goToStop }));
vi.mock('./StageShowcase', () => ({ StageShowcase: () => null }));
vi.mock('./HeroBackdrop', () => ({ HeroBackdrop: () => null }));
// The search bars are covered by their own tests; here they only need to exist, and to show
// what the page hands them.
// `byMode`: the stacked page draws more than one bar at a time, each opening on its own tab.
const bar = vi.hoisted(() => ({ props: {} as Record<string, unknown>, byMode: {} as Record<string, Record<string, unknown>> }));
vi.mock('@/features/search/components/immersive-search-bar', () => ({
    ImmersiveSearchBar: (props: Record<string, unknown>) => {
        bar.props = props;
        bar.byMode[props.defaultMode as string] = props;
        return null;
    },
}));
vi.mock('@/i18n/navigation', () => ({
    Link: ({ children, href, ...rest }: { children: React.ReactNode; href: string }) =>
        <a href={href} {...rest}>{children}</a>,
}));
// The Golf face asks for the catalogue when it is first shown.
const golfApi = vi.hoisted(() => ({ fetchGolfCatalogue: vi.fn() }));
vi.mock('@/features/golf/api/golf.api', () => golfApi);

import { Journey } from './Journey';
import { JOURNEY_STOPS, SHOWCASE_DESTINATIONS, STAGES, STAGE_DOCK } from './stages';

const KO = { locale: 'ko', messages: ko };
const J_EN = en.landing.journey;
const J_KO = ko.landing.journey;

/** The stage on its way in: everything is on screen, and its parts are still sliding together. */
const STAYS_DOCKED = 0.25;

beforeEach(() => {
    progress.journey = 0;
    progress.reduced = false;
    bar.byMode = {};
    snap.goToStop.mockReset();
    golfApi.fetchGolfCatalogue.mockReset();
    golfApi.fetchGolfCatalogue.mockResolvedValue({ courses: [], countries: [] });
});

describe('Journey hero', () => {
    it('is in Korean at /ko, with none of the English left', () => {
        renderWithIntl(<Journey />, KO);

        expect(screen.getByText(J_KO.hero.kicker)).toBeInTheDocument();
        expect(screen.getByText(J_KO.hero.titleLine1)).toBeInTheDocument();
        expect(screen.getByText(J_KO.hero.titleLine2)).toBeInTheDocument();
        expect(screen.getByText(J_KO.hero.subtitle)).toBeInTheDocument();
        expect(screen.getByText(J_KO.hero.scrollCue)).toBeInTheDocument();

        expect(screen.queryByText('One search.')).not.toBeInTheDocument();
        expect(screen.queryByText('Scroll down to explore')).not.toBeInTheDocument();
    });

    it('is unchanged in English', () => {
        renderWithIntl(<Journey />);

        expect(screen.getByText('Cheapest flights & hotels')).toBeInTheDocument();
        expect(screen.getByText('One search.')).toBeInTheDocument();
        expect(screen.getByText('Every way to go.')).toBeInTheDocument();
        expect(screen.getByText('Skip the surprise fees. Chase the sunsets.')).toBeInTheDocument();
        expect(screen.getByText('Scroll down to explore')).toBeInTheDocument();
    });
});

describe('Journey stages', () => {
    it('writes the hotels stage in Korean — heading and caption', () => {
        progress.journey = STAYS_DOCKED;
        renderWithIntl(<Journey />, KO);

        const s = J_KO.stages.stays;
        expect(screen.getByRole('heading', { level: 2 }).textContent).toBe(`${s.titleLead} ${s.titleRest}`);
        expect(screen.getByText(s.caption)).toBeInTheDocument();

        expect(screen.queryByText(J_EN.stages.stays.caption)).not.toBeInTheDocument();
    });

    it('keeps the English heading, with no numbered stage label above it', () => {
        progress.journey = STAYS_DOCKED;
        renderWithIntl(<Journey />);

        expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('Find your stay.');
        expect(screen.queryByText(/STAGE \d/)).not.toBeInTheDocument();
    });

    /** The picture tiles the stay search's first question offers, as the Journey hands them over. */
    const picks = () => bar.props.stayPicks as Array<{ city: string; countryCode: string; image: string; price?: string }>;

    it('offers the showcase cities to the stay search as picture tiles, with no price on them', () => {
        progress.journey = STAYS_DOCKED;
        renderWithIntl(<Journey />);

        expect(bar.props.defaultMode).toBe('stays');
        // The tiles quoted api-v2's `hotel_deals` prices, which nothing keeps current.
        expect(picks()).toEqual(SHOWCASE_DESTINATIONS.map((d) => ({ city: d.city, countryCode: d.countryCode, image: d.src })));
        expect(picks().every((p) => p.price === undefined)).toBe(true);
    });

    it('switches language when the locale does — the same page, rendered in Japanese', () => {
        progress.journey = STAYS_DOCKED;
        renderWithIntl(<Journey />, { locale: 'ja', messages: ja });

        const s = ja.landing.journey.stages.stays;
        expect(screen.getByRole('heading', { level: 2 }).textContent).toBe(`${s.titleLead} ${s.titleRest}`);
        expect(screen.getByText(s.caption)).toBeInTheDocument();
        expect(screen.queryByText(J_KO.stages.stays.caption)).not.toBeInTheDocument();
        expect(screen.queryByText(J_EN.stages.stays.caption)).not.toBeInTheDocument();
    });
});

/**
 * A browser's page translation replaces each text node with its own translation, so a heading it
 * should read as a sentence has to be one text node.
 */
describe('Journey stage heading, for a browser that translates the page', () => {
    const heading = () => screen.getByRole('heading', { level: 2 });
    const textNodes = (root: Node) => {
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        const found: Node[] = [];
        while (walker.nextNode()) found.push(walker.currentNode);
        return found;
    };
    const title = (s: { titleLead: string; titleRest: string }) => `${s.titleLead} ${s.titleRest}`;
    const docked = JOURNEY_STOPS[1];

    it('is one sentence where the search docks', () => {
        progress.journey = docked;
        renderWithIntl(<Journey />, KO);
        expect(textNodes(heading()).map((n) => n.textContent)).toEqual(['숙소를 찾아보세요.']);
        expect(heading().querySelector('[translate="no"]')).toBeNull();
    });

    it('is one sentence on the stacked page', () => {
        progress.reduced = true;
        renderWithIntl(<Journey />, KO);
        expect(textNodes(heading()).map((n) => n.textContent)).toEqual(['숙소를 찾아보세요.']);
    });

    it('keeps its letters out of the translation while it slides in', () => {
        progress.journey = STAYS_DOCKED;
        renderWithIntl(<Journey />, KO);
        const letters = textNodes(heading());
        expect(letters.length).toBeGreaterThan(2);
        for (const letter of letters) expect(letter.parentElement?.closest('[translate="no"]')).not.toBeNull();
    });

    it('follows the tab on a translated page', async () => {
        // What Google Translate does to a page: each text node becomes a <font> with the translation.
        const translate = () => {
            for (const node of textNodes(heading())) {
                const font = document.createElement('font');
                font.textContent = 'translated';
                (node as ChildNode).replaceWith(font);
            }
        };
        progress.journey = docked;
        renderWithIntl(<Journey />, KO);
        translate();
        expect(heading().textContent).toBe('translated');

        act(() => { (bar.props.onModeSelect as (m: string) => void)('flights'); });
        await screen.findByText(J_KO.stages.flights.caption);
        expect(heading().textContent).toBe(title(J_KO.stages.flights));
    });
});

describe('Journey without motion', () => {
    const headings = () => screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
    const title = (s: { titleLead: string; titleRest: string }) => `${s.titleLead} ${s.titleRest}`;

    it('states every stage in Korean, in order', () => {
        progress.reduced = true;
        renderWithIntl(<Journey />, KO);

        expect(headings()).toEqual([title(J_KO.stages.stays)]);
        expect(screen.queryByText('Find your stay.')).not.toBeInTheDocument();
    });

    // An ordinary page: the search under it keeps no empty row below its button (step-search.tsx).
    it('is marked as stacked for the search, and the docked stage is not', () => {
        progress.reduced = true;
        const { container, unmount } = renderWithIntl(<Journey />, KO);
        expect(container.querySelector('[data-stacked] #stage-stays')).not.toBeNull();
        unmount();

        progress.reduced = false;
        const docked = renderWithIntl(<Journey />, KO);
        expect(docked.container.querySelector('[data-stacked]')).toBeNull();
    });

    // The stay search's own tabs already offer Flights and Golf: a section of their own, its tabs
    // on Flights or Golf under them, read as the same switch drawn again.
    it.each(['flights', 'golf'] as const)('gives %s no section of its own', (face) => {
        progress.reduced = true;
        const { container } = renderWithIntl(<Journey />, KO);

        expect(headings()).not.toContain(title(J_KO.stages[face]));
        expect(container.querySelector(`#stage-${face}`)).toBeNull();
        expect(bar.byMode[face]).toBeUndefined();
    });

    it("turns the stay section's heading to Flights' when its Flights tab is picked, and back", () => {
        progress.reduced = true;
        renderWithIntl(<Journey />, KO);

        act(() => { (bar.byMode.stays.onModeSelect as (m: string) => void)('flights'); });
        expect(headings()[0]).toBe(title(J_KO.stages.flights));
        expect(screen.getByText(J_KO.stages.flights.caption)).toBeInTheDocument();
        expect(screen.queryByText(J_KO.stages.stays.caption)).not.toBeInTheDocument();
        expect(bar.byMode.flights.defaultMode).toBe('flights');

        act(() => { (bar.byMode.flights.onModeSelect as (m: string) => void)('stays'); });
        expect(headings()[0]).toBe(title(J_KO.stages.stays));
        expect(screen.getByText(J_KO.stages.stays.caption)).toBeInTheDocument();
    });

    // Folded in like Flights: the stay search's tabs offer it, so a section of its own would draw
    // the same switch twice.
    it('gives Lounges no section of its own', () => {
        progress.reduced = true;
        const { container } = renderWithIntl(<Journey />, KO);

        expect(headings()).not.toContain(title(J_KO.stages.lounges));
        expect(container.querySelector('#stage-lounges')).toBeNull();
        expect(bar.byMode.lounges).toBeUndefined();
    });

    it("turns the stay section's heading to Lounges' when its Lounges tab is picked", () => {
        progress.reduced = true;
        renderWithIntl(<Journey />, KO);

        act(() => { (bar.byMode.stays.onModeSelect as (m: string) => void)('lounges'); });
        expect(headings()[0]).toBe(title(J_KO.stages.lounges));
        expect(screen.getByText(J_KO.stages.lounges.caption)).toBeInTheDocument();
        expect(bar.byMode.lounges.defaultMode).toBe('lounges');
    });
});

describe('Journey lounges face', () => {
    it("slides in place to lounges, whose bar opens on lounges and hands the tabs back", async () => {
        progress.journey = STAYS_DOCKED;
        renderWithIntl(<Journey />);

        act(() => { (bar.props.onModeSelect as (m: string) => void)('lounges'); });
        // The old face fades out before the new one is put in its place.
        await screen.findByText(J_EN.stages.lounges.caption);

        const s = J_EN.stages.lounges;
        expect(screen.getByRole('heading', { level: 2 }).textContent).toBe(`${s.titleLead} ${s.titleRest}`);
        expect(bar.props.defaultMode).toBe('lounges');
        expect(bar.props.onModeSelect).toEqual(expect.any(Function));
    });

    it('is worded in Korean at /ko', async () => {
        progress.journey = STAYS_DOCKED;
        renderWithIntl(<Journey />, KO);

        act(() => { (bar.props.onModeSelect as (m: string) => void)('lounges'); });
        await screen.findByText(J_KO.stages.lounges.caption);

        expect(screen.getByRole('heading', { level: 2 }).textContent).toBe(`${J_KO.stages.lounges.titleLead} ${J_KO.stages.lounges.titleRest}`);
        expect(screen.queryByText(J_EN.stages.lounges.caption)).not.toBeInTheDocument();
    });
});

describe('Journey golf face', () => {
    const course = {
        id: 'c1', slug: 'wack-wack', name: 'Wack Wack', country: 'Philippines', city: 'Mandaluyong', address: null,
        description: '', holes: 36, par: 72, greenFeeFrom: 120000, currency: 'KRW', imageUrls: [], amenities: [],
        status: 'published', createdAt: '', updatedAt: '', timezone: 'Asia/Manila', bookingWindowDays: 60, freeCancelHours: 48, scheduleCount: 1, bookable: true,
    };
    const more = ['b', 'c', 'd', 'e'].map((id) => ({ ...course, id, slug: `course-${id}`, name: `Course ${id.toUpperCase()}`, greenFeeFrom: null }));

    const toGolf = async () => {
        progress.journey = STAYS_DOCKED;
        useSearchStore.setState({ userCurrency: 'KRW' });
        const view = renderWithIntl(<Journey />);
        act(() => { (bar.props.onModeSelect as (m: string) => void)('golf'); });
        // The old face fades out before the new one is put in its place.
        await screen.findByText(J_EN.stages.golf.caption);
        return view;
    };

    it('slides in place to golf, whose bar opens on golf with the catalogue in the visitor\'s currency', async () => {
        golfApi.fetchGolfCatalogue.mockResolvedValue({ courses: [course], countries: ['Philippines'] });
        await toGolf();

        expect(screen.getByRole('heading', { level: 2 }).textContent).toBe(`${J_EN.stages.golf.titleLead} ${J_EN.stages.golf.titleRest}`);
        expect(bar.props.defaultMode).toBe('golf');
        // Asked for by an effect once the face is in, which a loaded machine can run a beat later.
        await waitFor(() => expect(golfApi.fetchGolfCatalogue).toHaveBeenCalledWith({ currency: 'KRW' }));
        await waitFor(() => expect(bar.props.golfCourses).toEqual([course]));
    });

    it('draws nothing under the bar: the course cards are the bar\'s own, as Stays\' city tiles are', async () => {
        golfApi.fetchGolfCatalogue.mockResolvedValue({ courses: [course, ...more], countries: [] });
        await toGolf();
        await waitFor(() => expect(bar.props.golfCourses).toHaveLength(5));
        expect(screen.queryByRole('button', { name: /Wack Wack/ })).toBeNull();
        expect(screen.queryByRole('link', { name: en.search.golf.allCourses })).toBeNull();
    });
});

describe('Journey, coming back from a golf course', () => {
    const scrollIntoView = vi.fn();

    beforeEach(() => {
        scrollIntoView.mockReset();
        Element.prototype.scrollIntoView = scrollIntoView;
        window.history.replaceState(null, '', GOLF_FACE);
    });
    afterEach(() => window.history.replaceState(null, '', '/'));

    it('docks on the search with its Golf face up, once', async () => {
        const view = renderWithIntl(<Journey />);
        expect(snap.goToStop).toHaveBeenCalledTimes(1);
        // The search stage: the hero is stop 0, and the search is the first stage after it.
        expect(JOURNEY_STOPS[snap.goToStop.mock.calls[0][0]]).toBe(STAGES[0].from + (STAGES[0].to - STAGES[0].from) * STAGE_DOCK);

        progress.journey = STAYS_DOCKED;
        view.rerender(withIntl(<Journey />));
        expect(await screen.findByText(J_EN.stages.golf.caption)).toBeInTheDocument();
        expect(bar.props.defaultMode).toBe('golf');
        expect(snap.goToStop).toHaveBeenCalledTimes(1);
    });

    it('opens the stay section on its Golf tab on the stacked page, for a visitor who asked for less motion', async () => {
        progress.reduced = true;
        renderWithIntl(<Journey />);
        expect(scrollIntoView).toHaveBeenCalledTimes(1);
        const section = scrollIntoView.mock.contexts[0] as HTMLElement;
        expect(section.id).toBe('stage-stays');
        expect(await within(section).findByText(J_EN.stages.golf.caption)).toBeInTheDocument();
        expect(bar.byMode.golf.defaultMode).toBe('golf');
        expect(snap.goToStop).not.toHaveBeenCalled();
    });

    it('leaves everyone else on the hero', () => {
        window.history.replaceState(null, '', '/');
        renderWithIntl(<Journey />);
        expect(snap.goToStop).not.toHaveBeenCalled();
        expect(scrollIntoView).not.toHaveBeenCalled();
    });
});

describe('Journey altitude readout', () => {
    it('labels the altitude in the visitor\'s language and keeps the unit', () => {
        progress.journey = STAYS_DOCKED;
        const { container } = renderWithIntl(<Journey />, KO);

        const readout = container.querySelector('[aria-hidden]:not(svg) span.tabular-nums');
        expect(readout?.textContent).toContain(J_KO.altitude.label);
        expect(readout?.textContent).toContain(J_KO.altitude.unit);
        expect(readout?.textContent).not.toMatch(/\bAlt\b/i);
    });
});
