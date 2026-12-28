import { permanentRedirect } from '@/i18n/navigation';
import type { Locale } from '@/i18n/routing';
import { LOUNGES_PATH } from '@/features/referrals/lib/lounges-page';

/**
 * Where the lounges page was until lounges became a service of their own (2026-12-23). Its links
 * are already out there, shared and in browsers' histories, so it forwards them for good to
 * `/lounges`, in the same language and with the same query: a flight search and an airport, which
 * the new page still reads as a flight's.
 */
export default async function OldLoungesPage({ params, searchParams }: {
    params: Promise<{ locale: string }>;
    searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
    const { locale } = await params;
    const query: Record<string, string | string[]> = {};
    for (const [key, value] of Object.entries(await searchParams)) {
        if (value !== undefined) query[key] = value;
    }
    permanentRedirect({ href: { pathname: LOUNGES_PATH, query }, locale: locale as Locale });
}
