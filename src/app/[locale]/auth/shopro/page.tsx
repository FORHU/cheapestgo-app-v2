import type { Metadata } from 'next';
import { Suspense } from 'react';
import { getTranslations } from 'next-intl/server';
import { ShoproFirstVisit } from '@/features/shopro/components/shopro-first-visit';

/**
 * Where api-v2 sends a SHOPRO member the first time they arrive at AirangGo, to say which
 * AirangGo account is theirs. Rendered per request for the same nonce-CSP reason as /login.
 */
export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getTranslations('auth.shopro');
    return { title: t('firstVisitTitle'), robots: { index: false, follow: false } };
}

export default function ShoproFirstVisitPage() {
    return (
        <Suspense>
            <ShoproFirstVisit />
        </Suspense>
    );
}
