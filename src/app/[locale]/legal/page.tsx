import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { Header } from '@/shared/components/header';
import { hreflangAlternates } from '@/shared/lib/seo';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getTranslations('seo');
    return { title: t('legalTitle'), description: t('legalDescription'), alternates: await hreflangAlternates('/legal') };
}

export default async function LegalIndex() {
    const [seo, policy] = await Promise.all([getTranslations('seo'), getTranslations('legal')]);
    return (
        <>
            <Header />
            <main className="mx-auto max-w-3xl px-6 py-12">
                <h1 className="text-3xl font-bold tracking-tight">{seo('legalTitle')}</h1>
                <ul className="mt-8 divide-y divide-slate-200 dark:divide-slate-700">
                    {Object.entries({ terms: 'termsOfService', privacy: 'privacyPolicy', refund: 'refundPolicy', cookies: 'cookiePolicy' }).map(([path, key]) => (
                        <li key={path}><Link href={'/' + path} className="block rounded py-5 hover:underline">
                            <h2 className="text-lg font-semibold">{policy(key + '.title')}</h2>
                            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{policy(key + '.description')}</p>
                        </Link></li>
                    ))}
                </ul>
            </main>
        </>
    );
}
