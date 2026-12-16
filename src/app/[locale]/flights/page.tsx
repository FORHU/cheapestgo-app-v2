import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { hreflangAlternates } from '@/shared/lib/seo';
import { SearchEntry } from '@/features/search/components/search-entry';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getTranslations('seo');
    return { title: t('flightsTitle'), description: t('flightsDescription'), alternates: await hreflangAlternates('/flights') };
}
export default function Page() {
    return <SearchEntry mode="flights" />;
}
