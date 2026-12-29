import { existsSync, readFileSync } from 'fs';
import { join } from 'path';
import { describe, expect, it } from 'vitest';
import {
    canonicalBrandName,
    brandPreviewEnabled,
    parsePreviewBrand,
    brandFromHost,
    resolveBrandName,
    brandProfile,
} from '../brand';

describe('brand name', () => {
    it('shows the new name while the deployment still says the old one', () => {
        // The whole point of the mapping. The Korean instance keeps running with
        // NEXT_PUBLIC_BRAND_NAME=GeomeeGo until it is rebuilt, and the UI must already
        // read AirangGo — that is what "rename the UI ahead of deployment" means here.
        expect(canonicalBrandName('GeomeeGo')).toBe('AirangGo');
        expect(canonicalBrandName('AirangGo')).toBe('AirangGo');
    });

    it('leaves brands that were never renamed alone', () => {
        expect(canonicalBrandName('CheapestGo')).toBe('CheapestGo');
        expect(canonicalBrandName('SomeOtherBrand')).toBe('SomeOtherBrand');
    });

    it('falls back to CheapestGo when nothing is configured', () => {
        expect(canonicalBrandName(undefined)).toBe('CheapestGo');
        expect(canonicalBrandName('')).toBe('CheapestGo');
        expect(canonicalBrandName('   ')).toBe('CheapestGo');
    });
});

/**
 * A single unfinished deployment can show either brand — but only where a visitor choosing the
 * brand is harmless. On production the brand is the one the build was made for (ADR-0005), so
 * every guard below is about *not* switching, as much as about switching.
 */
describe('brand preview gate', () => {
    it('is off unless asked for', () => {
        expect(brandPreviewEnabled({})).toBe(false);
        expect(brandPreviewEnabled({ NODE_ENV: 'production' })).toBe(false);
        expect(brandPreviewEnabled({ NODE_ENV: 'test' })).toBe(false);
    });

    it('is on when the deployment opts in', () => {
        expect(brandPreviewEnabled({ NODE_ENV: 'production', BRAND_PREVIEW: '1' })).toBe(true);
        expect(brandPreviewEnabled({ NODE_ENV: 'production', BRAND_PREVIEW: 'true' })).toBe(true);
    });

    it('does not read any other value as an opt-in', () => {
        // "0" and "false" are truthy strings; a flag that treated them as on would switch the
        // brand on a deployment whose owner had written the opposite.
        expect(brandPreviewEnabled({ NODE_ENV: 'production', BRAND_PREVIEW: '0' })).toBe(false);
        expect(brandPreviewEnabled({ NODE_ENV: 'production', BRAND_PREVIEW: 'false' })).toBe(false);
        expect(brandPreviewEnabled({ NODE_ENV: 'production', BRAND_PREVIEW: '' })).toBe(false);
    });

    it('is on for a local dev server, so a brand needs no rebuild to be seen', () => {
        expect(brandPreviewEnabled({ NODE_ENV: 'development' })).toBe(true);
    });
});

describe('parsePreviewBrand', () => {
    it('accepts the two brands, in the spelling a link or cookie would carry', () => {
        expect(parsePreviewBrand('airanggo')).toBe('AirangGo');
        expect(parsePreviewBrand('AirangGo')).toBe('AirangGo');
        expect(parsePreviewBrand('cheapestgo')).toBe('CheapestGo');
        expect(parsePreviewBrand('  CHEAPESTGO ')).toBe('CheapestGo');
    });

    it('reads the pre-rebrand name as the current one', () => {
        expect(parsePreviewBrand('GeomeeGo')).toBe('AirangGo');
        expect(parsePreviewBrand('geomeego')).toBe('AirangGo');
    });

    it('refuses anything that is not one of them', () => {
        // The picked value is printed into titles, copy and the privacy policy. A free string
        // here would let a crafted link put its own words in the policy that says who collects
        // the reader's data.
        expect(parsePreviewBrand('Wanderlust')).toBeNull();
        expect(parsePreviewBrand('<script>alert(1)</script>')).toBeNull();
        expect(parsePreviewBrand('AirangGo<b>')).toBeNull();
        expect(parsePreviewBrand('')).toBeNull();
        expect(parsePreviewBrand('   ')).toBeNull();
        expect(parsePreviewBrand(undefined)).toBeNull();
        expect(parsePreviewBrand(null)).toBeNull();
    });
});

describe('brandFromHost', () => {
    it('names the brand whose domain the host is on', () => {
        expect(brandFromHost('airanggo.com')).toBe('AirangGo');
        expect(brandFromHost('v2.airanggo.com')).toBe('AirangGo');
        expect(brandFromHost('v2.airanggo.com:3000')).toBe('AirangGo');
        expect(brandFromHost('cheapestgo.com')).toBe('CheapestGo');
        expect(brandFromHost('www.cheapestgo.com')).toBe('CheapestGo');
        // geomeego.com keeps resolving until DNS moves (ADR-0005 amendment).
        expect(brandFromHost('geomeego.com')).toBe('AirangGo');
    });

    it('says nothing for a host that merely contains the name', () => {
        // A Vercel project called "cheapestgo-app-v2" must not override a build made for AirangGo.
        expect(brandFromHost('cheapestgo-app-v2-git-feat-team.vercel.app')).toBeNull();
        expect(brandFromHost('localhost:3002')).toBeNull();
        expect(brandFromHost('notairanggo.com')).toBeNull();
        expect(brandFromHost('airanggo.com.evil.test')).toBeNull();
        expect(brandFromHost('')).toBeNull();
        expect(brandFromHost(undefined)).toBeNull();
    });
});

