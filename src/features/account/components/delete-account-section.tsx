'use client';

import { useTranslations } from 'next-intl';
import React, { useEffect, useState } from 'react';
import { Loader2, Trash2 } from 'lucide-react';
import { http } from '@/shared/lib/http';
import { clearBookingInProgress } from '@/shared/lib/bookingInProgress';

type DetailsResponse = { details: { hasPassword?: boolean } };

/**
 * The account holder deletes their own account (api-v2 `DELETE /users/me`).
 *
 * Two steps on purpose: the box says it cannot be undone, and an account with a password enters
 * it, as the API requires. An account made through Google or SHOPRO has no password, so the box
 * is all it asks. What is removed and what is kept is said before the button, in the words of
 * the delete-account page: bookings stay, and still go ahead.
 */
export function DeleteAccountSection() {
    const t = useTranslations('account.deleteAccount');

    const [hasPassword, setHasPassword] = useState<boolean | null>(null);
    const [confirmed, setConfirmed] = useState(false);
    const [password, setPassword] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [done, setDone] = useState(false);

    useEffect(() => {
        let live = true;
        http.get<DetailsResponse>('/users/details')
            // Unknown is treated as "has one": asking for a password the API then does not need
            // costs a field, while not asking for one it does need costs a refused request.
            .then(r => { if (live) setHasPassword(r.details.hasPassword !== false); })
            .catch(() => { if (live) setHasPassword(true); });
        return () => { live = false; };
    }, []);

    if (done) {
        return (
            <div role="status" className="space-y-3">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{t('doneTitle')}</h3>
                <p className="text-sm text-slate-500 dark:text-slate-400">{t('doneBody')}</p>
                {/* A full load, not a client route: every store on this page still holds the account. */}
                <button
                    type="button"
                    onClick={() => window.location.assign('/')}
                    className="inline-flex px-4 py-2.5 text-sm font-medium rounded-xl bg-blue-600 text-white hover:bg-blue-700"
                >
                    {t('home')}
                </button>
            </div>
        );
    }

    const ready = confirmed && hasPassword !== null && (!hasPassword || password.length > 0) && !busy;

    const submit = async () => {
        setBusy(true);
        setError(null);
        try {
            await http.delete('/users/me', { body: { confirm: true, ...(hasPassword ? { password } : {}) } });
            // The stores keep the account until the full load the done screen's link makes:
            // clearing them here would unmount this page, and this message with it.
            clearBookingInProgress();
            setDone(true);
        } catch (err: unknown) {
            const code = (err as { code?: string }).code;
            setError(t(
                code === 'PASSWORD_REQUIRED'   ? 'errors.passwordRequired'
                : code === 'INVALID_CREDENTIALS' ? 'errors.invalidPassword'
                : code === 'FORBIDDEN'           ? 'errors.staff'
                : 'errors.generic',
            ));
        } finally {
            setBusy(false);
        }
    };

    return (
        <section aria-labelledby="delete-account-title" className="pt-4 border-t border-slate-200 dark:border-white/5 space-y-3">
            <h3 id="delete-account-title" className="text-sm font-semibold text-red-600 dark:text-red-400">{t('title')}</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">{t('intro')}</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">{t('keeps')}</p>

            <label className="flex items-start gap-2 text-sm text-slate-700 dark:text-slate-300">
                <input
                    type="checkbox"
                    className="mt-0.5"
                    checked={confirmed}
                    onChange={e => setConfirmed(e.target.checked)}
                />
                {t('confirm')}
            </label>

            {hasPassword && (
                <div>
                    <label htmlFor="delete-account-password" className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                        {t('password')}
                    </label>
                    <input
                        id="delete-account-password"
                        type="password"
                        autoComplete="current-password"
                        value={password}
                        onChange={e => setPassword(e.target.value)}
                        className="w-full max-w-sm px-3 py-2.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-white/10 rounded-xl text-sm text-slate-900 dark:text-white"
                    />
                    <p className="mt-1 text-xs text-slate-400">{t('passwordHint')}</p>
                </div>
            )}

            {error && <p role="alert" className="text-xs text-red-600 dark:text-red-400">{error}</p>}

            <button
                type="button"
                onClick={submit}
                disabled={!ready}
                className="flex items-center gap-2 px-4 py-2.5 bg-red-600 hover:bg-red-700 text-sm font-medium text-white rounded-xl transition-colors disabled:opacity-50"
            >
                {busy ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
                {busy ? t('deleting') : t('button')}
            </button>
        </section>
    );
}
