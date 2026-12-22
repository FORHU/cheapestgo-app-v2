import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { hreflangAlternates } from '@/shared/lib/seo';
import { SearchEntry } from '@/features/search/components/search-entry';
import HotelResults from './hotel-results-client';

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };
function hasSearch(params: Awaited<Props['searchParams']>) {
    return Boolean(params.destination || params.hotelId || params.lat || params.placeId);
}

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
    const [params, t] = await Promise.all([searchParams, getTranslations('seo')]);
    return {
        title: t('staysTitle'), description: t('staysDescription'),
        alternates: await hreflangAlternates('/search'),
        robots: hasSearch(params) ? { index: false, follow: true } : { index: true, follow: true },
    };
}

export default async function Page({ searchParams }: Props) {
    return hasSearch(await searchParams) ? <HotelResults /> : <SearchEntry mode="stays" />;
}
