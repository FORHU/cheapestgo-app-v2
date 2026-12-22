// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest, NextResponse } from 'next/server';

// A pass-through, as in middleware.koreanDefault.test.ts: "no redirect from our middleware" is
// the same as "handed to the locale middleware".
vi.mock('next-intl/middleware', () => ({
    default: () => () => NextResponse.next(),
}));

import middleware from '@/middleware';

/**
 * Production AirangGo is locked to Korean and serves it unprefixed. Its links used to carry `/ko`,
 * so those are the addresses Google has. A read of one is sent permanently to the page's own.
 */
describe('middleware: a build locked to Korean has one address per page', () => {
    const original = process.env.NEXT_PUBLIC_LOCALE;

    beforeEach(() => {
        process.env.NEXT_PUBLIC_LOCALE = 'ko';
    });
    afterEach(() => {
        if (original === undefined) delete process.env.NEXT_PUBLIC_LOCALE;
        else process.env.NEXT_PUBLIC_LOCALE = original;
    });

    const call = (path: string, method = 'GET') => {
        const headers = new Headers({ host: 'airanggo.com' });
        return middleware(new NextRequest(`https://airanggo.com${path}`, { headers, method }));
    };
    const location = (res: NextResponse) => {
        const value = res.headers.get('location');
        return value === null ? null : new URL(value);
    };

    it('sends a /ko page permanently to the unprefixed page, query and all', () => {
        const res = call('/ko/flights?from=ICN');
        expect(res.status).toBe(308);
        expect(location(res)?.pathname).toBe('/flights');
        expect(location(res)?.searchParams.get('from')).toBe('ICN');
    });

    it('sends the /ko home page to the home page', () => {
        expect(location(call('/ko'))?.pathname).toBe('/');
    });

    it('sends the other prefixes, which render the same Korean, the same way', () => {
        expect(location(call('/ja/destinations/tokyo'))?.pathname).toBe('/destinations/tokyo');
        expect(location(call('/en/about'))?.pathname).toBe('/about');
    });

    it('leaves the unprefixed page itself alone', () => {
        expect(call('/flights').headers.get('location')).toBeNull();
        expect(call('/').headers.get('location')).toBeNull();
    });

    it('leaves a form post to the locale middleware, which keeps its body', () => {
        expect(call('/ko/login', 'POST').headers.get('location')).toBeNull();
    });

    it('does nothing on CheapestGo, which is not locked', () => {
        delete process.env.NEXT_PUBLIC_LOCALE;
        expect(call('/ko/flights').headers.get('location')).toBeNull();
        expect(call('/ja/flights').headers.get('location')).toBeNull();
    });

    it('does nothing on a build locked to English', () => {
        process.env.NEXT_PUBLIC_LOCALE = 'en';
        expect(call('/ja/flights').headers.get('location')).toBeNull();
    });
});
