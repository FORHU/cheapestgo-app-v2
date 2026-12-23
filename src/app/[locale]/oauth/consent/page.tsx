import type { Metadata } from 'next';
import { Suspense } from 'react';
import { getTranslations } from 'next-intl/server';
import { ConsentView } from '@/features/oauth/components/consent-view';

/**
 * Where api-v2's `/oauth/authorize` sends someone the first time a partner asks for their
 * identity. It reads `client_id`, `client_name`, `scope` and `returnTo` from the query, and on
 * approval hands control straight back to api-v2.
 *
 * Rendered per request for the same reason the sign-in page is: on the staff host these pages
 * are served under a nonce CSP (ADR-0006) and a prerendered page carries no nonce, so every
 * script on it would be blocked.
 */
export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getTranslations('oauth');
    return {
        title: t('consentMetaTitle'),
        // A consent screen in a search index is a phishing template with our name on it.
        robots: { index: false, follow: false },
    };
}

export default function OAuthConsentPage() {
    // `useSearchParams` suspends, and without a boundary that bubbles to the route and forces
    // the whole page to bail out of static rendering with a build-time error.
    return (
        <Suspense>
            <ConsentView />
        </Suspense>
    );
}
