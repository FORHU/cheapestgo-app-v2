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
 * Such a build serves its one language at the root, unprefixed: that is the address its canonical
 * tags and sitemap name (`src/shared/lib/seo.ts`). Read from `NEXT_PUBLIC_LOCALE`, which is inlined
 * at build time, so the server and the browser agree on it.
 *
 * A build locked to the default language (`en`) needs nothing: English is unprefixed already.
 */
export function prefixlessLocaleFor(locked: string | undefined): Locale | null {
    const value = (locked ?? '').trim();
    return isLocale(value) && value !== DEFAULT_LOCALE ? value : null;
}

export const prefixlessLocale = prefixlessLocaleFor(process.env.NEXT_PUBLIC_LOCALE);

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
 * Locale detection is off there too: the build speaks one language whatever the browser or a
 * cookie asks for, and detecting one would only send a Korean browser back to `/ko`.
 */
export function linkRoutingFor(locked: string | undefined) {
    const prefixless = prefixlessLocaleFor(locked) !== null;
    return defineRouting({
        locales:         LOCALES,
        defaultLocale:   DEFAULT_LOCALE,
        localePrefix:    prefixless ? 'never' : 'as-needed',
        localeDetection: !prefixless,
        alternateLinks:  false,
    });
}

export const linkRouting = linkRoutingFor(process.env.NEXT_PUBLIC_LOCALE);
