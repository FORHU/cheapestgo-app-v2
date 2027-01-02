/**
 * Which brand is shown, what it is called, and what it looks like.
 *
 * Every surface that names the brand reads it from here. Written out by hand in each, none
 * of them could follow a rename, and v1 learned what that costs: its admin sidebar shipped
 * "GeomeGo", one `e` short of the brand it was naming, and nothing caught it.
 *
 * Centralised so a rename is one edit, and so the legacy-name mapping below exists in
 * exactly one place.
 */

/**
 * Brand names that have changed, mapped to what they are called now.
 *
 * The Korean brand was GeomeeGo until the 2026-09 rebrand to AirangGo. This mapping is
 * what lets the UI show the new name before the Korean instance is redeployed — that
 * process is still started with `NEXT_PUBLIC_BRAND_NAME=GeomeeGo`, and will be until it
 * is rebuilt with the new value. Remove an entry only once no running deployment can
 * still be serving it.
 */
const RENAMED_BRANDS: Record<string, string> = {
    GeomeeGo: 'AirangGo',
};

/** The brand's current name, whatever historical name the process was started with. */
export function canonicalBrandName(brandName?: string | null): string {
    const raw = (brandName ?? '').trim() || 'CheapestGo';
    return RENAMED_BRANDS[raw] ?? raw;
}

/**
 * The brand this build was made for.
 *
 * Not "the brand being shown": a deployment with the brand preview on (below) can show the other
 * one, so anything that prints the brand reads `getBrandName()` on the server or `useBrandName()`
 * in the browser. This is the answer they fall back to, and the only answer on production.
 */
export const DEPLOYMENT_BRAND_NAME = canonicalBrandName(process.env.NEXT_PUBLIC_BRAND_NAME);

/**
 * ── Brand preview ──────────────────────────────────────────────────────────────────────────
 *
 * ADR-0005 builds one deployment per brand and rejects switching on the request, because a
 * runtime brand makes every brand conditional a runtime branch and ties the two brands'
 * rollbacks together. That reasoning is about production, and it stands: with the preview off
 * (the default) nothing below changes the brand.
 *
 * An unfinished v2 is not production. It is deployed so the work can be looked at, and looking
 * at both brands from one deployment — rather than standing up a second build for each branch —
 * is what the preview is for. It is off unless the deployment sets `BRAND_PREVIEW=1`, or the
 * process is a local dev server, so a production build cannot be switched by a link.
 *
 * The preview is display-only. It changes what the storefront says and shows; api-v2 still
 * attributes a booking to the brand it was itself started with.
 */

/** The brands a preview may switch between. An allowlist, not a free string: the value is
 *  printed into titles, copy and the privacy policy. */
const PREVIEW_BRANDS = ['CheapestGo', 'AirangGo'] as const;
export type PreviewBrand = (typeof PREVIEW_BRANDS)[number];

/** The cookie that remembers a visitor's choice. Set by the middleware, read on the server. */
export const BRAND_PREVIEW_COOKIE = 'brand_preview';
/** `?brand_preview=airanggo` picks a brand; `?brand_preview=default` clears the choice. A name
 *  of its own rather than `brand`, which reads as a hotel-chain filter. */
export const BRAND_PREVIEW_PARAM = 'brand_preview';
export const BRAND_PREVIEW_RESET = 'default';

/** Whether this process lets a visitor choose the brand. */
export function brandPreviewEnabled(
    env: { BRAND_PREVIEW?: string; NODE_ENV?: string } = {
        BRAND_PREVIEW: process.env.BRAND_PREVIEW,
        NODE_ENV:      process.env.NODE_ENV,
    },
): boolean {
    // Spelled out rather than "any non-empty value": "0" and "false" are truthy strings.
    const flag = (env.BRAND_PREVIEW ?? '').trim().toLowerCase();
    return flag === '1' || flag === 'true' || env.NODE_ENV === 'development';
}

