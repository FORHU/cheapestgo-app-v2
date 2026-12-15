import React from 'react';
import { act, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderWithIntl } from '@/shared/testing/renderWithIntl';
import ko from '@/locales/ko.json';

const get = vi.hoisted(() => vi.fn());
vi.mock('@/shared/lib/http', () => ({ http: { get } }));
vi.mock('@/i18n/navigation', () => ({
    Link: ({ children, href, ...rest }: { children: React.ReactNode; href: string }) =>
        <a href={href} {...rest}>{children}</a>,
}));

import { BrandProvider } from '@/shared/components/BrandProvider';
import { AdBanner } from '../components/ad-banner';
import { adPage } from '../lib/ad-page';
import { clearBannerCache } from '../providers/cache';
import { VIEWABLE_MS } from '../lib/analytics';

// ── The browser the slot sees ────────────────────────────────────────────────

/** Every observer the slots made, so a test can scroll one into view. */
const observers: Array<{ cb: IntersectionObserverCallback; els: Element[]; options?: IntersectionObserverInit }> = [];
class FakeObserver {
    private readonly entry: { cb: IntersectionObserverCallback; els: Element[]; options?: IntersectionObserverInit };
    constructor(cb: IntersectionObserverCallback, options?: IntersectionObserverInit) {
        this.entry = { cb, els: [], options };
        observers.push(this.entry);
    }
    observe(el: Element) { this.entry.els.push(el); }
    unobserve() {}
    disconnect() { this.entry.els = []; }
    takeRecords() { return []; }
}

/** Brings every observed slot into view, at `ratio`. */
function scrollIntoView(ratio = 1) {
    act(() => {
        for (const o of [...observers]) {
            const entries = o.els.map(target => ({ target, isIntersecting: ratio > 0, intersectionRatio: ratio }) as unknown as IntersectionObserverEntry);
            if (entries.length) o.cb(entries, o as unknown as IntersectionObserver);
        }
    });
}

function setWidth(width: number) {
    vi.stubGlobal('matchMedia', (query: string) => ({
        matches: width >= Number(/min-width:\s*(\d+)px/.exec(query)?.[1] ?? 0),
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
    }));
}

const flush = () => act(async () => { await new Promise(r => setTimeout(r, 0)); });

const kr = (creative: string, width = 300, height = 250) => ({
    href: `https://prf.hn/click/camref:kr1/creativeref:${creative}`,
    image: { src: `https://creative.prf.hn/source/camref:kr1/creativeref:${creative}`, width, height, alt: `트래블로카 ${creative}` },
    creative,
});

function renderSlot(ui: React.ReactElement, { brand = 'AirangGo', locale = 'en' }: { brand?: string; locale?: 'en' | 'ko' } = {}) {
    return renderWithIntl(
        <BrandProvider name={brand}>{ui}</BrandProvider>,
        locale === 'ko' ? { locale: 'ko', messages: ko } : undefined,
    );
}

beforeEach(() => {
    observers.length = 0;
    get.mockReset();
    clearBannerCache();
    vi.stubGlobal('IntersectionObserver', FakeObserver);
    setWidth(390);
    window.dataLayer = [];
});
afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
});

