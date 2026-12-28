import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { LoungesView } from '@/features/referrals/components/lounges-view';
import { loungesPage } from '@/features/referrals/lib/lounges-page';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getTranslations('flights.lounges');
    return {
        title: t('title'),
        // One traveller's search, and LoungePair's prices may not be kept past 15 minutes.
        robots: { index: false, follow: false },
        alternates: { canonical: '/lounges' },
    };
}

/**
 * One airport's lounges: for a flight, opened from its card's "Compare lounges", or for a lounge
 * search of its own, from the Lounges tab (`loungesPage` reads which). Every address is a page: one
 * that names no airport asks for one. Not there at all where lounges are not shown (`layout.tsx`).
 */
export default async function LoungesPage({ searchParams }: {
    searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
    const search = new URLSearchParams();
    for (const [key, value] of Object.entries(await searchParams)) {
        if (typeof value === 'string') search.set(key, value);
    }
    return <LoungesView page={loungesPage(search.toString())} />;
}