/** A brand a visitor asked for, if it is one the preview offers. */
export function parsePreviewBrand(value?: string | null): PreviewBrand | null {
    const raw = (value ?? '').trim();
    if (!raw) return null;
    const wanted = raw.toLowerCase();
    // A renamed brand is asked for by its old name too, case-insensitively as a link would be.
    const renamed = Object.entries(RENAMED_BRANDS).find(([old]) => old.toLowerCase() === wanted)?.[1];
    const target = (renamed ?? raw).toLowerCase();
    return PREVIEW_BRANDS.find((brand) => brand.toLowerCase() === target) ?? null;
}

/** Each brand's own domains, geomeego.com included until DNS moves (ADR-0005 amendment). */
const BRAND_DOMAINS: Record<PreviewBrand, readonly string[]> = {
    CheapestGo: ['cheapestgo.com'],
    AirangGo:   ['airanggo.com', 'geomeego.com'],
};

/**
 * The brand whose domain `host` is on — `airanggo.com`, `v2.airanggo.com:3000`.
 *
 * Whole-label matches only. A host that merely contains a brand's name — a Vercel project called
 * `cheapestgo-app-v2` — says nothing, or it would override a build made for the other brand.
 */
export function brandFromHost(host?: string | null): PreviewBrand | null {
    const name = (host ?? '').trim().toLowerCase().replace(/:\d+$/, '');
    if (!name) return null;
    for (const brand of PREVIEW_BRANDS) {
        if (BRAND_DOMAINS[brand].some((domain) => name === domain || name.endsWith(`.${domain}`))) {
            return brand;
        }
    }
    return null;
}

/**
 * The brand to show: what the visitor picked, then what the host implies, then what the build is.
 * With the preview off it is the build's brand, whatever the cookie and host say.
 */
export function resolveBrandName(input: {
    deployment?: string | null;
    enabled:     boolean;
    cookie?:     string | null;
    host?:       string | null;
}): string {
    const own = canonicalBrandName(input.deployment);
    if (!input.enabled) return own;
    return parsePreviewBrand(input.cookie) ?? brandFromHost(input.host) ?? own;
}

/**
 * A wordmark drawn as artwork rather than set in type: one file for each ground, `light` drawn
 * for a light background (dark ink) and `dark` for a dark one (light ink), as `SHOPRO_WORDMARK`
 * is.
 *
 * The two are cut to one canvas, so each letter falls in the same place in both files: switching
 * the theme swaps the colours without moving or resizing the logo. The source drawings did not
 * agree — the light-ink one sat 4px right and 8px lower, with a glow reaching further down — so
 * the canvas is the union of the two, and the dark-ink file carries a little empty space under
 * its swoosh where the other has glow.
 */
export interface BrandArt {
    light:  string;
    dark:   string;
    /** The files' own size, for the aspect ratio. */
    width:  number;
    height: number;
}

/** See `BrandProfile.accent`. */
export type BrandAccent = 'blue' | 'shopro';

/**
 * What a brand looks like outside the page's own markup: its origin, tab icon and share logo.
 *
 * The share logo is the wordmark on a light ground — Open Graph cards and link previews are
 * drawn on white, so the dark-background variants v1 also ships (`AirangGo.png`, whose "Airang"
 * is white) would show only "Go".
 */
