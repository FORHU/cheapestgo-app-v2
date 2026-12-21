'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Mail, KeyRound, UserCheck } from 'lucide-react';
import { AuthLayout } from '@/features/auth/components/auth-layout';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';
import { useBrandName } from '@/shared/components/BrandProvider';
import { useAuthStore } from '@/shared/stores/auth.store';
import { env } from '@/shared/lib/env';
import { sameOriginTarget } from '@/shared/lib/return-target';
import { shoproApi, type ShoproDone } from '../api/shopro.api';

type Stage = 'loading' | 'nothing' | 'choose' | 'code';

/** api-v2's refusal codes, as the keys of their messages. Anything else gets the general one. */
const ERROR_KEYS: Record<string, string> = {
    EMAIL_INVALID:     'errorEmailInvalid',
    CODE_INVALID:      'errorCodeInvalid',
    CODE_EXPIRED:      'errorCodeExpired',
    TOO_MANY_ATTEMPTS: 'errorTooManyAttempts',
    TOO_MANY_CODES:    'errorTooManyCodes',
    PENDING_MISSING:   'errorExpired',
    STAFF_ACCOUNT:     'errorStaff',
    ACCOUNT_BANNED:    'errorBanned',
    ALREADY_LINKED:    'errorAlreadyLinked',
    LINKED_ELSEWHERE:  'errorLinkedElsewhere',
    MAIL_FAILED:       'errorMailFailed',
};

/**
 * The first time a SHOPRO member arrives at AirangGo.
 *
 * SHOPRO says who someone is but not their email, so api-v2 cannot tell a new customer from an
 * AirangGo customer who has not linked yet. This page asks, and offers both answers:
 *
 * - **I have an AirangGo account**: sign in to it the usual way and it is linked. Signing in is
 *   the proof that the account is theirs.
 * - **I'm new**: give an email and type the code sent there. If that address already has an
 *   account, proving it links that account; otherwise one is made.
 *
 * After either, SHOPRO alone signs them in from then on.
 */
export function ShoproFirstVisit() {
    const t = useTranslations('auth.shopro');
    const brand = useBrandName();
    const user = useAuthStore((s) => s.user);
    const [stage, setStage] = useState<Stage>('loading');
    const [email, setEmail] = useState('');
    const [code, setCode] = useState('');
    const [sentTo, setSentTo] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        shoproApi.pending()
            .then((p) => {
                if (!p.pending) return setStage('nothing');
                if (p.codeSentTo) { setSentTo(p.codeSentTo); setStage('code'); } else setStage('choose');
            })
            .catch(() => setStage('nothing'));
    }, []);

    function failed(err: unknown) {
        const code = (err as { code?: string })?.code ?? '';
        setError(t(ERROR_KEYS[code] ?? 'errorGeneral'));
        if (code === 'PENDING_MISSING') setStage('nothing');
        setBusy(false);
    }

    function done(result: ShoproDone) {
        // A real navigation: the session cookie api-v2 just set is read on the next load, and
        // `returnTo` may be a page this app renders on the server.
        window.location.assign(sameOriginTarget(result.returnTo, window.location.origin));
    }

    async function run(step: () => Promise<void>) {
        setBusy(true);
        setError(null);
        try { await step(); } catch (err) { failed(err); }
    }

    const sendCode = () => run(async () => {
        const answer = await shoproApi.sendCode(email);
        setSentTo(answer.codeSentTo);
        setCode('');
        setStage('code');
        setBusy(false);
    });
    const verify = () => run(async () => done(await shoproApi.verify(code)));
    const link = () => run(async () => done(await shoproApi.link()));

    if (stage === 'loading') {
        return <AuthLayout title={t('firstVisitTitle')} subtitle="" pitch={t('pitch')}><div className="h-40" /></AuthLayout>;
    }

    if (stage === 'nothing') {
        return (
            <AuthLayout title={t('nothingTitle')} subtitle={t('nothingSubtitle')} pitch={t('pitch')}>
                <div className="space-y-3">
                    {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
                    <Button className="w-full" onClick={() => window.location.assign(`${env.NEXT_PUBLIC_API_URL}/auth/shopro/start`)}>
                        {t('startAgain')}
                    </Button>
                    <Button variant="ghost" className="w-full" onClick={() => window.location.assign('/')}>{t('goHome')}</Button>
                </div>
            </AuthLayout>
        );
    }

    return (
        <AuthLayout title={t('firstVisitTitle')} subtitle={t('firstVisitSubtitle', { brand })} pitch={t('pitch')}>
            <div className="space-y-6">
                {error && (
                    <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300">
                        {error}
                    </p>
                )}

                {stage === 'code' ? (
                    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); verify(); }}>
                        <p className="text-sm text-slate-600 dark:text-slate-300">{t('codeSent', { email: sentTo })}</p>
                        <Input
                            id="shopro-code"
                            label={t('codeLabel')}
                            value={code}
                            onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                            inputMode="numeric"
                            autoComplete="one-time-code"
                            icon={KeyRound}
                        />
                        <Button type="submit" className="w-full" disabled={code.length !== 6} isLoading={busy}>{t('verify')}</Button>
                        <Button type="button" variant="ghost" className="w-full" onClick={() => { setStage('choose'); setError(null); }} disabled={busy}>
                            {t('useAnotherEmail')}
                        </Button>
                    </form>
                ) : (
                    <>
                        <section className="space-y-3">
                            <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                                <UserCheck className="size-4" aria-hidden /> {t('haveAccountTitle', { brand })}
                            </h2>
                            {user ? (
                                <>
                                    <p className="text-sm text-slate-600 dark:text-slate-300">{t('linkSignedIn', { email: user.email })}</p>
                                    <Button className="w-full" onClick={link} isLoading={busy}>{t('linkButton')}</Button>
                                </>
                            ) : (
                                <>
                                    <p className="text-sm text-slate-600 dark:text-slate-300">{t('haveAccountBody', { brand })}</p>
                                    <Button variant="outline" className="w-full" data-testid="shopro-sign-in-existing"
                                        onClick={() => window.location.assign(`/login?returnTo=${encodeURIComponent('/auth/shopro')}`)}>
                                        {t('signInToLink', { brand })}
                                    </Button>
                                </>
                            )}
                        </section>

                        <div className="relative">
                            <div className="absolute inset-0 flex items-center"><div className="w-full border-t border-slate-200 dark:border-white/10" /></div>
                            <div className="relative flex justify-center text-sm">
                                <span className="px-4 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400">{t('or')}</span>
                            </div>
                        </div>

                        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); sendCode(); }}>
                            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">{t('newTitle', { brand })}</h2>
                            <p className="text-sm text-slate-600 dark:text-slate-300">{t('newBody')}</p>
                            <Input
                                id="shopro-email"
                                type="email"
                                label={t('emailLabel')}
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                autoComplete="email"
                                icon={Mail}
                            />
                            <Button type="submit" className="w-full" disabled={!email} isLoading={busy}>{t('sendCode')}</Button>
                        </form>
                    </>
                )}
            </div>
        </AuthLayout>
    );
}
