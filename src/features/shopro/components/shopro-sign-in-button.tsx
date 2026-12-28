'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { env } from '@/shared/lib/env';
import { sameOriginTarget } from '@/shared/lib/return-target';
import { useBrandProfile } from '@/shared/components/BrandProvider';
import { SHOPRO_WORDMARK } from '@/shared/config/shopro';
import { shoproSignInVisible } from '@/shared/lib/features';

/**
 * "Continue with SHOPRO" on the sign-in and sign-up screens — AirangGo only.
 *
 * Shown for a brand that is a SHOPRO service (`shoproService`, true for AirangGo alone), so
 * CheapestGo never shows it, and only on a deployment that has switched SHOPRO sign-in on
 * (`NEXT_PUBLIC_SHOPRO_SIGN_IN`, see `shared/lib/features.ts`). api-v2 refuses the route on CheapestGo too; this is the half that
 * keeps the button from being offered at all.
 *
 * A plain link to api-v2's start route, which is the same route SHOPRO's own button opens. The
 * destination travels with it as `returnTo`, sanitised to this origin, as the Google button does.
 */
/**
 * True when this sign-in screen was opened to link SHOPRO to an AirangGo account the person
 * already had ("Sign in to my other account" in account settings, which comes back with
 * `connectShopro=1`). SHOPRO is not offered then: signing in with it would only open the
 * account SHOPRO made, which is the one they are leaving.
 */
export function isLinkingShopro(search: string): boolean {
    const query = new URLSearchParams(search);
    const back = query.get('returnTo') ?? query.get('redirect') ?? '';
    try {
        return new URL(back, 'https://x.invalid').searchParams.get('connectShopro') === '1';
    } catch {
        return false;
    }
}

export function ShoproSignInButton() {
    // Decided before any other hook, so a brand without SHOPRO renders nothing and needs nothing.
    // `shoproSignInVisible` is the deployment's switch: off until its API holds SHOPRO's
    // credentials, so no one is offered a button that leads to "not found".
    const { shoproService } = useBrandProfile();
    return shoproService && shoproSignInVisible() ? <ShoproLink /> : null;
}

function ShoproLink() {
    const t = useTranslations('auth.shopro');
    const [href, setHref] = useState(`${process.env.NEXT_PUBLIC_API_URL}/auth/shopro/start`);
    const [linking, setLinking] = useState(false);

    useEffect(() => {
        setLinking(isLinkingShopro(window.location.search));
        const query = new URLSearchParams(window.location.search);
        const back = sameOriginTarget(query.get('returnTo') ?? query.get('redirect'), window.location.origin);
        // Signing in to link SHOPRO should not start another SHOPRO sign-in on the way back.
        const suffix = back === '/' || back.startsWith('/auth/shopro') ? '' : `?returnTo=${encodeURIComponent(back)}`;
        setHref(`${env.NEXT_PUBLIC_API_URL}/auth/shopro/start${suffix}`);
    }, []);

    if (linking) {
        return (
            <p data-testid="shopro-linking-note"
               className="rounded-lg bg-blue-50 px-4 py-3 text-sm text-blue-800 dark:bg-blue-500/10 dark:text-blue-200">
                {t('linkingNote')}
            </p>
        );
    }

    const size = { width: SHOPRO_WORDMARK.width, height: SHOPRO_WORDMARK.height };
    return (
        <a
            href={href}
            data-testid="shopro-sign-in"
            className="w-full flex items-center justify-center gap-3 px-4 py-3 bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-lg hover:bg-slate-50 dark:hover:bg-white/10 transition-colors font-medium text-slate-700 dark:text-white"
        >
            {/* eslint-disable-next-line @next/next/no-img-element -- a small SVG, nothing for next/image to optimise */}
            <img src={SHOPRO_WORDMARK.light} alt="" aria-hidden {...size} className="block h-4 w-auto dark:hidden" />
            {/* eslint-disable-next-line @next/next/no-img-element -- a small SVG, nothing for next/image to optimise */}
            <img src={SHOPRO_WORDMARK.dark} alt="" aria-hidden {...size} className="hidden h-4 w-auto dark:block" />
            <span>{t('continue')}</span>
        </a>
    );
}
