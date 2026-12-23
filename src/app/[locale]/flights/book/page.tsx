import { redirect } from '@/i18n/navigation';
import type { Locale } from '@/i18n/routing';

export default async function FlightBookPage({ params, searchParams }: {
    params: Promise<{ locale: Locale }>;
    searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
    const [{ locale }, query] = await Promise.all([params, searchParams]);
    const offerId = Array.isArray(query.offerId) ? query.offerId[0] : query.offerId;
    redirect({ locale, href: offerId ? { pathname: '/checkout', query } : '/' });
}
