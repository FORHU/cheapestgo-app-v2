'use client';

import { useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { Check, ShieldCheck } from 'lucide-react';
import { AuthLayout } from '@/features/auth/components/auth-layout';
import { Button } from '@/shared/components/ui/button';
import { useBrandName } from '@/shared/components/BrandProvider';
import { useAuthStore } from '@/shared/stores/auth.store';
import { sameOriginTarget } from '@/shared/lib/return-target';
import { oauthApi } from '../api/oauth.api';

/**
 * The scopes a partner can ask for, and the one line each means to a person.
 *
 * Anything api-v2 grants but this map does not name is still listed, as its raw scope string,
 * rather than hidden. A consent screen that silently drops a permission it does not recognise
 * is worse than an ugly one: the person agrees to less than they are actually giving.
 */
const SCOPE_KEYS: Record<string, string> = {
    openid:  'scopeOpenid',
    email:   'scopeEmail',
    profile: 'scopeProfile',
};

/**
 * "Do you want to let this partner use your account?" — the screen api-v2's `/oauth/authorize`
 * sends people to the first time they use a given partner, and never again afterwards.
 *
 * It is deliberately a page and not a modal. It is reached by a full redirect from api-v2 and
 * it leaves by one, so there is no app state behind it to preserve, and the address bar showing
 * this site's own origin is a meaningful part of what the person is being asked to trust.
 */
export function ConsentView() {
    const t = useTranslations('oauth');
    const params = useSearchParams();
    const brandName = useBrandName();
    const user = useAuthStore((s) => s.user);
    const [submitting, setSubmitting] = useState(false);

    const clientId   = params.get('client_id')   ?? '';
    const clientName = params.get('client_name') ?? clientId;
    const scopes     = (params.get('scope') ?? '').split(' ').filter(Boolean);

    // Validated the same way the sign-in redirect is: a `returnTo` pointing anywhere but this
    // origin is an open redirect, and this page is reached by following a partner's link.
    const returnTo = sameOriginTarget(params.get('returnTo'), typeof window === 'undefined' ? '' : window.location.origin);

    // No client_id means this page was opened directly rather than by api-v2. There is nothing
    // to consent to, and inventing a partner name from an empty string would be worse.
    if (!clientId) {
        return (
            <AuthLayout title={t('invalidTitle')} subtitle={t('invalidSubtitle')} pitch={t('consentPitch')}>
                <Button variant="outline" className="w-full" onClick={() => window.location.assign('/')}>
                    {t('goHome')}
                </Button>
            </AuthLayout>
        );
    }

    async function allow() {
        setSubmitting(true);
        try {
            await oauthApi.grantConsent(clientId, scopes.join(' '));
            // A real navigation, not the router: `returnTo` is api-v2's authorize endpoint,
            // which Next does not own.
            window.location.assign(returnTo);
        } catch (err) {
            // Stay on the page. Sending them onward after a failed grant would land them back
            // at authorize, which would bounce them straight back here — a loop with no error.
            setSubmitting(false);
            toast.error(err instanceof Error ? err.message : t('failed'));
        }
    }

    return (
        <AuthLayout
            title={t('consentTitle', { partner: clientName })}
            subtitle={t('consentSubtitle', { partner: clientName, brand: brandName })}
            pitch={t('consentPitch')}
        >
            <div className="space-y-6">
                {user && (
                    <p className="rounded-xl bg-slate-100 px-4 py-3 text-sm text-slate-600 dark:bg-white/5 dark:text-slate-300">
                        {t('signedInAs')} <span className="font-medium text-slate-900 dark:text-white">{user.email ?? t('signedInAsNoEmail')}</span>
                    </p>
                )}

                <div>
                    <p className="text-sm font-medium text-slate-900 dark:text-white">{t('willShare')}</p>
                    <ul className="mt-3 space-y-2">
                        {scopes.map((scope) => (
                            <li key={scope} className="flex items-start gap-2 text-sm text-slate-600 dark:text-slate-300">
                                <Check className="mt-0.5 size-4 shrink-0 text-blue-600 dark:text-blue-400" aria-hidden />
                                <span>{SCOPE_KEYS[scope] ? t(SCOPE_KEYS[scope]) : scope}</span>
                            </li>
                        ))}
                    </ul>
                </div>

                <p className="flex items-start gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <ShieldCheck className="mt-0.5 size-4 shrink-0" aria-hidden />
                    <span>{t('noPassword', { partner: clientName })}</span>
                </p>

                <div className="space-y-3">
                    <Button className="w-full" onClick={allow} disabled={submitting}>
                        {submitting ? t('continuing') : t('allow', { partner: clientName })}
                    </Button>
                    {/*
                      * Refusing ends the flow here rather than telling the partner. Returning an
                      * `access_denied` to them needs api-v2 to carry the refusal through
                      * authorize, which is a change on that side; until then the honest
                      * behaviour is to stop, not to pretend.
                      */}
                    <Button variant="ghost" className="w-full" onClick={() => window.location.assign('/')} disabled={submitting}>
                        {t('deny')}
                    </Button>
                </div>

                <p className="text-center text-xs text-slate-500 dark:text-slate-400">{t('onceOnly', { partner: clientName })}</p>
            </div>
        </AuthLayout>
    );
}
