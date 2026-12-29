'use client';

import { useLocale, useTranslations } from 'next-intl';
import React, { useEffect, useState } from 'react';
import { Link } from '@/i18n/navigation';
import { Mail, MailCheck, User, ArrowRight, ArrowLeft, Check, X } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';
import { useFinishSignup, useStartSignup } from '../hooks/use-auth';
import { emailCodeApi } from '../lib/email-code';
import { CodeEntry } from './code-entry';
import { SocialLoginButtons } from './social-login-buttons';
import { PasswordInput } from './password-input';
import { useCarriedReturn } from '../lib/use-carried-return';

interface PasswordRule {
    labelKey: 'auth.atLeast8' | 'auth.atLeastOneUppercase' | 'auth.atLeastOneNumber';
    test: (p: string) => boolean;
}

const PASSWORD_RULES: PasswordRule[] = [
    { labelKey: 'auth.atLeast8', test: (p) => p.length >= 8 },
    { labelKey: 'auth.atLeastOneUppercase', test: (p) => /[A-Z]/.test(p) },
    { labelKey: 'auth.atLeastOneNumber', test: (p) => /\d/.test(p) },
];

/** The API's cap on a name (`checkName` in api-v2), so the form stops where it would refuse. */
const NAME_MAX = 30;

function PasswordStrength({ password }: { password: string }) {
    const tAll = useTranslations();
    if (!password) return null;
    return (
        <div className="mt-2 space-y-1">
            {PASSWORD_RULES.map((rule) => {
                const ok = rule.test(password);
                return (
                    <div key={rule.labelKey} className="flex items-center gap-1.5 text-[10px]">
                        {ok
                            ? <Check size={11} className="text-emerald-500" />
                            : <X size={11} className="text-slate-300 dark:text-slate-600" />
                        }
                        <span className={ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'}>
                            {tAll(rule.labelKey)}
                        </span>
                    </div>
                );
            })}
        </div>
    );
}

/**
 * A sign-up waiting for its code, kept for this tab so a reload does not lose it. The token is
 * worth nothing without the code from the person's inbox.
 */
interface Pending { pendingToken: string; email: string; sentAt: number }
const PENDING_KEY = 'signup:pending';

function readPending(): Pending | null {
    try {
        const raw = window.sessionStorage.getItem(PENDING_KEY);
        const p = raw ? JSON.parse(raw) as Pending : null;
        // The API keeps an unfinished sign-up for a day.
        return p && typeof p.pendingToken === 'string' && Date.now() - p.sentAt < 24 * 3600_000 ? p : null;
    } catch { return null; }
}

function keepPending(p: Pending | null) {
    try {
        if (p) window.sessionStorage.setItem(PENDING_KEY, JSON.stringify(p));
        else window.sessionStorage.removeItem(PENDING_KEY);
    } catch { /* private mode: the step still works until the page is left */ }
}

/**
 * Sign-up, step two: the code from the email. The account is made only now, with its address
 * confirmed, and signed in.
 */
function SignupCode({ pending, onRestart }: { pending: Pending; onRestart: () => void }) {
    const t = useTranslations('auth.code');
    const finish = useFinishSignup();
    const [sentAt, setSentAt] = useState(pending.sentAt);

    return (
        <div className="space-y-4" data-testid="signup-code">
            <div className="flex items-start gap-3 rounded-2xl border border-blue-200 bg-blue-50/60 p-4 dark:border-blue-500/30 dark:bg-blue-500/10">
                <MailCheck size={20} className="mt-0.5 shrink-0 text-blue-600 dark:text-blue-400" />
                <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">{t('title')}</p>
                    <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                        {t.rich('sentTo', { email: () => <strong className="break-all">{pending.email}</strong> })}
                    </p>
                </div>
            </div>
            <CodeEntry
                sentAt={sentAt}
                confirmLabel={t('finishSignup')}
                onConfirm={async (code) => {
                    const { user } = await emailCodeApi.confirmSignup(pending.pendingToken, code);
                    keepPending(null);
                    finish(user);
                }}
                onResend={async () => {
                    await emailCodeApi.resendSignup(pending.pendingToken);
                    const now = Date.now();
                    setSentAt(now);
                    keepPending({ ...pending, sentAt: now });
                }}
            />
            <button
                type="button"
                onClick={onRestart}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
            >
                <ArrowLeft size={12} />
                {t('changeEmail')}
            </button>
        </div>
    );
}

export function RegisterForm() {
    const tAll = useTranslations();
    const locale = useLocale();
    const carried = useCarriedReturn();
    const [form, setForm] = useState({ email: '', firstName: '', lastName: '', password: '', confirmPassword: '' });
    const [errors, setErrors] = useState<Partial<typeof form>>({});
    const [pending, setPending] = useState<Pending | null>(null);
    useEffect(() => { setPending(readPending()); }, []);

    const register = useStartSignup();

    const set = (field: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => {
        setForm((prev) => ({ ...prev, [field]: e.target.value }));
        setErrors((prev) => ({ ...prev, [field]: undefined }));
    };

    const validate = () => {
        const e: typeof errors = {};
        if (!form.email) e.email = tAll('auth.emailRequired');
        else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) e.email = tAll('auth.emailInvalid');
        if (!form.firstName.trim()) e.firstName = tAll('auth.firstNameRequired');
        if (!form.password) e.password = tAll('auth.passwordRequired');
        else if (!PASSWORD_RULES.every((r) => r.test(form.password))) e.password = tAll('auth.passwordWeak');
        if (!form.confirmPassword) e.confirmPassword = tAll('auth.confirmPasswordRequired');
        else if (form.confirmPassword !== form.password) e.confirmPassword = tAll('auth.passwordsDoNotMatch');
        setErrors(e);
        return Object.keys(e).length === 0;
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!validate()) return;
        // In the API's own field names, not the form's (`RegisterBody`). The last name is
        // optional here, and the API refuses a blank one, so an empty one is left out.
        register.mutate({
            email: form.email,
            password: form.password,
            first_name: form.firstName.trim(),
            last_name: form.lastName.trim() || undefined,
            // The language the code's email is written in.
            locale,
        }, {
            onSuccess: (started) => {
                const next = { pendingToken: started.pendingToken, email: started.email, sentAt: Date.now() };
                keepPending(next);
                setPending(next);
            },
        });
    };

    if (pending) {
        return <SignupCode pending={pending} onRestart={() => { keepPending(null); setPending(null); }} />;
    }

    return (
        <form onSubmit={handleSubmit} className="space-y-4">
            <SocialLoginButtons label={tAll('auth.signUpWithGoogle')} />

            <div className="grid grid-cols-2 gap-3">
                <Input
                    id="firstName"
                    label={tAll('auth.firstName')}
                    value={form.firstName}
                    onChange={set('firstName')}
                    placeholder={tAll('auth.firstNameShort')}
                    icon={User}
                    error={errors.firstName}
                    autoComplete="given-name"
                    maxLength={NAME_MAX}
                />
                <Input
                    id="lastName"
                    label={tAll('auth.lastName')}
                    value={form.lastName}
                    onChange={set('lastName')}
                    placeholder={tAll('auth.lastNameShort')}
                    error={errors.lastName}
                    autoComplete="family-name"
                    maxLength={NAME_MAX}
                />
            </div>

            <Input
                id="email"
                type="email"
                label={tAll('auth.signIn.emailLabel')}
                value={form.email}
                onChange={set('email')}
                placeholder={tAll('auth.signIn.emailPlaceholder')}
                icon={Mail}
                error={errors.email}
                autoComplete="email"
            />

            <div>
                <PasswordInput
                    id="password"
                    field="password"
                    value={form.password}
                    onChange={set('password')}
                    placeholder={tAll('auth.strongPassword')}
                    error={errors.password}
                />
                <PasswordStrength password={form.password} />
            </div>

            <PasswordInput
                id="confirm-password"
                field="confirmPassword"
                value={form.confirmPassword}
                onChange={set('confirmPassword')}
                placeholder={tAll('auth.repeatPassword')}
                error={errors.confirmPassword}
            />

            <Button
                type="submit"
                fullWidth
                isLoading={register.isPending}
                rightIcon={<ArrowRight size={16} />}
            >
                {tAll('auth.createAccount')}
            </Button>

            <p className="text-xs text-center text-slate-500 dark:text-slate-400">
                {tAll('auth.agreePrefix')}{' '}
                <Link href="/terms" className="text-alabaster-accent hover:underline">{tAll('auth.signIn.termsLink')}</Link>
                {' '}{tAll('auth.and')}{' '}
                <Link href="/privacy" className="text-alabaster-accent hover:underline">{tAll('legal.termsGate.privacyLink')}</Link>.
            </p>

            <p className="text-center text-sm text-slate-500 dark:text-slate-400">
                {tAll('auth.haveAccount')}{' '}
                <Link href={`/login${carried}`} className="text-alabaster-accent dark:text-obsidian-accent hover:underline font-medium">
                    {tAll('nav.signIn')}
                </Link>
            </p>
        </form>
    );
}
