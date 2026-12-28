'use client';

import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Link2, CheckCircle } from 'lucide-react';
import { env } from '@/shared/lib/env';
import { http } from '@/shared/lib/http';
import { useAuthStore } from '@/shared/auth/store';
import { useBrandProfile } from '@/shared/components/BrandProvider';
import { shoproSignInVisible } from '@/shared/lib/features';
import { MESSAGES } from '@/features/shopro/components/shopro-login-error';
import { EMAIL_CONFIRMED_EVENT } from '@/features/auth/lib/email-code';

type DetailsResponse = { details: { shoproLinked?: boolean; emailVerified?: boolean } };

/**
 * SHOPRO in account settings — AirangGo only, where SHOPRO sign-in is switched on.
 *
 * SHOPRO's Travel button makes an AirangGo account for a member the first time, with no email
 * (api-v2 `shopro.service`). A member who already had an AirangGo account keeps it this way:
 *
 * - On the account SHOPRO made (it has no email): "Sign in to my other account" signs out and
 *   opens the sign-in page, coming back here with `?connectShopro=1`, where the next step waits
 *   ready and explained. Nothing is connected until the person presses Connect SHOPRO.
 * - On an account with its own sign-in, not yet connected: "Connect SHOPRO" goes through SHOPRO
 *   (`/auth/shopro/start?connect=1`). The API attaches SHOPRO to this account and moves the
 *   trips booked on the other one here, then returns with `?shopro=connected` or `merged`.
 *
 * Signing in to both is the proof that both are the same person's; an email is never enough.
 * The account being connected must have a confirmed address (api-v2 refuses otherwise): until
 * it does, the section points to the confirmation on the same page.
 */
export function ShoproConnectSection() {
    const { shoproService } = useBrandProfile();
    return shoproService && shoproSignInVisible() ? <ShoproConnect /> : null;
}

function ShoproConnect() {
    const t = useTranslations('auth.shopro');
    const { user, logout } = useAuthStore();
    const [linked, setLinked] = useState<boolean | null>(null);
    const [emailVerified, setEmailVerified] = useState(true);
    const [notice, setNotice] = useState<'connected' | 'merged' | null>(null);
    const [failure, setFailure] = useState<{ key: string; ref: string | null } | null>(null);
    // Back from "Sign in to my other account": the step that finishes linking, set out on its own.
    const [guided, setGuided] = useState(false);
    const section = useRef<HTMLElement>(null);

    useEffect(() => {
        let live = true;
        http.get<DetailsResponse>('/users/details')
            .then(r => {
                if (!live) return;
                setLinked(r.details.shoproLinked === true);
                setEmailVerified(r.details.emailVerified !== false);
            })
            .catch(() => { if (live) setLinked(null); });
        // api-v2 comes back here with the outcome, or with why connecting was refused.
        const query = new URLSearchParams(window.location.search);
        setGuided(query.get('connectShopro') === '1');
        const outcome = query.get('shopro');
        if (outcome === 'connected' || outcome === 'merged') setNotice(outcome);
        const error = query.get('error') ?? '';
        if (error.startsWith('shopro_')) {
            const ref = query.get('ref');
            setFailure({ key: MESSAGES[error] ?? 'errorGeneral', ref: ref && /^[0-9a-f]{12}$/.test(ref) ? ref : null });
        }
        const onConfirmed = () => setEmailVerified(true);
        window.addEventListener(EMAIL_CONFIRMED_EVENT, onConfirmed);
        return () => { live = false; window.removeEventListener(EMAIL_CONFIRMED_EVENT, onConfirmed); };
    }, []);

    useEffect(() => {
        if (guided && linked === false) section.current?.scrollIntoView({ block: 'center' });
    }, [guided, linked]);

    if (!user || linked === null) return null;

    const box = 'pt-2 border-t border-slate-200 dark:border-white/5';
    const button = 'inline-flex items-center gap-2 px-4 py-2.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-white/10 hover:border-blue-300 dark:hover:border-blue-700 text-sm font-medium text-slate-700 dark:text-slate-300 rounded-xl transition-colors';

    // The account SHOPRO made: the way to an account the person already had is to sign in to it.
    if (!user.email) {
        return (
            <section className={box} data-testid="shopro-merge">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-1">{t('mergeTitle')}</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">{t('mergeBody')}</p>
                <button
                    type="button"
                    className={button}
                    onClick={async () => {
                        await logout();
                        window.location.assign(`/login?returnTo=${encodeURIComponent(`${window.location.pathname}?connectShopro=1`)}`);
                    }}
                >
                    {t('mergeButton')}
                </button>
            </section>
        );
    }

    const step = guided && !linked && !notice;
    return (
        <section
            ref={section}
            className={step ? 'rounded-2xl border-2 border-blue-500 bg-blue-50/60 p-4 dark:bg-blue-500/10' : box}
            data-testid="shopro-connect"
        >
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-1">{step ? t('connectStepTitle') : 'SHOPRO'}</h3>
            {failure && (
                <div role="alert" className="mb-3 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300">
                    <p>{t(failure.key)}</p>
                    {failure.ref && <p className="mt-1 text-xs opacity-80">{t('reference', { ref: failure.ref })}</p>}
                </div>
            )}
            {notice && (
                <p role="status" className="mb-3 flex items-center gap-2 p-3 bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800 rounded-xl text-sm text-emerald-700 dark:text-emerald-400">
                    <CheckCircle size={15} className="shrink-0" />
                    {t(notice === 'merged' ? 'mergedNotice' : 'connectedNotice')}
                </p>
            )}
            {linked ? (
                !notice && <p className="text-xs text-slate-500 dark:text-slate-400">{t('connectedBody')}</p>
            ) : !emailVerified ? (
                <p className="text-xs text-slate-500 dark:text-slate-400" data-testid="shopro-needs-confirm">{t('connectNeedsConfirm')}</p>
            ) : (
                <>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">{t(step ? 'connectStepBody' : 'connectBody')}</p>
                    {/* A full navigation: the API sends the browser on to SHOPRO and back here. */}
                    <a
                        href={`${env.NEXT_PUBLIC_API_URL}/auth/shopro/start?connect=1&returnTo=${encodeURIComponent('/account')}`}
                        className={step ? 'inline-flex items-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-xl transition-colors' : button}
                    >
                        <Link2 size={14} />
                        {t('connectButton')}
                    </a>
                </>
            )}
        </section>
    );
}
