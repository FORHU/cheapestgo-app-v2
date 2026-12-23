import type { Metadata } from 'next';
import { cache } from 'react';
import type { HotelContent } from '@/features/hotels/types/property.types';
import { getTranslations } from 'next-intl/server';
import { PropertyView } from '@/features/hotels/components/property-view';
import { hreflangAlternates } from '@/shared/lib/seo';

/** Share the hotel's catalogue record between metadata and the first paint. Rates are date-specific. */
const getContent = cache(async (id: string): Promise<HotelContent | null> => {
    const base = process.env.NEXT_PUBLIC_API_URL;
    if (!base) return null;
    try {
        const res = await fetch(`${base}/hotels/property/${encodeURIComponent(id)}`, {
            signal: AbortSignal.timeout(4000),
            next:   { revalidate: 3600 },
        });
        if (!res.ok) return null;
        const body = await res.json() as { content?: HotelContent };
        return body.content?.name ? body.content : null;
    } catch {
        return null;
    }
});

/**
 * One indexable page per hotel, so this is where per-language indexing is won or lost: a
 * page can render in perfect Korean and still hand Google an English canonical, and a
 * canonical is one of the two things a search result is built from.
 *
 * The other is the title, which until now was the site-wide English default — every hotel
 * page in every language claimed the same one.
 */
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
    const { id } = await params;
    const [content, t] = await Promise.all([getContent(id), getTranslations('property')]);
    const name = content?.name;

    return {
        ...(name && {
            title:       name,
            description: t('metaDescription', { name }),
        }),
        alternates: await hreflangAlternates(`/property/${id}`),
    };
}

export default async function HotelPropertyPage({ params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;
    return <PropertyView key={id} initialContent={await getContent(id)} />;
}