export interface BrandProfile {
    /** The brand's own site, for structured data. */
    origin:  string;
    /** Tab and home-screen icon. */
    favicon: string;
    /** The wordmark for a share card. */
    logo:    string;
    /** The square mark structured data names as the logo. */
    icon:    string;
    /**
     * Whether the chrome offers a language and currency to pick from.
     *
     * A brand serving one audience in one currency spends two controls in its header saying
     * so, and every visitor it has already agrees with both. AirangGo is Korean, priced in
     * won, and its header read "KR" and "KRW" to people who are in Korea paying in won.
     *
     * This hides the controls, and deliberately nothing else. The app still routes all four
     * locales and `/en`, `/ja` and `/zh` still answer on this brand's domain — a visitor who
     * wants English can still be sent an English link, and a search engine still sees the
     * alternates. What goes is the invitation to choose, not the choice.
     *
     * Turn it back on here, in one place, if the brand ever sells outside Korea.
     */
    offersLocaleAndCurrency: boolean;
    /**
     * Whether the brand is a SHOPRO service. SHOPRO, a Korean platform, links its users to
     * AirangGo, and they should see that they are still with SHOPRO when they arrive. So the
     * header reads "AirangGo by SHOPRO" and the footer says it is a SHOPRO service
     * (`shared/config/shopro.ts` has the logo and the link).
     */
    shoproService: boolean;
    /**
     * The colour of the brand's buttons, menus and accents. `blue` is the site's own; `shopro` is
     * SHOPRO's purple, which AirangGo wears so that a SHOPRO member arriving from its Travel menu
     * does not feel sent to another platform. The values are in `app/brand-shopro.css`.
     */
    accent: BrandAccent;
    /**
     * The country code a checkout's phone box starts on: where most of the brand's customers
     * are. CheapestGo's are mostly in the Philippines, AirangGo's in Korea. The customer can
     * pick another, and a number that carries its own code keeps it.
     */
    defaultDialCode: string;
    /**
     * The wordmark, as artwork. Every place the page's chrome names the brand — the landing and
     * app headers, the footer, the sign-in screens, the travel documents, the back office — shows
     * it (`BrandLogo`).
     *
     * It replaced a name set in type, with its trailing "Go" picked out in the accent colour.
     * Both brands' logos are drawn to the same scale and cut to the same 312px-high canvas, so
     * one rule sizes either (`LogoWordmark`'s `ART_FILL_CLASS`): a new brand's art should be
     * cut the same way.
     */
    wordmark: BrandArt;
}

/** CheapestGo's logo: the paper-plane lockup, navy "Cheapest" and blue "Go" on a light ground. */
const CHEAPESTGO_WORDMARK: BrandArt = {
    light:  '/images/brand/cheapestgo-wordmark-light.png',
    dark:   '/images/brand/cheapestgo-wordmark-dark.png',
    width:  1722,
    height: 312,
};

/** AirangGo's logo: the paper-plane lockup, navy "Airang" and blue "Go" on a light ground. */
const AIRANGGO_WORDMARK: BrandArt = {
    light:  '/images/brand/airanggo-wordmark-light.png',
    dark:   '/images/brand/airanggo-wordmark-dark.png',
    width:  1402,
    height: 312,
};

const CHEAPESTGO_PROFILE: BrandProfile = {
    origin:  'https://cheapestgo.com',
    favicon: '/Fav_Icon_Light.png',
    logo:    CHEAPESTGO_WORDMARK.light,
    icon:    '/icon-192.png',
    offersLocaleAndCurrency: true,
    shoproService: false,
    accent: 'blue',
    defaultDialCode: '+63',
    wordmark: CHEAPESTGO_WORDMARK,
};

const AIRANGGO_PROFILE: BrandProfile = {
    origin:  'https://airanggo.com',
    favicon: '/Airang_Fav.png',
    logo:    AIRANGGO_WORDMARK.light,
    icon:    '/Airang_Fav.png',
    offersLocaleAndCurrency: false,
    shoproService: true,
    accent: 'shopro',
    defaultDialCode: '+82',
    wordmark: AIRANGGO_WORDMARK,
};

/** A brand with no art of its own gets CheapestGo's, as every brand did before this existed. */
export function brandProfile(brandName?: string | null): BrandProfile {
    return canonicalBrandName(brandName) === 'AirangGo' ? AIRANGGO_PROFILE : CHEAPESTGO_PROFILE;
}