describe('AdBanner', () => {
    it('reserves its box at every breakpoint from the first paint, before anything is fetched', () => {
        renderSlot(<AdBanner slot="landing_billboard" />);
        const box = document.querySelector('[data-ad-box]') as HTMLElement;
        // phone 320×100, tablet the phone's, desktop 970×250: width up to the column's, and the ratio
        expect(box.style.getPropertyValue('--ad-w-m')).toBe('320px');
        expect(box.style.getPropertyValue('--ad-r-m')).toBe('320 / 100');
        expect(box.style.getPropertyValue('--ad-w-t')).toBe('320px');
        expect(box.style.getPropertyValue('--ad-w-d')).toBe('970px');
        expect(box.style.getPropertyValue('--ad-r-d')).toBe('970 / 250');
        expect(box.className).toMatch(/aspect-\(--ad-r-m\)/);
        expect(get).not.toHaveBeenCalled();
    });

    it('is labelled Ad, and named an advertisement for screen readers', () => {
        renderSlot(<AdBanner slot="trips_bottom" />);
        expect(screen.getByText('Ad')).toBeInTheDocument();
        expect(screen.getByRole('complementary', { name: 'Advertisement' })).toBeInTheDocument();
    });

    it('is labelled 광고 on a Korean page', () => {
        renderSlot(<AdBanner slot="trips_bottom" />, { locale: 'ko' });
        expect(screen.getByText('광고')).toBeInTheDocument();
    });

    it('says Sponsored among the results', () => {
        renderSlot(<AdBanner slot="hotel_results_infeed" />);
        expect(screen.getByText('Sponsored')).toBeInTheDocument();
    });

    it('fetches nothing until it comes near the viewport, then shows the creative as issued, a sponsored link', async () => {
        get.mockResolvedValue({ banners: [kr('9001')], market: { country: 'KR', traveloka: 'KR' } });
        renderSlot(<AdBanner slot="hotel_results_infeed" />);
        await flush();
        expect(get).not.toHaveBeenCalled();
        // asked a little before it shows, so the creative is there when the reader arrives
        expect(observers[0].options?.rootMargin).toBe('300px 0px');

        scrollIntoView();
        await flush();
        expect(get).toHaveBeenCalledWith('/recommendations/banner?size=300x250&market=KR');
        const link = screen.getByRole('link', { name: /트래블로카 9001/ });
        expect(link).toHaveAttribute('href', kr('9001').href);
        expect(link).toHaveAttribute('target', '_blank');
        expect(link).toHaveAttribute('rel', 'sponsored noopener');
        const img = screen.getByRole('img');
        expect(img).toHaveAttribute('src', kr('9001').image.src);
        expect(img).toHaveAttribute('width', '300');
        expect(img).toHaveAttribute('height', '250');
    });

    it("asks for the desktop size on a desktop, and AirangGo only ever Traveloka's Korean campaign", async () => {
        setWidth(1440);
        get.mockResolvedValue({ banners: [kr('w', 728, 90)], market: { country: 'PH', traveloka: 'KR' } });
        renderSlot(<AdBanner slot="hotel_results_infeed" />);
        await flush();
        scrollIntoView();
        await flush();
        expect(get).toHaveBeenCalledTimes(1);
        expect(get).toHaveBeenCalledWith('/recommendations/banner?size=728x90&market=KR');
    });

    it("asks CheapestGo's Traveloka for the visitor's own campaign", async () => {
        get.mockResolvedValue({ banners: [kr('v')], market: { country: 'MY', traveloka: 'MY' } });
        renderSlot(<AdBanner slot="hotel_results_infeed" />, { brand: 'CheapestGo' });
        await flush();
        scrollIntoView();
        await flush();
        expect(get).toHaveBeenCalledWith('/recommendations/banner?size=300x250');
    });

    it('pushes ad_impression once it has been half in view for a second, and ad_click on a click', async () => {
        get.mockResolvedValue({ banners: [kr('9001')], market: { country: 'KR', traveloka: 'KR' } });
        renderSlot(<AdBanner slot="hotel_results_infeed" position={2} />);
        await flush();
        scrollIntoView();
        await flush();
        vi.useFakeTimers();
        scrollIntoView(0.6);
        act(() => { vi.advanceTimersByTime(VIEWABLE_MS - 1); });
        expect(window.dataLayer).toEqual([]);
        act(() => { vi.advanceTimersByTime(1); });
        const seen = {
            ad_slot: 'hotel_results_infeed', ad_brand: 'AirangGo', ad_campaign_id: 'traveloka-kr', ad_partner: 'Traveloka',
            ad_size: '300x250', ad_creative_id: '9001', ad_position: 2,
        };
        expect(window.dataLayer).toEqual([{ event: 'ad_impression', ...seen }]);
        vi.useRealTimers();

        fireEvent.click(screen.getByRole('link'));
        expect(window.dataLayer).toEqual([{ event: 'ad_impression', ...seen }, { event: 'ad_click', ...seen }]);
    });

    it('does not count an impression for a glimpse shorter than a second', async () => {
        get.mockResolvedValue({ banners: [kr('9001')], market: { country: 'KR', traveloka: 'KR' } });
        renderSlot(<AdBanner slot="hotel_results_infeed" />);
        await flush();
        scrollIntoView();
        await flush();
        vi.useFakeTimers();
        scrollIntoView(0.6);
        act(() => { vi.advanceTimersByTime(500); });
        scrollIntoView(0);
        act(() => { vi.advanceTimersByTime(5000); });
        expect(window.dataLayer).toEqual([]);
    });

    it('folds away when no campaign has a creative, for a slot set to collapse', async () => {
        get.mockResolvedValue({ banners: [], market: { country: 'KR', traveloka: null } });
        const { container } = renderSlot(<AdBanner slot="hotel_results_infeed" />);
        await flush();
        scrollIntoView();
        await flush();
        expect(container).toBeEmptyDOMElement();
    });

    it('folds away when the fetch fails', async () => {
        get.mockRejectedValue(new Error('offline'));
        const { container } = renderSlot(<AdBanner slot="property_below_info" />);
        await flush();
        scrollIntoView();
        await flush();
        expect(container).toBeEmptyDOMElement();
    });

    it("shows our own deals instead, for a slot set to promo, and counts it as the brand's", async () => {
        get.mockResolvedValue({ banners: [], market: { country: 'KR', traveloka: null } });
        renderSlot(<AdBanner slot="trips_bottom" />);
        await flush();
        scrollIntoView();
        await flush();
        const promo = screen.getByRole('link', { name: /Today's best hotel deals/ });
        expect(promo).toHaveAttribute('href', '/deals');
        expect(promo).toHaveTextContent('AirangGo');
        fireEvent.click(promo);
        expect(window.dataLayer).toEqual([expect.objectContaining({ event: 'ad_click', ad_campaign_id: 'in-house', ad_size: '320x50' })]);
    });

    it('is hidden by CSS where it has no size: the half page under the desktop breakpoint', () => {
        renderSlot(<AdBanner slot="flight_results_sidebar" />);
        const slot = document.querySelector('[data-ad-slot="flight_results_sidebar"]') as HTMLElement;
        expect(slot.className).toMatch(/max-md:hidden/);
        expect(slot.className).toMatch(/md:max-lg:hidden/);
        expect(slot.className).not.toMatch(/(^|\s)lg:hidden/);
    });

    it('with appearBelowFold, takes no room while its place is in the first screen, and opens once that place is below it', async () => {
        get.mockResolvedValue({ banners: [kr('b', 320, 100)], market: { country: 'KR', traveloka: 'KR' } });
        renderSlot(<AdBanner slot="landing_billboard" appearBelowFold />);
        await flush();
        expect(document.querySelector('[data-ad-pending="landing_billboard"]')).toBeInTheDocument();
        expect(document.querySelector('[data-ad-box]')).toBeNull();

        /** Where the marker is now, against a screen 800px tall. */
        const markerAt = (top: number) => act(() => {
            for (const o of [...observers]) {
                const isIntersecting = top < 800;
                const entries = o.els.map(target => ({ target, isIntersecting, intersectionRatio: isIntersecting ? 1 : 0,
                    boundingClientRect: { top }, rootBounds: { bottom: 800 } }) as unknown as IntersectionObserverEntry);
                if (entries.length) o.cb(entries, o as unknown as IntersectionObserver);
            }
        });
        markerAt(491); // the page above it not laid out yet: its place is in the first screen
        expect(document.querySelector('[data-ad-box]')).toBeNull();
        markerAt(5000); // pushed down below the screen: the box opens there, where nothing seen moves
        expect(document.querySelector('[data-ad-pending]')).toBeNull();
        expect(document.querySelector('[data-ad-box]')).toBeInTheDocument();
        expect(get).not.toHaveBeenCalled();

        scrollIntoView(); // and then it is lazy like any slot
        await flush();
        expect(get).toHaveBeenCalledWith('/recommendations/banner?size=320x100&market=KR');
    });

    it('takes a size map of its own for one placement', () => {
        renderSlot(<AdBanner slot="trips_bottom" sizes={{ mobile: '320x100', desktop: '970x250' }} />);
        const box = document.querySelector('[data-ad-box]') as HTMLElement;
        expect(box.style.getPropertyValue('--ad-w-m')).toBe('320px');
        expect(box.style.getPropertyValue('--ad-r-m')).toBe('320 / 100');
        expect(box.style.getPropertyValue('--ad-w-d')).toBe('970px');
    });

    describe("on a desktop, the medium rectangle where no campaign has the slot's own size", () => {
        /** Traveloka's answer by size: the banners `have` names for a size, none for any other. */
        const bySize = (have: Record<string, Array<ReturnType<typeof kr>>>) => (url: string) => {
            const size = /size=(\d+x\d+)/.exec(url)?.[1] ?? '';
            return Promise.resolve({ banners: have[size] ?? [], market: { country: null, traveloka: 'global' } });
        };
        const asked = () => get.mock.calls.map(c => c[0]);
        const box = () => document.querySelector('[data-ad-box]') as HTMLElement;

        it("shows it, and its box keeps the slot's own size until then, the rectangle's after", async () => {
            setWidth(1440);
            get.mockImplementation(bySize({ '300x250': [kr('sq')] }));
            renderSlot(<AdBanner slot="hotel_results_infeed" />, { brand: 'CheapestGo' });
            await flush();
            expect(box().style.getPropertyValue('--ad-w-d')).toBe('728px');

            scrollIntoView();
            await flush();
            expect(asked()).toEqual(['/recommendations/banner?size=728x90', '/recommendations/banner?size=300x250']);
            expect(screen.getByRole('img')).toHaveAttribute('src', kr('sq').image.src);
            expect(box().style.getPropertyValue('--ad-w-d')).toBe('300px');
            expect(box().style.getPropertyValue('--ad-r-d')).toBe('300 / 250');
            // the phone's box is its own, untouched
            expect(box().style.getPropertyValue('--ad-w-m')).toBe('300px');
        });

        it('counts it at the size it showed', async () => {
            setWidth(1440);
            get.mockImplementation(bySize({ '300x250': [kr('sq')] }));
            renderSlot(<AdBanner slot="property_below_info" />, { brand: 'CheapestGo' });
            await flush();
            scrollIntoView();
            await flush();
            fireEvent.click(screen.getByRole('link'));
            expect(window.dataLayer).toEqual([expect.objectContaining({ event: 'ad_click', ad_slot: 'property_below_info', ad_size: '300x250' })]);
        });

        it('stands in for the half page beside the flight results too', async () => {
            setWidth(1440);
            get.mockImplementation(bySize({ '300x250': [kr('sq')] }));
            renderSlot(<AdBanner slot="flight_results_sidebar" />, { brand: 'CheapestGo' });
            await flush();
            scrollIntoView();
            await flush();
            expect(asked()).toEqual(['/recommendations/banner?size=300x600', '/recommendations/banner?size=300x250']);
            expect(screen.getByRole('img')).toHaveAttribute('src', kr('sq').image.src);
        });

        it("shows the slot's own size when there is one, and asks nothing more", async () => {
            setWidth(1440);
            get.mockImplementation(bySize({ '728x90': [kr('wide', 728, 90)], '300x250': [kr('sq')] }));
            renderSlot(<AdBanner slot="hotel_results_infeed" />, { brand: 'CheapestGo' });
            await flush();
            scrollIntoView();
            await flush();
            expect(asked()).toEqual(['/recommendations/banner?size=728x90']);
            expect(screen.getByRole('img')).toHaveAttribute('width', '728');
            expect(box().style.getPropertyValue('--ad-w-d')).toBe('728px');
        });

        it('folds away when there is neither', async () => {
            setWidth(1440);
            get.mockImplementation(bySize({}));
            const { container } = renderSlot(<AdBanner slot="hotel_results_infeed" />, { brand: 'CheapestGo' });
            await flush();
            scrollIntoView();
            await flush();
            expect(asked()).toHaveLength(2);
            expect(container).toBeEmptyDOMElement();
        });

        it("shows our own deals, at the slot's own size, only when there is neither", async () => {
            setWidth(1440);
            get.mockImplementation(bySize({}));
            renderSlot(<AdBanner slot="trips_bottom" />, { brand: 'CheapestGo' });
            await flush();
            scrollIntoView();
            await flush();
            fireEvent.click(screen.getByRole('link', { name: /Today's best hotel deals/ }));
            expect(window.dataLayer).toEqual([expect.objectContaining({ event: 'ad_click', ad_campaign_id: 'in-house', ad_size: '728x90' })]);
        });

        it("asks a phone for the slot's own size alone", async () => {
            get.mockImplementation(bySize({ '300x250': [kr('sq')] }));
            const { container } = renderSlot(<AdBanner slot="property_below_info" />, { brand: 'CheapestGo' });
            await flush();
            scrollIntoView();
            await flush();
            expect(asked()).toEqual(['/recommendations/banner?size=320x100']);
            expect(container).toBeEmptyDOMElement();
        });
    });

    describe("when the creative's image never shows: an ad blocker, or a broken link", () => {
        // EasyList, the list most blockers run, blocks every request to prf.hn (`||prf.hn^$third-party`)
        // and hides any image in a Partnerize link (`##a[href^="https://prf.hn/click/"][href*="/camref:"] > img`).
        const shown = async (slot: 'hotel_results_infeed' | 'trips_bottom') => {
            get.mockResolvedValue({ banners: [kr('9001', 300, 250), kr('9002', 320, 50)], market: { country: 'KR', traveloka: 'KR' } });
            const view = renderSlot(<AdBanner slot={slot} />);
            await flush();
            scrollIntoView();
            await flush();
            return view;
        };

        it('folds away a slot set to collapse, and counts no impression', async () => {
            const { container } = await shown('hotel_results_infeed');
            fireEvent.error(screen.getByRole('img'));
            expect(container).toBeEmptyDOMElement();
            vi.useFakeTimers();
            scrollIntoView(1);
            act(() => { vi.advanceTimersByTime(VIEWABLE_MS * 2); });
            expect(window.dataLayer).toEqual([]);
        });

        it('shows our own deals in a slot set to promo', async () => {
            await shown('trips_bottom');
            fireEvent.error(screen.getByRole('img'));
            expect(screen.getByRole('link', { name: /Today's best hotel deals/ })).toHaveAttribute('href', '/deals');
            expect(screen.queryByRole('img')).toBeNull();
        });

        it('treats an image a blocker hides once it has loaded the same way', async () => {
            const { container } = await shown('hotel_results_infeed');
            const img = screen.getByRole('img');
            img.style.display = 'none';
            fireEvent.load(img);
            expect(container).toBeEmptyDOMElement();
        });

        it('keeps an image that loads and shows', async () => {
            await shown('hotel_results_infeed');
            fireEvent.load(screen.getByRole('img'));
            expect(screen.getByRole('img')).toBeInTheDocument();
        });

        it('gives its campaign and creative back to the page once, not again when it unmounts', async () => {
            const { unmount } = await shown('hotel_results_infeed');
            expect(adPage.campaignUse().get('traveloka-kr')).toBe(1);
            fireEvent.error(screen.getByRole('img'));
            expect(adPage.campaignUse().has('traveloka-kr')).toBe(false);
            expect(adPage.creatives().size).toBe(0);
            // another slot's hold on the same campaign survives this one leaving
            adPage.useCampaign('traveloka-kr');
            unmount();
            expect(adPage.campaignUse().get('traveloka-kr')).toBe(1);
            adPage.dropCampaign('traveloka-kr');
        });
    });

    it('lets no more than five banners on a page: the sixth folds away', async () => {
        get.mockResolvedValue({ banners: [kr('a'), kr('b')], market: { country: 'KR', traveloka: 'KR' } });
        renderSlot(<>{Array.from({ length: 6 }, (_, i) => <AdBanner key={i} slot="hotel_results_infeed" position={i + 1} />)}</>);
        await flush();
        scrollIntoView();
        await flush();
        expect(document.querySelectorAll('[data-ad-slot]')).toHaveLength(5);
        expect(adPage.count).toBe(5);
    });
});
