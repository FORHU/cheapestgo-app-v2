import { describe, it, expect } from 'vitest';
import { AD_SIZES, dimensionsOf, sizeAt } from '../config/ad-sizes';
import { AD_SLOTS, MAX_ADS_PER_PAGE, adSlot, disabledSlots, inFeedAfter, type AdSlotConfig, type AdSlotId } from '../config/adSlots';
import { AD_CAMPAIGNS, campaignsFor, offersSize } from '../config/adCampaigns';
import { parseAdCreatives } from '../config/ad-creatives';

describe('ad sizes', () => {
    it('are the IAB sizes, read as width and height', () => {
        expect(AD_SIZES).toEqual(['728x90', '320x50', '320x100', '970x250', '300x250', '300x600']);
        expect(dimensionsOf('970x250')).toEqual({ width: 970, height: 250 });
    });

    it("gives a tablet the phone's size unless it names its own, and a desktop its own", () => {
        const sizes = { mobile: '320x50', desktop: '728x90' } as const;
        expect(sizeAt(sizes, 'mobile')).toBe('320x50');
        expect(sizeAt(sizes, 'tablet')).toBe('320x50');
        expect(sizeAt(sizes, 'desktop')).toBe('728x90');
        expect(sizeAt({ ...sizes, tablet: '320x100' }, 'tablet')).toBe('320x100');
        expect(sizeAt({ ...sizes, tablet: null }, 'tablet')).toBeNull();
    });

    it('shows nothing where a slot has no size, and the half page on a desktop only', () => {
        expect(sizeAt({ desktop: '300x600' }, 'mobile')).toBeNull();
        expect(sizeAt({ desktop: '300x600' }, 'tablet')).toBeNull();
        expect(sizeAt({ mobile: '300x600', desktop: '300x600' }, 'mobile')).toBeNull();
        expect(sizeAt({ desktop: '300x600' }, 'desktop')).toBe('300x600');
    });
});

describe('ad slots', () => {
    const ids = Object.keys(AD_SLOTS) as AdSlotId[];

    it('fit a phone: every phone size is at most 320px wide, and no slot is a phone-only billboard', () => {
        for (const id of ids) {
            const mobile = sizeAt(AD_SLOTS[id].sizes, 'mobile');
            if (mobile) expect(dimensionsOf(mobile).width, id).toBeLessThanOrEqual(320);
        }
    });

    it('keep the page to five banners: the in-feed slots stop in time', () => {
        expect(MAX_ADS_PER_PAGE).toBe(5);
        // the flight results page also has its sidebar
        expect(AD_SLOTS.flight_results_infeed.maxPerPage + 1).toBeLessThanOrEqual(MAX_ADS_PER_PAGE);
        expect(AD_SLOTS.hotel_results_infeed.maxPerPage).toBeLessThanOrEqual(MAX_ADS_PER_PAGE);
        expect(AD_SLOTS.landing_between_sections.maxPerPage + 1).toBeLessThanOrEqual(MAX_ADS_PER_PAGE);
    });

    it('name the placements the brief asks for, at its sizes', () => {
        expect(AD_SLOTS.landing_billboard.sizes).toEqual({ mobile: '320x100', desktop: '970x250' });
        expect(AD_SLOTS.landing_between_sections.sizes).toEqual({ mobile: '300x250', desktop: '728x90' });
        expect(AD_SLOTS.flight_results_infeed).toMatchObject({ sizes: { mobile: '300x250', desktop: '728x90' }, every: 5, label: 'sponsored' });
        expect(AD_SLOTS.flight_results_sidebar.sizes).toEqual({ desktop: '300x600' });
        expect(AD_SLOTS.hotel_results_infeed).toMatchObject({ sizes: { mobile: '300x250', desktop: '728x90' }, every: 5 });
        expect(AD_SLOTS.property_below_info.sizes).toEqual({ mobile: '320x100', desktop: '728x90' });
        expect(AD_SLOTS.account_bottom.sizes).toEqual({ mobile: '320x50', desktop: '728x90' });
        expect(AD_SLOTS.trips_bottom.sizes).toEqual({ mobile: '320x50', desktop: '728x90' });
    });

    it('puts none on checkout or payment', () => {
        expect(ids.some(id => /checkout|payment/.test(id))).toBe(false);
    });

    it("stand in the medium rectangle on a desktop wherever a slot's own desktop size is another, and never on a phone or tablet", () => {
        for (const id of ids) {
            const slot: AdSlotConfig = AD_SLOTS[id];
            const own = sizeAt(slot.sizes, 'desktop');
            const standIn = slot.alternate ? sizeAt(slot.alternate, 'desktop') : null;
            expect(standIn, id).toBe(own && own !== '300x250' ? '300x250' : null);
            for (const bp of ['mobile', 'tablet'] as const) {
                expect(slot.alternate ? sizeAt(slot.alternate, bp) : null, `${id} ${bp}`).toBeNull();
            }
        }
    });

    it('turns a slot off by its flag or by NEXT_PUBLIC_ADS_DISABLED_SLOTS', () => {
        expect(adSlot('trips_bottom', new Set())).toBe(AD_SLOTS.trips_bottom);
        expect(adSlot('trips_bottom', disabledSlots(' account_bottom , trips_bottom '))).toBeNull();
        expect(adSlot('landing_billboard', disabledSlots('*'))).toBeNull();
        expect(adSlot('landing_billboard', disabledSlots(''))).not.toBeNull();
    });
});

