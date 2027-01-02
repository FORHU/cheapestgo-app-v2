// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { NextRequest } from 'next/server';
import createMiddleware from 'next-intl/middleware';
import { linkRoutingFor, prefixlessLocaleFor, routing } from '../routing';

/**
 * AirangGo's build is locked to Korean and serves it at the root (English too, once picked: see
 * middleware.airanggoLanguage.test.ts): its canonical tags and sitemap
 * name `/flights`, never `/ko/flights`. These pin that the routing its links and locale middleware
 * follow agrees, and that CheapestGo's stays as it was.
 *
 * The real next-intl middleware, not a stand-in: what is being pinned is what next-intl does with
 * the configuration.
 */
describe('prefixlessLocaleFor', () => {
    it('is the locked language when it is not English', () => {
        expect(prefixlessLocaleFor('ko')).toBe('ko');
        expect(prefixlessLocaleFor(' ko ')).toBe('ko');
    });

    it('is null for no lock, an English lock, or a language the site does not have', () => {
        expect(prefixlessLocaleFor(undefined)).toBeNull();
        expect(prefixlessLocaleFor('')).toBeNull();
        expect(prefixlessLocaleFor('en')).toBeNull();
        expect(prefixlessLocaleFor('de')).toBeNull();
    });
});

describe('the locale middleware on each kind of build', () => {
    // The middleware is made at each call site, so next-intl infers its generics from the real
    // config rather than being handed the widest RoutingConfig type, which the configs don't fit.
    const korean    = createMiddleware(linkRoutingFor('ko'));
    const unlocked  = createMiddleware(linkRoutingFor(undefined));
    const shared    = createMiddleware(routing);

    const call = (middleware: (request: NextRequest) => Response | Promise<Response>, path: string, language?: string) => {
        const headers = new Headers({ host: 'airanggo.com' });
        if (language) headers.set('accept-language', language);
        return middleware(new NextRequest(`https://airanggo.com${path}`, { headers })) as Response;
    };
    const target = (res: Response) => {
        const value = res.headers.get('location');
        return value === null ? null : new URL(value).pathname + new URL(value).search;
    };

    it('serves an unprefixed page on the Korean build, even to a Korean browser', () => {
        const res = call(korean, '/flights', 'ko-KR,ko;q=0.9');
        expect(res.headers.get('location')).toBeNull();
    });

    it('sends a prefixed page on the Korean build to the unprefixed one, query and all', () => {
        expect(target(call(korean, '/ko/flights?from=ICN'))).toBe('/flights?from=ICN');
        expect(target(call(korean, '/ko'))).toBe('/');
    });

    it('sends no hreflang Link header on either build: the page prints the right set itself', () => {
        expect(call(korean, '/flights').headers.get('link')).toBeNull();
        expect(call(shared, '/flights').headers.get('link')).toBeNull();
        expect(call(shared, '/ja/flights').headers.get('link')).toBeNull();
    });

    it('leaves CheapestGo as it was: languages under a prefix, English at the root', () => {
        expect(linkRoutingFor(undefined).localePrefix).toBe('as-needed');
        expect(call(unlocked, '/ja/flights').headers.get('location')).toBeNull();
        expect(call(unlocked, '/flights').headers.get('location')).toBeNull();
    });
});
