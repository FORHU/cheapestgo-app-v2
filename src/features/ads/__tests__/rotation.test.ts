import { describe, it, expect, vi } from 'vitest';
import type { AdCampaign } from '../config/adCampaigns';
import type { AdCreative, BannerProvider } from '../providers/banner-provider';
import { AdPage } from '../lib/ad-page';
import { campaignOrder } from '../lib/rotation';
import { resolveAd } from '../lib/resolve';

const campaign = (id: string, extra: Partial<AdCampaign> = {}): AdCampaign => ({
    id, partner: id, provider: 'static', locale: 'any', sizes: ['300x250', '728x90'], weight: 1, enabled: true, ...extra,
});
const creative = (href: string): AdCreative => ({
    href, image: { src: `${href}.png`, width: 300, height: 250, alt: href }, creativeId: href,
});

/** A fixed sequence of draws, so a weighted order can be checked. */
const draws = (...values: number[]) => {
    let i = 0;
    return () => values[i++ % values.length];
};

describe('campaignOrder', () => {
    it('keeps only campaigns that are on, weigh something, and offer the size', () => {
        const list = [
            campaign('a'),
            campaign('off', { enabled: false }),
            campaign('nothing', { weight: 0 }),
            campaign('small', { sizes: ['320x50'] }),
        ];
        expect(campaignOrder(list, '300x250').map(c => c.id)).toEqual(['a']);
        expect(campaignOrder(list, '970x250')).toEqual([]);
    });

    it('puts a campaign the page already shows after one it does not, whatever their weights', () => {
        const list = [campaign('traveloka', { weight: 10 }), campaign('klook')];
        const order = campaignOrder(list, '300x250', new Map([['traveloka', 1]]), draws(0.99, 0.01));
        expect(order.map(c => c.id)).toEqual(['klook', 'traveloka']);
    });

    it('draws among equals by weight: u^(1/w), highest first', () => {
        const list = [campaign('heavy', { weight: 3 }), campaign('light', { weight: 1 })];
        // 0.5^(1/3) ≈ 0.79 beats 0.6^(1/1) = 0.6
        expect(campaignOrder(list, '300x250', new Map(), draws(0.5, 0.6)).map(c => c.id)).toEqual(['heavy', 'light']);
        // 0.1^(1/3) ≈ 0.46 loses to 0.9
        expect(campaignOrder(list, '300x250', new Map(), draws(0.1, 0.9)).map(c => c.id)).toEqual(['light', 'heavy']);
    });

    it('leads with the heavier campaign about as often as its share of the weight', () => {
        const list = [campaign('two', { weight: 2 }), campaign('one', { weight: 1 })];
        let first = 0;
        for (let i = 0; i < 3000; i++) if (campaignOrder(list, '300x250')[0].id === 'two') first++;
        expect(first / 3000).toBeGreaterThan(0.6);
        expect(first / 3000).toBeLessThan(0.73);
    });
});

describe('resolveAd', () => {
    const providers = (answers: Record<string, () => Promise<AdCreative | null>>) => {
        const asked: string[] = [];
        const providerFor = (c: AdCampaign): BannerProvider => ({
            getBanner: async () => {
                asked.push(c.id);
                return answers[c.id]();
            },
        });
        return { providerFor, asked };
    };

    it("shows the first campaign's creative, and keeps that campaign taken on the page", async () => {
        const page = new AdPage();
        const { providerFor, asked } = providers({ a: async () => creative('https://a'), b: async () => creative('https://b') });
        const got = await resolveAd({
            slot: 's', size: '300x250', locale: 'en', campaigns: [campaign('a'), campaign('b')], providerFor, page, random: draws(0.9, 0.1),
        });
        expect(got?.campaign.id).toBe('a');
        expect(got?.creative.href).toBe('https://a');
        expect(asked).toEqual(['a']);
        expect(page.campaignUse().get('a')).toBe(1);
    });

    it('falls back to the next campaign when one has no creative of the size, or its fetch fails', async () => {
        const page = new AdPage();
        const { providerFor, asked } = providers({
            a: async () => null,
            b: async () => { throw new Error('offline'); },
            c: async () => creative('https://c'),
        });
        const got = await resolveAd({
            slot: 's', size: '300x250', locale: 'en', campaigns: [campaign('a'), campaign('b'), campaign('c')],
            providerFor, page, random: draws(0.9, 0.5, 0.1),
        });
        expect(asked).toEqual(['a', 'b', 'c']);
        expect(got?.campaign.id).toBe('c');
        expect([...page.campaignUse().keys()]).toEqual(['c']);
    });

    it('gives nothing when no campaign has one, leaving none taken', async () => {
        const page = new AdPage();
        const { providerFor } = providers({ a: async () => null });
        expect(await resolveAd({ slot: 's', size: '300x250', locale: 'en', campaigns: [campaign('a')], providerFor, page })).toBeNull();
        expect(page.campaignUse().size).toBe(0);
    });

    it('takes a campaign as it starts asking, so a slot asking at the same time tries another first', async () => {
        const page = new AdPage();
        let finish: (c: AdCreative) => void = () => {};
        const slow = new Promise<AdCreative>(r => { finish = r; });
        const { providerFor, asked } = providers({ a: () => slow, b: async () => creative('https://b') });
        const campaigns = [campaign('a', { weight: 5 }), campaign('b')];

        const first = resolveAd({ slot: 's', size: '300x250', locale: 'en', campaigns, providerFor, page, random: draws(0.99, 0.01) });
        const second = await resolveAd({ slot: 's', size: '300x250', locale: 'en', campaigns, providerFor, page, random: draws(0.99, 0.01) });
        finish(creative('https://a'));
        expect((await first)?.campaign.id).toBe('a');
        expect(second?.campaign.id).toBe('b');
        expect(asked).toEqual(['a', 'b']);
    });

    it("passes the page's creatives on, so a second slot of the size shows another", async () => {
        const page = new AdPage();
        page.showCreative('https://a/1');
        const getBanner = vi.fn(async () => creative('https://a/2'));
        await resolveAd({ slot: 's', size: '300x250', locale: 'ko', campaigns: [campaign('a')], providerFor: () => ({ getBanner }), page });
        expect(getBanner).toHaveBeenCalledWith('s', '300x250', 'ko', new Set(['https://a/1']));
    });
});

describe('AdPage', () => {
    it('lets five banners on a page and refuses the sixth until one leaves', () => {
        const page = new AdPage(5);
        const tokens = Array.from({ length: 6 }, (_, i) => Symbol(String(i)));
        expect(tokens.map(t => page.claim(t))).toEqual([true, true, true, true, true, false]);
        expect(page.claim(tokens[0])).toBe(true);
        page.release(tokens[0]);
        expect(page.claim(tokens[5])).toBe(true);
        expect(page.count).toBe(5);
    });

    it('counts each campaign and creative while it is on the page', () => {
        const page = new AdPage();
        page.useCampaign('a');
        page.useCampaign('a');
        page.dropCampaign('a');
        expect(page.campaignUse().get('a')).toBe(1);
        page.dropCampaign('a');
        expect(page.campaignUse().has('a')).toBe(false);
        page.showCreative('https://x');
        page.hideCreative('https://x');
        expect(page.creatives().size).toBe(0);
    });
});