describe('inFeedAfter', () => {
    const after = (total: number, max = 5) =>
        Array.from({ length: total }, (_, i) => i).filter(i => inFeedAfter(i, total, 5, max)).map(i => i + 1);

    it('places one after every 5th result, never after the last, and no more than the most', () => {
        expect(after(4)).toEqual([]);
        expect(after(5)).toEqual([]);
        expect(after(6)).toEqual([5]);
        expect(after(15)).toEqual([5, 10]);
        expect(after(16)).toEqual([5, 10, 15]);
        expect(after(60, 4)).toEqual([5, 10, 15, 20]);
    });
});

describe('ad campaigns', () => {
    it("gives AirangGo Traveloka's Korean campaign alone, in Korean", () => {
        expect(AD_CAMPAIGNS.AirangGo).toEqual([
            expect.objectContaining({ id: 'traveloka-kr', partner: 'Traveloka', provider: 'traveloka-kr', locale: 'ko', enabled: true }),
        ]);
        expect(campaignsFor('AirangGo')).toBe(AD_CAMPAIGNS.AirangGo);
    });

    it("gives CheapestGo several campaigns, Traveloka's first, each with a weight", () => {
        const list = campaignsFor('CheapestGo');
        expect(list.map(c => c.id)).toEqual(['traveloka', 'klook', 'aviasales']);
        expect(list[0]).toMatchObject({ partner: 'Traveloka', provider: 'traveloka', enabled: true });
        for (const c of list) expect(c.weight).toBeGreaterThan(0);
    });

    it("gives a brand it does not know nothing, never another brand's", () => {
        expect(campaignsFor('SomeoneElse')).toEqual([]);
    });

    it('says whether any campaign that is on offers a size', () => {
        const only = [{ ...AD_CAMPAIGNS.AirangGo[0], sizes: ['300x250'] as const }];
        expect(offersSize(only, '300x250')).toBe(true);
        expect(offersSize(only, '728x90')).toBe(false);
        expect(offersSize([{ ...only[0], enabled: false }], '300x250')).toBe(false);
    });
});

describe('parseAdCreatives', () => {
    const klook = {
        size: '300x250', href: 'https://klook.tpm.lv/abc', image: 'https://cdn.example/klook-300x250.png', alt: 'Klook tours',
    };

    it("reads each campaign's creatives, and one kept in public/images/partners/", () => {
        const raw = JSON.stringify({
            klook: [klook, { ...klook, size: '728x90', image: '/images/partners/klook-728x90.png', locale: 'ko', id: 'kl-728' }],
        });
        const { creatives, problems } = parseAdCreatives(raw);
        expect(problems).toEqual([]);
        expect(creatives.klook).toHaveLength(2);
        expect(creatives.klook[1]).toMatchObject({ locale: 'ko', id: 'kl-728' });
    });

    it('reads a value kept in single quotes, as an env file keeps one line of JSON', () => {
        expect(parseAdCreatives(`'${JSON.stringify({ klook: [klook] })}'`).creatives.klook).toHaveLength(1);
    });

    it('leaves out a creative that is not https, not an ad size, or misspelt, and says which', () => {
        const { creatives, problems } = parseAdCreatives(JSON.stringify({
            klook: [
                klook,
                { ...klook, href: 'http://klook.tpm.lv/abc' },
                { ...klook, size: '160x600' },
                { ...klook, image: 'https://cdn.example/x.png', imgae: 'typo' },
                { ...klook, image: '/elsewhere/x.png' },
            ],
        }));
        expect(creatives.klook).toEqual([klook]);
        expect(problems).toHaveLength(4);
        expect(problems[0]).toMatch(/^klook\[1\] left out: href: /);
    });

    it('reads nothing from an empty value, and says when it is not JSON or not a map', () => {
        expect(parseAdCreatives(undefined)).toEqual({ creatives: {}, problems: [] });
        expect(parseAdCreatives('  ')).toEqual({ creatives: {}, problems: [] });
        expect(parseAdCreatives('{nope').problems).toEqual(['NEXT_PUBLIC_AD_CREATIVES is not JSON']);
        expect(parseAdCreatives('[]').problems).toHaveLength(1);
        expect(parseAdCreatives('{"klook":{}}').problems).toEqual(['klook: not a list']);
    });
});
