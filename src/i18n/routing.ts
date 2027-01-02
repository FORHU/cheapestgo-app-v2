import { defineRouting } from 'next-intl/routing';

const LOCALES = ['en', 'ko', 'ja', 'zh'] as const;
const DEFAULT_LOCALE = 'en';

/**
 * The locale lives in the URL, not in a cookie - see ADR-0015 in cheapest-go-app.
 *
 * `zh` is the BCP-47 language subtag for Chinese. `cn` is the ISO-3166 country
 * code for China and is not a language; next-intl, hreflang and Accept-Language
 * all expect the former.
 *
 * `as-needed` keeps English unprefixed, so existing `/property/123` links stay
 * valid and only ko/ja/zh gain a prefix.
 *
 * `alternateLinks: false`: next-intl would otherwise send an HTTP `Link` header listing every
 * language at a prefix of whichever host was asked — `airanggo.com/...` as the English page,
 * `airanggo.com/ko/...` as the Korean one, `cheapestgo.com/ko/...` as Korean too. None of that
 * is where the languages live (ADR-0037), and it contradicted the `hreflang` set each page
 * already prints in its HTML (`src/shared/lib/seo.ts`). Google reads both, and a set that
 * disagrees with itself is one it is free to ignore. The HTML set is the only one now.
 */
export const routing = defineRouting({
    locales:        LOCALES,
    defaultLocale:  DEFAULT_LOCALE,
    localePrefix:   'as-needed',
    alternateLinks: false,
});

export type Locale = (typeof routing.locales)[number];

export function isLocale(value: string): value is Locale {
    return (routing.locales as readonly string[]).includes(value);
}

/**
 * The language this build is locked to when it is not the default one — `ko` on AirangGo — or null.
 *
 * Such a build serves that language at the root, unprefixed: that is the address its canonical
 * tags and sitemap name (`src/shared/lib/seo.ts`). Read from `NEXT_PUBLIC_LOCALE`, which is inlined
 * at build time, so the server and the browser agree on it.
 *
 * It also serves English, to a visitor who picks it from the language menu, at the same addresses:
 * see `LANGUAGE_COOKIE`.
 *
 * A build locked to the default language (`en`) needs nothing: English is unprefixed already.
 */
export function prefixlessLocaleFor(locked: string | undefined): Locale | null {
    const value = (locked ?? '').trim();
    return isLocale(value) && value !== DEFAULT_LOCALE ? value : null;
}

export const prefixlessLocale = prefixlessLocaleFor(process.env.NEXT_PUBLIC_LOCALE);

/**
 * Where a prefixless build (AirangGo) remembers the language a visitor picked, for a year.
 *
 * A cookie there, not a prefix. Each page keeps the one address Google and every old link have for
 * it, a crawler — which holds no cookie — always gets Korean, and a sign-in, a payment or an email
 * that comes back to an unprefixed address comes back in the visitor's language.
 *
 * Not next-intl's own `NEXT_LOCALE`: its middleware wrote `en` into that one for every Korean
 * browser that visited while the build was Korean only, so reading it would show those visitors
 * English they never asked for.
 */
export const LANGUAGE_COOKIE = 'site_language';
const LANGUAGE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

/**
 * The language a prefixless build serves for what that cookie holds: English if it was picked, and
 * the build's own for anything else. What the browser asks for (`Accept-Language`) never counts:
 * AirangGo opens in Korean for everyone, until they say otherwise.
 */
export function prefixlessLanguage(own: Locale, picked: string | undefined): Locale {
    return picked === DEFAULT_LOCALE ? DEFAULT_LOCALE : own;
}

/**
 * The routing that links and the locale middleware follow.
 *
 * The same as `routing`, except on a prefixless build, where nothing carries a prefix. next-intl's
 * `Link` built every AirangGo link as `/ko/flights`, because Korean is not the default language,
 * while every page there names `/flights` as its canonical and the sitemap lists only `/flights`.
 * Google was handed one address by the links and another by the page, on every page of the site.
 * `never` makes the links agree with the page, and makes the locale middleware send a prefixed
 * address on to the unprefixed one.
 *
 * Locale detection is off there too: next-intl's would follow the browser's language. The
 * middleware reads the visitor's own pick instead and passes it here as `language`, which with
 * detection off is the language every page is served in.
 */
export function linkRoutingFor(locked: string | undefined, language?: Locale) {
    const own = prefixlessLocaleFor(locked);
    return defineRouting({
        locales:         LOCALES,
        defaultLocale:   own ? language ?? own : DEFAULT_LOCALE,
        localePrefix:    own ? 'never' : 'as-needed',
        localeDetection: !own,
        localeCookie:    own ? { name: LANGUAGE_COOKIE, maxAge: LANGUAGE_COOKIE_MAX_AGE } : true,
        alternateLinks:  false,
    });
}

export const linkRouting = linkRoutingFor(process.env.NEXT_PUBLIC_LOCALE);
