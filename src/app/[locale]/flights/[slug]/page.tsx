import type { Metadata } from 'next';
import { redirect } from '@/i18n/navigation';
import type { Locale } from '@/i18n/routing';
import { resolveDepartureDate } from '@/features/landing/lib/links';
import { hreflangAlternates } from '@/shared/lib/seo';

/**
 * A route page names the URL it is served at, prefix included — otherwise the Japanese and
 * Chinese copies both claim to be the English one.
 */
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
    const { slug } = await params;
    return { alternates: await hreflangAlternates(`/flights/${slug}`) };
}

export default async function FlightSlugPage({ params }: { params: Promise<{ slug: string; locale: Locale }> }) {
    const { slug, locale } = await params;
    const match = /^([A-Z]{3})-([A-Z]{3})$/i.exec(slug);
    const query = match ? {
        origin: match[1].toUpperCase(), destination: match[2].toUpperCase(),
        depart: resolveDepartureDate(null).departure,
    } : undefined;
    redirect({ locale, href: { pathname: '/flights/search', query } });
}
