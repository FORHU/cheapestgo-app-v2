'use client';

import { useTranslations } from 'next-intl';
import React, { useState } from 'react';
import { Link } from '@/i18n/navigation';
import { Mail, Lock, Eye, EyeOff, ArrowRight } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';
import { useLogin } from '../hooks/use-auth';
import { SocialLoginButtons } from './social-login-buttons';
import { useCarriedReturn } from '../lib/use-carried-return';

export function LoginForm({ onSuccess }: { onSuccess?: () => void } = {}) {
    const tAll = useTranslations();
    const carried = useCarriedReturn();
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [errors, setErrors] = useState<{ email?: string; password?: string }>({});

    const login = useLogin({
        redirectAfterLogin: !onSuccess,
        onSuccess,
        invalidCredentialsMessage: tAll('auth.signIn.invalidCredentials'),
    });

    const validate = () => {
        const e: typeof errors = {};
        if (!email) e.email = tAll('auth.emailRequired');
        else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) e.email = tAll('auth.emailInvalid');
        if (!password) e.password = tAll('auth.passwordRequired');
        else if (password.length < 8) e.password = tAll('auth.atLeast8');
        setErrors(e);
        return Object.keys(e).length === 0;
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!validate()) return;
        login.mutate({ email, password });
    };

    return (
        <form onSubmit={handleSubmit} className="space-y-4">
            <SocialLoginButtons label={tAll('auth.signInWithGoogle')} />

            <Input
                id="email"
                type="email"
                label={tAll('auth.signIn.emailLabel')}
                value={email}
                onChange={(e) => { setEmail(e.target.value); setErrors((prev) => ({ ...prev, email: undefined })); }}
                placeholder={tAll('auth.signIn.emailPlaceholder')}
                icon={Mail}
                error={errors.email}
                autoComplete="email"
            />

            <Input
                id="password"
                type={showPassword ? 'text' : 'password'}
                label={tAll('auth.password')}
                value={password}
                onChange={(e) => { setPassword(e.target.value); setErrors((prev) => ({ ...prev, password: undefined })); }}
                placeholder={tAll('auth.passwordPlaceholder')}
                icon={Lock}
                error={errors.password}
                autoComplete="current-password"
                className="pr-11"
                trailing={
                    <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? tAll('auth.hidePassword') : tAll('auth.showPassword')}
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:text-slate-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40 dark:hover:text-slate-300"
                    >
                        {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                }
            />

            {/*
                "Keep me signed in" was here and did nothing: it was `defaultChecked`, never
                read, and never sent — the login call carries an email and a password and
                nothing else. Honouring it means deciding how long a session lives, which is
                api-v2's to answer and not a checkbox's to imply. Removed rather than left
                lying to the customer about what ticking it does.
            */}
            <div className="flex justify-end text-sm">
                <Link href="/forgot-password"
                      className="font-medium text-alabaster-accent hover:underline dark:text-obsidian-accent">
                    {tAll('auth.forgotPasswordQ')}
                </Link>
            </div>

            <Button
                type="submit"
                fullWidth
                isLoading={login.isPending}
                rightIcon={<ArrowRight size={16} />}
            >
                {tAll('nav.signIn')}
            </Button>

            <p className="text-center text-sm text-slate-500 dark:text-slate-400">
                {tAll('auth.noAccount')}{' '}
                <Link href={`/register${carried}`}
                      className="font-medium text-alabaster-accent hover:underline dark:text-obsidian-accent">
                    {tAll('auth.createOne')}
                </Link>
            </p>
        </form>
    );
}
