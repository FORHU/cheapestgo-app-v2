import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { DestinationView } from '@/features/destinations/components/destination-view';
import { hreflangAlternates } from '@/shared/lib/seo';
import { SeoDestination } from '@/features/seo/components/seo-guide';
import { destinationName } from '@/shared/lib/destinations';

/** `hong-kong` in the URL, "Hong Kong" in the tab title. */
const titleCase = (slug: string) =>
    slug.split('-').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');

/**
 * A server route file, so the page can name the URL it is actually served at — prefix
 * included. Without it the Japanese and Chinese copies both claim to be the English page.
 */
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
    const { slug } = await params;
    const [t, tAll] = await Promise.all([getTranslations('destinations'), getTranslations()]);
    // In the page's language — 보라카이 on AirangGo — which is what a traveller searches for.
    const place = destinationName(tAll, slug, titleCase(slug));
    return {
        title:      t('metaTitle', { place }),
        description: t('metaDescription', { place }),
        alternates: await hreflangAlternates(`/destinations/${slug}`),
    };
}

export default async function DestinationPage({ params }: { params: Promise<{ slug: string }> }) {
    // The hotel list loads in the browser, so without this the server HTML for a destination
    // held its name and nothing else. SeoDestination is the part a crawler reads.
    const { slug } = await params;
    return (
        <>
            <DestinationView params={params} />
            <SeoDestination slug={slug} />
        </>
    );
}
