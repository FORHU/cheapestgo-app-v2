import React from 'react';
import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import { getLocale, getTranslations } from 'next-intl/server';
import { ClientMonitoring } from './client-monitoring';
import './globals.css';
import './brand-shopro.css';
import { Providers } from '@/shared/components/providers';
import { AuthListener } from '@/shared/auth/AuthListener';
import { ExchangeRateListener } from '@/shared/components/ExchangeRateListener';
import { brandProfile, brandPreviewEnabled } from '@/shared/lib/brand';
import { getBrandName } from '@/shared/lib/brand.server';
import { BrandProvider } from '@/shared/components/BrandProvider';
import { BrandPreviewSwitcher } from '@/shared/components/BrandPreviewSwitcher';
import PWAServiceWorkerRegistrar from '@/shared/components/pwa/PWAServiceWorkerRegistrar';
import { THEME_SCRIPT } from '@/shared/lib/themeScript';
import { ogLocale } from '@/shared/lib/seo';

// Plus Jakarta Sans is the app-wide typeface: one variable family covering the
// 400–800 range, carrying both body and display weights (see globals.css, which
// binds --font-sans and --font-display to it). JetBrains Mono stays reserved for
// prices, times and durations so numeric columns keep their tabular alignment.
//
// Served from ./fonts rather than next/font/google: that loader fetches the family's CSS
// from fonts.googleapis.com *during the build*, so a Google rate-limit on the runner's
// egress IP fails the Docker build outright — `TypeError: Cannot read properties of null
// (reading '1')` at google/loader.js, which is the loader regexing a response that never
// arrived. It took both production brands and dev down on 2026-12-15 with no code change.
// These are the same files Google would have served: the latin subset of each variable
// family, upright and italic, from the css2 API. Refresh them with tools/fetch-fonts.mjs.
const plusJakartaSans = localFont({
    src: [
        { path: './fonts/PlusJakartaSans.woff2',        style: 'normal' },
        { path: './fonts/PlusJakartaSans-Italic.woff2', style: 'italic' },
    ],
    weight: '200 800',
    variable: '--font-plus-jakarta',
    display: 'swap',
    // What the text is laid out in until the file lands. Named explicitly because
    // next/font can no longer read the family's own metrics from Google to build one.
    fallback: ['system-ui', 'Segoe UI', 'Roboto', 'Helvetica Neue', 'Arial', 'sans-serif'],
});
const jetbrainsMono = localFont({
    src: [
        { path: './fonts/JetBrainsMono.woff2',        style: 'normal' },
        { path: './fonts/JetBrainsMono-Italic.woff2', style: 'italic' },
    ],
    weight: '100 800',
    variable: '--font-mono',
    preload: false,
    display: 'optional',
    fallback: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'Consolas', 'monospace'],
});
// 300–700 as one variable file, which covers the 500/600/700 this is used at.
const fredoka = localFont({
    src: './fonts/Fredoka.woff2',
    weight: '300 700',
    variable: '--font-fredoka',
    preload: false,
    display: 'swap',
    fallback: ['system-ui', 'Segoe UI', 'Roboto', 'sans-serif'],
});

// The landing page is the only surface on Open Sans — it rebinds --font-sans and
// --font-display to this variable on its own root (see src/app/page.tsx).
const openSans = localFont({
    src: [
        { path: './fonts/OpenSans.woff2',        style: 'normal' },
        { path: './fonts/OpenSans-Italic.woff2', style: 'italic' },
    ],
    weight: '300 800',
    variable: '--font-open-sans',
    preload: false,
    display: 'optional',
    fallback: ['system-ui', 'Segoe UI', 'Roboto', 'Helvetica Neue', 'Arial', 'sans-serif'],
});

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://cheapestgo.com';

// `cover`: the page runs edge to edge — under a notch, the iPhone's home indicator and Android's
// gesture bar — and the `env(safe-area-inset-*)` paddings around the app keep content out of
// them. Without it those insets are 0 on iOS, and Chrome for Android keeps the page out of its
// gesture-bar area altogether; every one of those paddings was doing nothing.
export const viewport: Viewport = {
    width: 'device-width',
    initialScale: 1,
    viewportFit: 'cover',
};

