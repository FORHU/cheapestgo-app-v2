import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { LoungesView } from '@/features/referrals/components/lounges-view';
import { loungesTrip } from '@/features/referrals/lib/lounges-page';
import { loungesVisible } from '@/shared/lib/features';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getTranslations('flights.lounges');
    return {
        title: t('title'),
        // One traveller's search, as the flight results it comes from are.
        robots: { index: false, follow: false },
        alternates: { canonical: '/flights/lounges' },
    };
}

/**
 * One airport's lounges, for the flight search the address carries. Not there where lounges are not
 * shown, nor for an airport the trip does not leave from.
 */
export default async function LoungesPage({ searchParams }: {
    searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
    const search = new URLSearchParams();
    for (const [key, value] of Object.entries(await searchParams)) {
        if (typeof value === 'string') search.set(key, value);
    }
    const trip = loungesVisible() ? loungesTrip(search.toString()) : null;
    if (!trip) notFound();
    return <LoungesView trip={trip} />;
}
