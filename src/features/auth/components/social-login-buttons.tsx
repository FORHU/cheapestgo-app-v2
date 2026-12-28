'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { env } from '@/shared/lib/env';
import { sameOriginTarget } from '@/shared/lib/return-target';
import { ShoproSignInButton } from '@/features/shopro/components/shopro-sign-in-button';

const GoogleIcon = () => (
    <svg viewBox="0 0 24 24" width="20" height="20">
        <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
        <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
        <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
        <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
    </svg>
);

interface Props { label: string; }

export function SocialLoginButtons({ label }: Props) {
    /*
     * Where the Google flow begins decides where it ends: api-v2 reads the Host header of
     * this request to know which origin to hand the session back to, and allowlists it
     * (`lib/auth/returnOrigin.ts`). On the staff host that has to be the staff host, or the
     * session is set on the storefront and the staff host is no further forward.
     *
     * `env.NEXT_PUBLIC_API_URL` answers that per host, which means it differs between the
     * server render and the browser. Rendering the difference straight into `href` would be a
     * hydration mismatch, so the first paint keeps the build-time value — what the server
     * sent — and the effect corrects it on mount. On every host but the staff one the two are
     * identical and nothing changes.
     */
    const t = useTranslations('auth.signIn');
    const [href, setHref] = useState(`${process.env.NEXT_PUBLIC_API_URL}/auth/google`);
    useEffect(() => {
        /*
         * The destination travels with the sign-in, or it is lost.
         *
         * The password form reads `returnTo` itself and goes back where it came from. This is
         * a plain link out to api-v2, so nothing here reads anything — and partner sign-in
         * broke exactly there: `/oauth/authorize` sent someone to /login?returnTo=…, they
         * clicked Google instead of typing a password, and the callback dropped them on the
         * home page with the partner still waiting. Same screen, same link, two different
         * endings depending on which button was pressed.
         *
         * api-v2 sanitises this again and only ever appends it to an origin from its own
         * allowlist, so a tampered value cannot send anyone off-site. Passing only a path is
         * what makes that possible.
         */
        const query = new URLSearchParams(window.location.search);
        const back = sameOriginTarget(query.get('returnTo') ?? query.get('redirect'), window.location.origin);
        const suffix = back === '/' ? '' : `?returnTo=${encodeURIComponent(back)}`;
        setHref(`${env.NEXT_PUBLIC_API_URL}/auth/google${suffix}`);
    }, []);

    return (
        <div className="space-y-3">
            {/* AirangGo only: renders nothing for a brand that is not a SHOPRO service. */}
            <ShoproSignInButton />
            <a
                href={href}
                className="w-full flex items-center justify-center gap-3 px-4 py-3 bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-lg hover:bg-slate-50 dark:hover:bg-white/10 transition-colors font-medium text-slate-700 dark:text-white"
            >
                <GoogleIcon />
                <span>{label}</span>
            </a>

            <div className="relative">
                <div className="absolute inset-0 flex items-center">
                    <div className="w-full border-t border-slate-200 dark:border-white/10" />
                </div>
                <div className="relative flex justify-center text-sm">
                    <span className="px-4 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400">{t('orDivider')}</span>
                </div>
            </div>
        </div>
    );
}