// Every string below names the brand. Served from the Korean domain under a literal
// "CheapestGo" the tab title, the share card and the app name all name a company the
// visitor has never heard of — and a share card is the one surface a visitor sees
// before they ever reach the site.
//
// Per request rather than a constant: a deployment with the brand preview on shows
// whichever brand the visitor picked, and the tab title has to be that one.
//
// From the catalogue rather than written here, for the same reason in the other direction.
// These two sentences were English template literals, so a Korean page rendered a Korean
// `<title>` — `[locale]/page.tsx` sets that one — above an English `og:title` and an English
// `og:description`, and declared `og:locale` as `en_US`. AirangGo serves Korean and nothing
// else, so every link anyone shared of it previewed in a language the site does not use.
// `applyBrand` has already put the right brand through the copy by the time it arrives here.
export async function generateMetadata(): Promise<Metadata> {
    const [brand, locale, t] = await Promise.all([
        getBrandName(),
        getLocale(),
        getTranslations('seo'),
    ]);
    const { favicon } = brandProfile(brand);
    // In the order the title template puts them, so the share card and the tab agree.
    const tagline = `${t('homeTitle')} | ${brand}`;
    const description = t('homeDescription');

    return {
        metadataBase: new URL(SITE_URL),
        title: {
            default: tagline,
            template: `%s | ${brand}`,
        },
        description,
        icons: {
            icon: favicon,
            apple: favicon,
        },
        appleWebApp: {
            capable: true,
            statusBarStyle: 'black-translucent',
            title: brand,
        },
        openGraph: {
            title: tagline,
            description,
            url: SITE_URL,
            siteName: brand,
            // No `images` here on purpose — `app/opengraph-image.tsx` supplies it. An explicit
            // entry overrides that file, and the one that used to sit here pointed at
            // the brand logo while claiming 1200×630, which that file is not: it is 875×368.
            locale: ogLocale(locale),
            type: 'website',
        },
        twitter: {
            card: 'summary_large_image',
            title: tagline,
            description,
            // Twitter falls back to og:image, which opengraph-image.tsx serves.
        },
    };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
    // The locale for the first render's `lang` only. The translations are provided by
    // app/[locale]/layout.tsx, which a language switch renders again; this layout it does
    // not, so `HtmlLang` keeps `lang` current from there.
    const locale = await getLocale();
    const brand = await getBrandName();
    // What brand-shopro.css hangs on. Absent, not "blue", for the site's own colours.
    const { accent } = brandProfile(brand);

    return (
        <html lang={locale} data-accent={accent === 'shopro' ? accent : undefined} suppressHydrationWarning>
            <body className={`${plusJakartaSans.variable} ${jetbrainsMono.variable} ${fredoka.variable} ${openSans.variable} font-sans`}>
                <ClientMonitoring />
                {/* Puts the saved theme on <html> before the first paint.
                    ThemeProvider reads the class back rather than localStorage,
                    so this is what carries a dark-mode reader through a reload
                    without the page flashing light first. Blocking on purpose:
                    anything deferred paints after the flash it is meant to
                    prevent. Defaults to light, as the app always has. */}
                <script
                    dangerouslySetInnerHTML={{
                        __html: THEME_SCRIPT,
                    }}
                />
                <BrandProvider name={brand}>
                    <Providers>
                        <AuthListener />
                        <ExchangeRateListener />
                        {/* The two class hooks are for screens that own the whole
                            viewport and want none of this — the 100vh floor, the
                            nav inset. They cannot be dropped
                            here with a route test, because this is a server
                            component and one of them (the search page's map view
                            against its list view) is a matter of client state.
                            See `.map-immersive` in globals.css. */}
                        {/* Side insets: with `viewportFit: 'cover'` a phone on its side
                            draws the page under its notch, which these keep content out of. */}
                        <div className="app-shell relative min-h-screen w-full pl-[env(safe-area-inset-left,0px)] pr-[env(safe-area-inset-right,0px)] bg-alabaster dark:bg-obsidian text-slate-900 dark:text-white transition-colors">
                            {/* Room under the page for the bottom nav — 80px of
                                bar plus its safe-area inset, plus air. A flat
                                pb-24 came up short on a phone with a home
                                indicator even before the nav grew. */}
                            <div className="app-shell-main relative flex flex-col flex-1 pb-[calc(env(safe-area-inset-bottom,0px)+96px+var(--fab-clear,0px))] lg:pb-0">
                                {children}
                            </div>
                        </div>
                        <PWAServiceWorkerRegistrar />
                        {/* Only where the brand preview is on. On production the control is
                            never rendered, so there is nothing to find or to switch. */}
                        {brandPreviewEnabled() && <BrandPreviewSwitcher current={brand} />}
                    </Providers>
                </BrandProvider>
            </body>
        </html>
    );
}
