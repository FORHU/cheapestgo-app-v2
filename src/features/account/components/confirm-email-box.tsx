'use client';

import React, { useEffect, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { CheckCircle, MailWarning, Loader2 } from 'lucide-react';
import { http } from '@/shared/lib/http';
import { CodeEntry } from '@/features/auth/components/code-entry';
import { EMAIL_CONFIRMED_EVENT, codeError, emailCodeApi } from '@/features/auth/lib/email-code';

type DetailsResponse = { details: { emailVerified?: boolean } };

/**
 * For an account whose address has never been proved (made before sign-up asked for a code, or by
 * the phone app): a way to confirm it with an emailed code. Nothing stops the account working
 * without it, but a confirmed address is what lets SHOPRO be connected, and what stops somebody
 * who only typed the address from holding a password for it.
 */
export function ConfirmEmailBox({ email }: { email: string }) {
    const t = useTranslations('auth.code');
    const locale = useLocale();
    const [verified, setVerified] = useState<boolean | null>(null);
    const [sentAt, setSentAt] = useState<number | null>(null);
    const [sending, setSending] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [done, setDone] = useState(false);

    useEffect(() => {
        let live = true;
        http.get<DetailsResponse>('/users/details')
            .then(r => { if (live) setVerified(r.details.emailVerified !== false); })
            .catch(() => { if (live) setVerified(null); });
        return () => { live = false; };
    }, []);

    const confirmed = () => {
        setDone(true);
        window.dispatchEvent(new Event(EMAIL_CONFIRMED_EVENT));
    };

    const send = async () => {
        setSending(true);
        setError(null);
        try {
            const r = await emailCodeApi.startConfirmation(locale);
            if ('alreadyConfirmed' in r) confirmed();
            else setSentAt(Date.now());
        } catch (err) {
            setError(t(codeError(err).key));
        } finally {
            setSending(false);
        }
    };

    if (done) {
        return (
            <p role="status" data-testid="email-confirmed" className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700 dark:border-emerald-800 dark:bg-emerald-900/20 dark:text-emerald-400">
                <CheckCircle size={15} className="shrink-0" />
                {t('confirmed')}
            </p>
        );
    }
    if (verified !== false) return null;

    return (
        <section data-testid="confirm-email" className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 dark:border-amber-500/30 dark:bg-amber-500/10">
            <div className="mb-3 flex items-start gap-2">
                <MailWarning size={16} className="mt-0.5 shrink-0 text-amber-600 dark:text-amber-400" />
                <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{t('confirmTitle')}</h3>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                        {t.rich('confirmBody', { email: () => <strong className="break-all">{email}</strong> })}
                    </p>
                </div>
            </div>
            {sentAt === null ? (
                <>
                    {error && <p role="alert" className="mb-2 text-xs text-red-600 dark:text-red-400">{error}</p>}
                    <button
                        type="button"
                        onClick={send}
                        disabled={sending}
                        className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-50"
                    >
                        {sending && <Loader2 size={14} className="animate-spin" />}
                        {t('sendCode')}
                    </button>
                </>
            ) : (
                <CodeEntry
                    sentAt={sentAt}
                    onConfirm={async (code) => { await emailCodeApi.confirmEmail(code); confirmed(); }}
                    onResend={async () => {
                        const r = await emailCodeApi.startConfirmation(locale);
                        if ('alreadyConfirmed' in r) confirmed(); else setSentAt(Date.now());
                    }}
                />
            )}
        </section>
    );
}
