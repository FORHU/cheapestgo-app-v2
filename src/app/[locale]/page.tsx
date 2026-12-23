export const revalidate = 300;

import type { Metadata } from 'next';
import type { CSSProperties } from 'react';
import { brandProfile } from '@/shared/lib/brand';
import { getBrandName } from '@/shared/lib/brand.server';
import { BRAND } from '@/shared/lib/palette';
import { hreflangAlternates } from '@/shared/lib/seo';

/**
 * The homepage names itself, per locale.
 *
 * Without this every language declared no canonical at all and the root layout could not
 * supply one — a canonical set there would name `/` for every page beneath it, so each
 * page carries its own.
 */
export async function generateMetadata(): Promise<Metadata> {
    // Without these the landing page falls through to the root layout's default, which is one
    // fixed English string — the only page in the app whose tab title never changed language.
    const t = await getTranslations('seo');
    return {
        title:       t('homeTitle'),
        description: t('homeDescription'),
        alternates:  await hreflangAlternates('/'),
    };
}
import { getTranslations } from 'next-intl/server';
import { LandingHeader } from '@/features/landing/components/landing-header';
import { LandingFooter } from '@/features/landing/components/landing-footer';
import { TravelpayoutsDrive } from '@/features/partners/components/travelpayouts-drive';
import { JourneySection } from '@/features/landing/journey/journey-section';
import { SeoGuide, jsonLd } from '@/features/seo/components/seo-guide';

/**
 * The landing page runs on its own dark canvas and its own type stack, so it
 * overrides the two font vars `globals.css` binds to Plus Jakarta Sans on
 * `<body>` rather than changing them app-wide.
 *
 * The canvas is v1's: slate-900 falling to obsidian (`shared/lib/palette.ts`).
 * It shows wherever the video has not painted — before it loads, or if it fails.
 */
const CANVAS: CSSProperties = {
    background: BRAND.canvas,
    '--font-sans': "var(--font-open-sans), 'Open Sans', sans-serif",
    '--font-display': "var(--font-open-sans), 'Open Sans', sans-serif",
} as CSSProperties;

/**
 * Under the text and the footer: clear at the top, where the last stage's photograph is, then
 * the canvas's slate-to-obsidian blue at 80–88%, which keeps body text readable over any photo
 * while the photo still shows through.
 */
const BOTTOM_GROUND = 'linear-gradient(to bottom, rgba(11,18,34,0) 0, rgba(11,18,34,0.8) 240px, rgba(2,6,23,0.88) 100%)';

export default async function HomePage() {
    // Nothing here touches the network. The two calls the Journey needs live in
    // `JourneySection`, below, so neither this page nor the build waits on the API.
    const [t, brand] = await Promise.all([
        getTranslations('seo'),
        getBrandName(),
    ]);

    // The organisation the page declares is the brand being shown, at its own address. A literal
    // cheapestgo.com here told search engines that AirangGo's homepage was CheapestGo's.
    const profile = brandProfile(brand);
    const organizationJsonLd = {
        '@context': 'https://schema.org',
        '@type': 'Organization',
        name: brand,
        url: profile.origin,
        logo: `${profile.origin}${profile.icon}`,
        sameAs: [],
        description: t('orgDescription'),
    };
    // Names the site itself, so a search engine can show the brand rather than the bare domain.
    const websiteJsonLd = {
        '@context': 'https://schema.org',
        '@type': 'WebSite',
        name: brand,
        url: profile.origin,
        description: t('homeDescription'),
    };

    return (
        // `reach-nav-gutter` (globals.css) swaps the layout's mobile bottom-nav gutter for one
        // this page paints itself; otherwise that strip shows the app background as a pale band
        // under the dark footer. It was `-mb-24 pb-24`, 96px, which left the support button's
        // share of the gutter (`--fab-clear`) uncovered.
        <main
            className="reach-nav-gutter relative flex min-h-screen w-full flex-col font-sans text-[#f8fafc]"
            style={CANVAS}
        >
            {/* Plain <script> tags, as Next's own JSON-LD guide uses: an inline next/script is
                placed by the client runtime, so the data was not reliably in the HTML a crawler
                reads first. */}
            <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(organizationJsonLd) }} />
            <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(websiteJsonLd) }} />
            {/* Site verification for Travelpayouts. Here only: see travelpayouts-drive.tsx. */}
            <TravelpayoutsDrive />

            <LandingHeader />

            {/* The Journey stands where the looping backdrop video used to: it paints the
                fixed world behind the page and reserves the scroll distance the journey
                needs. */}
            <JourneySection />

            {/* One ground for the text and the footer: the Journey's last photograph carries on
                behind them, faded in and dimmed to the canvas's own blue, so nothing reads as a
                separate block. The text sat on a solid canvas of its own and started on a hard
                edge under the photo, while the footer below it was clear and showed the photo
                again. */}
            <div
                className="relative z-[1] mt-auto max-sm:[content-visibility:auto] max-sm:[contain-intrinsic-size:auto_420px]"
                style={{ background: BOTTOM_GROUND }}
            >
                {/* What the site is, in text a crawler reads: the Journey above is almost all
                    motion and search controls. It rises with the footer under the last stage,
                    which useFooterClearance already makes room for. */}
                <SeoGuide topic="home" />
                <LandingFooter />
            </div>
        </main>
    );
}
