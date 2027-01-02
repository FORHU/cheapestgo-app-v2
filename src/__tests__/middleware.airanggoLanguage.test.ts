// @vitest-environment node
import { afterAll, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

// Before the imports: the middleware builds next-intl's for this build's language as it loads.
const original = vi.hoisted(() => {
    const was = process.env.NEXT_PUBLIC_LOCALE;
    process.env.NEXT_PUBLIC_LOCALE = 'ko';
    return was;
});

import middleware from '@/middleware';
import { LANGUAGE_COOKIE, prefixlessLanguage } from '@/i18n/routing';

/**
 * AirangGo opens in Korean for everyone and switches to English for a visitor who picked it, at the
 * same addresses. The real next-intl middleware, not a stand-in: which language's page it serves is
 * what is being pinned.
 */
afterAll(() => {
    if (original === undefined) delete process.env.NEXT_PUBLIC_LOCALE;
    else process.env.NEXT_PUBLIC_LOCALE = original;
});

const ENGLISH_BROWSER = 'en-US,en;q=0.9';
const KOREAN_BROWSER = 'ko-KR,ko;q=0.9,en;q=0.5';

const call = (path: string, init: { cookie?: string; language?: string } = {}) => {
    const headers = new Headers({ host: 'airanggo.com' });
    if (init.cookie) headers.set('cookie', init.cookie);
    if (init.language) headers.set('accept-language', init.language);
    return middleware(new NextRequest(`https://airanggo.com${path}`, { headers }));
};
/** The page rendered behind the address the visitor sees. */
const served = (path: string, init?: Parameters<typeof call>[1]) => {
    const res = call(path, init);
    expect(res.headers.get('location')).toBeNull();
    const url = new URL(res.headers.get('x-middleware-rewrite')!);
    return url.pathname + url.search;
};

describe('the language AirangGo serves', () => {
    it('is Korean with nothing picked, whatever the browser speaks', () => {
        expect(served('/flights?from=ICN', { language: KOREAN_BROWSER })).toBe('/ko/flights?from=ICN');
        expect(served('/flights?from=ICN', { language: ENGLISH_BROWSER })).toBe('/ko/flights?from=ICN');
        expect(served('/')).toBe('/ko');
    });

    it('is English once picked, on every page and at the same address', () => {
        const cookie = `${LANGUAGE_COOKIE}=en`;
        expect(served('/', { cookie })).toBe('/en');
        expect(served('/checkout?offerId=1', { cookie, language: KOREAN_BROWSER })).toBe('/en/checkout?offerId=1');
        expect(served('/trips', { cookie })).toBe('/en/trips');
        // And the pick is left as it is.
        expect(call('/trips', { cookie, language: KOREAN_BROWSER }).cookies.get(LANGUAGE_COOKIE)?.value ?? 'en').toBe('en');
    });

    it('is Korean again once Korean is picked', () => {
        expect(served('/trips', { cookie: `${LANGUAGE_COOKIE}=ko`, language: ENGLISH_BROWSER })).toBe('/ko/trips');
    });

    // next-intl's middleware wrote NEXT_LOCALE=en for Korean browsers while the build was Korean only.
    it('ignores the old cookie, which says English for visitors who never asked for it', () => {
        expect(served('/flights', { cookie: 'NEXT_LOCALE=en', language: KOREAN_BROWSER })).toBe('/ko/flights');
    });

    it('is Korean for a language AirangGo does not have', () => {
        expect(served('/flights', { cookie: `${LANGUAGE_COOKIE}=ja` })).toBe('/ko/flights');
        expect(prefixlessLanguage('ko', 'ja')).toBe('ko');
        expect(prefixlessLanguage('ko', undefined)).toBe('ko');
    });

    it('still sends an old /ko link to the page\'s one address, with English picked too', () => {
        const res = call('/ko/flights', { cookie: `${LANGUAGE_COOKIE}=en` });
        expect(res.status).toBe(308);
        expect(new URL(res.headers.get('location')!).pathname).toBe('/flights');
    });
});
