import { describe, it, expect, vi, beforeEach } from 'vitest';

const get = vi.hoisted(() => vi.fn());
vi.mock('@/shared/lib/http', () => ({ http: { get } }));

import { travelokaProvider, type SizedBannerResponse } from '../providers/traveloka-provider';
import { staticProvider } from '../providers/static-provider';
import { BANNER_CACHE_MS, BANNER_FAILURE_MS, cachedBanners, clearBannerCache } from '../providers/cache';
import type { StaticCreative } from '../config/ad-creatives';

const banner = (creative: string, extra: Partial<SizedBannerResponse['banners'][number]> = {}) => ({
    href: `https://prf.hn/click/camref:kr1/creativeref:${creative}`,
    image: { src: `https://creative.prf.hn/source/camref:kr1/creativeref:${creative}`, width: 300, height: 250, alt: `Traveloka ${creative}` },
    creative,
    ...extra,
});
const answer = (...banners: SizedBannerResponse['banners']): SizedBannerResponse =>
    ({ banners, market: { country: 'KR', traveloka: 'KR' } });

beforeEach(() => {
    get.mockReset();
    clearBannerCache();
});

describe('travelokaProvider', () => {
    it("asks api-v2 for the size, in AirangGo's Korean campaign, and gives the newest creative", async () => {
        get.mockResolvedValue(answer(banner('new'), banner('old')));
        const got = await travelokaProvider('KR').getBanner('trips_bottom', '300x250', 'en');
        expect(get).toHaveBeenCalledWith('/recommendations/banner?size=300x250&market=KR');
        expect(got).toEqual({ href: banner('new').href, image: banner('new').image, creativeId: 'new' });
    });

    it("asks for the visitor's own campaign without a market", async () => {
        get.mockResolvedValue(answer());
        expect(await travelokaProvider().getBanner('s', '728x90', 'en')).toBeNull();
        expect(get).toHaveBeenCalledWith('/recommendations/banner?size=728x90');
    });

    it('asks once for every slot of a size, a while: the answer is kept, and shared while it is on its way', async () => {
        get.mockResolvedValue(answer(banner('a')));
        const provider = travelokaProvider('KR');
        await Promise.all([provider.getBanner('x', '300x250', 'ko'), provider.getBanner('y', '300x250', 'ko')]);
        await provider.getBanner('z', '300x250', 'ko');
        expect(get).toHaveBeenCalledTimes(1);
        await provider.getBanner('z', '320x100', 'ko');
        expect(get).toHaveBeenCalledTimes(2);
    });

    it('shows another creative of the size than the ones already on the page, while there is one', async () => {
        get.mockResolvedValue(answer(banner('a'), banner('b')));
        const provider = travelokaProvider('KR');
        expect((await provider.getBanner('s', '300x250', 'ko', new Set([banner('a').href])))?.creativeId).toBe('b');
        expect((await provider.getBanner('s', '300x250', 'ko', new Set([banner('a').href, banner('b').href])))?.creativeId).toBe('a');
    });

    it('never shows a creative whose link or image is not https', async () => {
        get.mockResolvedValue(answer(
            banner('bad-link', { href: 'javascript:alert(1)' }),
            banner('bad-image', { image: { ...banner('x').image, src: 'http://insecure.example/x.png' } }),
        ));
        expect(await travelokaProvider('KR').getBanner('s', '300x250', 'ko')).toBeNull();
    });

    it("rejects when api-v2 does, so the next campaign is tried; an api-v2 from before sizes answers 422 so", async () => {
        get.mockRejectedValue(new Error('422'));
        await expect(travelokaProvider().getBanner('s', '300x250', 'en')).rejects.toThrow('422');
    });
});

describe('cachedBanners', () => {
    it('keeps an answer ten minutes, and a failure one', async () => {
        let now = 0;
        const clock = () => now;
        const load = vi.fn().mockResolvedValue('ok');
        await cachedBanners('k', load, clock);
        now = BANNER_CACHE_MS - 1;
        await cachedBanners('k', load, clock);
        expect(load).toHaveBeenCalledTimes(1);
        now = BANNER_CACHE_MS;
        await cachedBanners('k', load, clock);
        expect(load).toHaveBeenCalledTimes(2);

        const failing = vi.fn().mockRejectedValue(new Error('down'));
        now = 0;
        await expect(cachedBanners('f', failing, clock)).rejects.toThrow('down');
        await Promise.resolve();
        now = BANNER_FAILURE_MS - 1;
        await expect(cachedBanners('f', failing, clock)).rejects.toThrow('down');
        expect(failing).toHaveBeenCalledTimes(1);
        now = BANNER_FAILURE_MS + 1;
        await expect(cachedBanners('f', failing, clock)).rejects.toThrow('down');
        expect(failing).toHaveBeenCalledTimes(2);
    });
});

describe('staticProvider', () => {
    const creatives: StaticCreative[] = [
        { size: '300x250', href: 'https://klook.tpm.lv/en', image: 'https://cdn.example/en.png', alt: 'English', locale: 'en' },
        { size: '300x250', href: 'https://klook.tpm.lv/any', image: '/images/partners/any.png', alt: 'Any' },
        { size: '300x250', href: 'https://klook.tpm.lv/ko', image: 'https://cdn.example/ko.png', alt: 'Korean', locale: 'ko', id: 'klook-ko' },
        { size: '728x90', href: 'https://klook.tpm.lv/wide', image: 'https://cdn.example/w.png', alt: 'Wide' },
    ];

    it("gives a creative of the size, in the page's language first, then one that names none", async () => {
        const provider = staticProvider('klook', creatives);
        expect(await provider.getBanner('s', '300x250', 'ko')).toEqual({
            href: 'https://klook.tpm.lv/ko',
            image: { src: 'https://cdn.example/ko.png', width: 300, height: 250, alt: 'Korean' },
            creativeId: 'klook-ko',
        });
        expect((await provider.getBanner('s', '300x250', 'ja'))?.image.alt).toBe('Any');
        expect((await provider.getBanner('s', '728x90', 'en'))?.creativeId).toBe('klook-728x90');
        expect(await provider.getBanner('s', '320x50', 'en')).toBeNull();
    });

    it('fetches nothing', async () => {
        await staticProvider('klook', creatives).getBanner('s', '300x250', 'en');
        expect(get).not.toHaveBeenCalled();
    });
});
