import { getTranslations } from 'next-intl/server';
import { LandingHeader } from '@/features/landing/components/landing-header';
import { HeroBackdrop } from '@/features/landing/journey/HeroBackdrop';
import { DarkChrome } from '@/shared/components/DarkChrome';
import { BRAND } from '@/shared/lib/palette';
import { StepSearch } from './step-search';
import { SeoGuide } from '@/features/seo/components/seo-guide';

/**
 * The flights and hotels landing pages (/flights, and /search before a search is run).
 *
 * They wear the landing page's look, because a visitor reaches them from it and from its links:
 * the same dark canvas, the same dimmed wing photo held behind the page, and the same header.
 * They had the app's themed header over a flat dark page, so the first click off the homepage
 * looked like another site.
 *
 * `data-solid-header` gives the landing header a ground here (globals.css). On the landing page
 * nothing scrolls under it; here the copy does.
 */
export async function SearchEntry({ mode }: { mode: 'stays' | 'flights' }) {
    const t = await getTranslations('seo');
    return (
        <div data-solid-header="" className="relative isolate min-h-screen text-white" style={{ background: BRAND.canvas }}>
            <DarkChrome />
            <div aria-hidden className="pointer-events-none fixed inset-0 z-0">
                <HeroBackdrop />
            </div>
            <LandingHeader />
            <main className="relative z-[1] mx-auto max-w-5xl px-6 pt-28 pb-12 sm:pt-36 sm:pb-20">
                <h1 className="text-3xl font-bold tracking-tight sm:text-5xl">{t(mode + 'Title')}</h1>
                <p className="mt-3 max-w-2xl text-slate-300">{t(mode + 'Description')}</p>
                <div className="mt-8" data-stacked=""><StepSearch mode={mode} /></div>
            </main>
            {/* What the page is for, in words a crawler can read: see SeoGuide. */}
            <div className="relative z-[1]">
                <SeoGuide topic={mode} />
            </div>
        </div>
    );
}