describe('resolveBrandName', () => {
    it('is the deployment’s own brand when the preview is off, whatever is asked', () => {
        expect(resolveBrandName({ deployment: 'CheapestGo', enabled: false, cookie: 'airanggo', host: 'airanggo.com' }))
            .toBe('CheapestGo');
        expect(resolveBrandName({ deployment: 'AirangGo', enabled: false, cookie: 'cheapestgo', host: 'cheapestgo.com' }))
            .toBe('AirangGo');
    });

    it('canonicalises the deployment’s brand when it is the answer', () => {
        expect(resolveBrandName({ deployment: 'GeomeeGo', enabled: false })).toBe('AirangGo');
        expect(resolveBrandName({ deployment: undefined, enabled: true })).toBe('CheapestGo');
    });

    it('prefers what the visitor picked, then the host, then the build', () => {
        expect(resolveBrandName({ deployment: 'CheapestGo', enabled: true, cookie: 'airanggo', host: 'cheapestgo.com' }))
            .toBe('AirangGo');
        expect(resolveBrandName({ deployment: 'CheapestGo', enabled: true, host: 'v2.airanggo.com' }))
            .toBe('AirangGo');
        expect(resolveBrandName({ deployment: 'AirangGo', enabled: true, host: 'x.vercel.app' }))
            .toBe('AirangGo');
    });

    it('ignores a cookie that is not a brand and falls through', () => {
        expect(resolveBrandName({ deployment: 'CheapestGo', enabled: true, cookie: 'nonsense', host: 'airanggo.com' }))
            .toBe('AirangGo');
        expect(resolveBrandName({ deployment: 'AirangGo', enabled: true, cookie: 'nonsense' }))
            .toBe('AirangGo');
    });
});

describe('brandProfile', () => {
    it('gives AirangGo its own origin, favicon and share logo', () => {
        const profile = brandProfile('AirangGo');
        expect(profile.origin).toBe('https://airanggo.com');
        expect(profile.favicon).toBe('/Airang_Fav.png');
        // The share card is drawn on white, so it takes the art drawn for a light ground.
        expect(profile.logo).toBe('/images/brand/airanggo-wordmark-light.png');
    });

    it('gives each brand its own logo, one file per ground', () => {
        expect(brandProfile('AirangGo').wordmark).toMatchObject({
            light: '/images/brand/airanggo-wordmark-light.png',
            dark:  '/images/brand/airanggo-wordmark-dark.png',
        });
        expect(brandProfile('CheapestGo').wordmark).toMatchObject({
            light: '/images/brand/cheapestgo-wordmark-light.png',
            dark:  '/images/brand/cheapestgo-wordmark-dark.png',
        });
    });

    /**
     * The header swaps one file for the other when the theme changes. If the two stopped sharing a
     * canvas — one re-exported, cropped tighter — the logo would jump and change size on every
     * switch, and the declared size would put the wrong aspect ratio on the page. And both brands
     * are cut 312px high, which is what lets one rule size either (`ART_FILL_CLASS`).
     */
    for (const brand of ['CheapestGo', 'AirangGo']) {
        it(`serves both of ${brand}’s files, on the one 312px-high canvas it declares`, () => {
            const art = brandProfile(brand).wordmark;
            expect(art.height).toBe(312);
            for (const file of [art.light, art.dark]) {
                const onDisk = join(process.cwd(), 'public', file);
                expect(existsSync(onDisk), `public${file} is missing`).toBe(true);
                const png = readFileSync(onDisk);
                expect(png.subarray(1, 4).toString('latin1'), `${file} is not a PNG`).toBe('PNG');
                expect([png.readUInt32BE(16), png.readUInt32BE(20)], file).toEqual([art.width, art.height]);
            }
        });
    }

    it('follows the rename, so a deployment still started as GeomeeGo is not left on CheapestGo art', () => {
        expect(brandProfile('GeomeeGo')).toEqual(brandProfile('AirangGo'));
    });

    it('gives CheapestGo its origin, icons and share logo', () => {
        const profile = brandProfile('CheapestGo');
        expect(profile.origin).toBe('https://cheapestgo.com');
        expect(profile.favicon).toBe('/Fav_Icon_Light.png');
        // The share card is drawn on white, so it takes the art drawn for a light ground.
        expect(profile.logo).toBe('/images/brand/cheapestgo-wordmark-light.png');
        expect(profile.icon).toBe('/icon-192.png');
    });

    it('falls back to CheapestGo’s for a brand with no art of its own', () => {
        expect(brandProfile('Wanderlust')).toEqual(brandProfile('CheapestGo'));
        expect(brandProfile(undefined)).toEqual(brandProfile('CheapestGo'));
    });

    it('starts a checkout phone box on Korea for AirangGo and the Philippines for CheapestGo', () => {
        expect(brandProfile('AirangGo').defaultDialCode).toBe('+82');
        expect(brandProfile('CheapestGo').defaultDialCode).toBe('+63');
    });
});
