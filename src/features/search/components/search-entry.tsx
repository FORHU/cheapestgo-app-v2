import { getTranslations } from 'next-intl/server';
import { Header } from '@/shared/components/header';
import { StepSearch } from './step-search';
import { SeoGuide } from '@/features/seo/components/seo-guide';

export async function SearchEntry({ mode }: { mode: 'stays' | 'flights' }) {
    const t = await getTranslations('seo');
    return (
        <div className="min-h-screen bg-slate-950 text-white">
            <Header />
            <main className="mx-auto max-w-5xl px-6 py-12 sm:py-20">
                <h1 className="text-3xl font-bold tracking-tight sm:text-5xl">{t(mode + 'Title')}</h1>
                <p className="mt-3 max-w-2xl text-slate-300">{t(mode + 'Description')}</p>
                <div className="mt-8" data-stacked=""><StepSearch mode={mode} /></div>
            </main>
            {/* What the page is for, in words a crawler can read: see SeoGuide. */}
            <SeoGuide topic={mode} />
        </div>
    );
}
