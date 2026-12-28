'use client';

import { useCallback } from 'react';
import { useMutation } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { useRouter } from '@/i18n/navigation';
import { authApi } from '../api/auth.api';
import { emailCodeApi } from '../lib/email-code';
import type { User } from '@/shared/types';
import { useAuthStore } from '@/shared/auth/store';
import { useAuthStore as useSessionStore, toSessionUser } from '@/shared/stores/auth.store';
import { routing } from '@/i18n/routing';
import { sameOriginTarget, isApiTarget } from '@/shared/lib/return-target';

// app-v2 carries two auth stores, and the headers read the second one. Each sign-in and
// sign-out here sets both, or the header still says "Sign in" until a reload.

const LOCALE_PREFIX = new RegExp(`^/(?:${routing.locales.join('|')})(?=/|$)`);

/**
 * Where signing in goes next: the destination it was asked with, else home.
 *
 * Two parameters, because two callers name it differently and neither is ours to rename:
 * checkout sends `redirect`, so the room someone picked is still there, and api-v2's OIDC
 * `/oauth/authorize` sends `returnTo` when a partner's sign-in bounced through this page.
 * The off-site guard lives in `sameOriginTarget`, shared with the consent screen.
 */
function returnTarget(): string {
    const query = new URLSearchParams(window.location.search);
    return sameOriginTarget(query.get('returnTo') ?? query.get('redirect'), window.location.origin);
}

/**
 * A route api-v2 owns needs a real navigation; everything else stays in the SPA, with the
 * leading locale dropped because the locale-aware router puts the current one back.
 */
/** The `code` api-v2 put on a refusal, when there is one. */
function codeOf(err: unknown): string | undefined {
    return typeof err === 'object' && err !== null && 'code' in err && typeof err.code === 'string'
        ? err.code
        : undefined;
}

/**
 * The refusals sign-in and sign-up can meet, in the reader's language. api-v2 words its
 * messages in English, so a known code is answered here and only an unknown one passes the
 * API's own words through.
 */
const KNOWN_REFUSALS: Record<string, string> = {
    EMAIL_TAKEN:    'emailTaken',
    ACCOUNT_BANNED: 'accountBanned',
    RATE_LIMITED:   'rateLimited',
};

function goTo(target: string, router: ReturnType<typeof useRouter>): void {
    if (isApiTarget(target)) window.location.assign(target);
    else router.push(target.replace(LOCALE_PREFIX, '') || '/');
}

export function useLogin({
    redirectAfterLogin = true,
    onSuccess,
    invalidCredentialsMessage,
}: {
    redirectAfterLogin?: boolean;
    onSuccess?: () => void;
    invalidCredentialsMessage?: string;
} = {}) {
    const { setUser } = useAuthStore();
    const setSessionUser = useSessionStore((s) => s.setUser);
    const router = useRouter();
    const t = useTranslations('auth.toast');

    return useMutation({
        mutationFn: authApi.login,
        onSuccess: ({ user }) => {
            setUser(user);
            setSessionUser(toSessionUser(user));
            toast.success(t('welcomeBack'));
            if (redirectAfterLogin) goTo(returnTarget(), router);
            onSuccess?.();
        },
        onError: (err: Error) => {
            const code = codeOf(err);
            if (code === 'INVALID_CREDENTIALS') toast.error(invalidCredentialsMessage || t('signInFailed'));
            else if (code && KNOWN_REFUSALS[code]) toast.error(t(KNOWN_REFUSALS[code]));
            else toast.error(err.message || t('signInFailed'));
        },
    });
}

/**
 * Sign-up, step one: api-v2 emails a six-digit code to the address and makes no account yet
 * (`emailConfirmation.service`). The form then asks for the code.
 */
export function useStartSignup() {
    const t = useTranslations('auth.toast');
    const tCode = useTranslations('auth.code');

    return useMutation({
        mutationFn: emailCodeApi.startSignup,
        onError: (err: Error) => {
            const code = codeOf(err);
            if (code && KNOWN_REFUSALS[code]) toast.error(t(KNOWN_REFUSALS[code]));
            else if (code === 'EMAIL_UNAVAILABLE') toast.error(tCode('errorUnavailable'));
            else toast.error(err.message || t('registerFailed'));
        },
    });
}

/** Sign-up, step two done: the account exists and is signed in. Both stores hear of it. */
export function useFinishSignup() {
    const { setUser } = useAuthStore();
    const setSessionUser = useSessionStore((s) => s.setUser);
    const router = useRouter();
    const t = useTranslations('auth.toast');

    return useCallback((user: User) => {
        setUser(user);
        setSessionUser(toSessionUser(user));
        toast.success(t('accountCreated'));
        // Same destination rule as signing in. Someone sent here by a partner's sign-in, or to
        // link SHOPRO, may not have had an account yet, and dropping them on the home page after
        // they make one abandons the flow they were halfway through.
        goTo(returnTarget(), router);
    }, [setUser, setSessionUser, t, router]);
}

export function useLogout() {
    const { setUser } = useAuthStore();
    const router = useRouter();
    const t = useTranslations('auth.toast');

    return useMutation({
        mutationFn: () => useSessionStore.getState().logout(),
        onSuccess: () => {
            setUser(null);
            toast.success(t('signedOut'));
            router.push('/');
        },
        onError: (err: Error) => {
            toast.error(err.message || t('signOutFailed'));
        },
    });
}

export function useResetPassword() {
    const t = useTranslations('auth.toast');
    return useMutation({
        mutationFn: (email: string) => authApi.requestReset(email),
        onSuccess: () => {
            toast.success(t('resetSent'));
        },
        onError: (err: Error) => {
            const code = codeOf(err);
            toast.error(code && KNOWN_REFUSALS[code] ? t(KNOWN_REFUSALS[code]) : err.message || t('resetFailed'));
        },
    });
}
