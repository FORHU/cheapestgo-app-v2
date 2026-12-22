/**
 * SHOPRO, the Korean platform AirangGo is a service of (`shoproService` in `shared/lib/brand.ts`).
 * AirangGo's header reads "AirangGo by SHOPRO" and its footer says AirangGo is a SHOPRO service.
 */

/**
 * SHOPRO's own site, where the SHOPRO mark in AirangGo's header links to (in the same tab).
 *
 * From SHOPRO's production integration guide for AirangGo (2026-12), which names it as SHOPRO's
 * production site. Don't use `shopro.example` from SHOPRO's design draft: it is a placeholder.
 */
export const SHOPRO_URL: string = 'https://shopro.co.kr';

/**
 * The SHOPRO wordmark without its tagline, one file for each ground: `light` is drawn for a
 * light background (dark ink), `dark` for a dark one (light ink).
 *
 * Taken from the logo in SHOPRO's design draft (`SHOPRO-mobile-web-preview`). There it is one
 * file that changes colour with the browser's own light/dark preference, which is not what this
 * site's theme follows (the `dark` class on <html>), so it is split in two here. The tagline
 * ("AI로 소상공인 수입 UP!") is cut because it is unreadable at header size.
 */
export const SHOPRO_WORDMARK = {
    light: '/images/shopro/shopro-wordmark-light.svg',
    dark:  '/images/shopro/shopro-wordmark-dark.svg',
    /** The files' own size, for the aspect ratio. */
    width:  1582,
    height: 395,
} as const;
