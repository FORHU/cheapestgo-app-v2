'use client';

import React, { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { ArrowRight } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';
import { RESEND_WAIT_SECONDS, codeError } from '../lib/email-code';

/**
 * Where a person types the six-digit code from their email, with a way to have it sent again.
 * Used by sign-up and by the account page; the caller says what the code does.
 */
export function CodeEntry({
    onConfirm,
    onResend,
    confirmLabel,
    sentAt,
}: {
    onConfirm: (code: string) => Promise<void>;
    onResend: () => Promise<void>;
    confirmLabel?: string;
    /** When the last code went, so the resend waits the minute the API asks for. */
    sentAt: number;
}) {
    const t = useTranslations('auth.code');
    const [code, setCode] = useState('');
    const [busy, setBusy] = useState<'confirm' | 'resend' | null>(null);
    const [error, setError] = useState<{ key: string; values?: Record<string, number> } | null>(null);
    const [resent, setResent] = useState(false);
    const [now, setNow] = useState(() => Date.now());

    useEffect(() => {
        const timer = window.setInterval(() => setNow(Date.now()), 1000);
        return () => window.clearInterval(timer);
    }, []);
    const wait = Math.max(0, Math.ceil((sentAt + RESEND_WAIT_SECONDS * 1000 - now) / 1000));

    const confirm = async (e: React.FormEvent) => {
        e.preventDefault();
        const digits = code.replace(/\D/g, '');
        if (digits.length !== 6) { setError({ key: 'errorFormat' }); return; }
        setBusy('confirm');
        setError(null);
        try { await onConfirm(digits); } catch (err) { setError(codeError(err)); } finally { setBusy(null); }
    };

    const resend = async () => {
        setBusy('resend');
        setError(null);
        setResent(false);
        try { await onResend(); setResent(true); setCode(''); } catch (err) { setError(codeError(err)); } finally { setBusy(null); }
    };

    return (
        <form onSubmit={confirm} className="space-y-3" data-testid="code-entry">
            <Input
                id="email-code"
                label={t('label')}
                value={code}
                onChange={(e) => { setCode(e.target.value.replace(/[^\d ]/g, '').slice(0, 7)); setError(null); }}
                inputMode="numeric"
                autoComplete="one-time-code"
                placeholder="123456"
                className="tracking-[0.4em] text-lg font-semibold"
                error={error ? t(error.key, error.values) : undefined}
                autoFocus
            />
            {resent && !error && <p role="status" className="text-xs text-emerald-600 dark:text-emerald-400">{t('resent')}</p>}
            <Button type="submit" fullWidth isLoading={busy === 'confirm'} rightIcon={<ArrowRight size={16} />}>
                {confirmLabel ?? t('confirm')}
            </Button>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span>{t('spam')}</span>
                <button
                    type="button"
                    onClick={resend}
                    disabled={wait > 0 || busy !== null}
                    className="font-medium text-alabaster-accent hover:underline disabled:cursor-not-allowed disabled:text-slate-400 disabled:no-underline"
                >
                    {wait > 0 ? t('resendIn', { seconds: wait }) : t('resend')}
                </button>
            </div>
        </form>
    );
}
