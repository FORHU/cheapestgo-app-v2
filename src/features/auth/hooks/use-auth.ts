'use client';

import { useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useRouter } from '@/i18n/navigation';
import { authApi } from '../api/auth.api';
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

    return useMutation({
        mutationFn: authApi.login,
        onSuccess: ({ user }) => {
            setUser(user);
            setSessionUser(toSessionUser(user));
            toast.success('Welcome back!');
            if (redirectAfterLogin) goTo(returnTarget(), router);
            onSuccess?.();
        },
        onError: (err: Error) => {
            const code = typeof err === 'object' && err !== null && 'code' in err
                ? err.code
                : undefined;
            toast.error(code === 'INVALID_CREDENTIALS'
                ? invalidCredentialsMessage || err.message
                : err.message || invalidCredentialsMessage || 'Sign in failed. Please try again.');
        },
    });
}

export function useRegister() {
    const { setUser } = useAuthStore();
    const setSessionUser = useSessionStore((s) => s.setUser);
    const router = useRouter();

    return useMutation({
        mutationFn: authApi.register,
        onSuccess: ({ user }) => {
            setUser(user);
            setSessionUser(toSessionUser(user));
            toast.success('Account created successfully!');
            // Same destination rule as signing in. Someone sent here by a partner's sign-in
            // may not have an account yet, and dropping them on the home page after they make
            // one abandons the flow they were halfway through.
            goTo(returnTarget(), router);
        },
        onError: (err: Error) => {
            toast.error(err.message || 'Registration failed. Please try again.');
        },
    });
}

export function useLogout() {
    const { setUser } = useAuthStore();
    const router = useRouter();

    return useMutation({
        mutationFn: () => useSessionStore.getState().logout(),
        onSuccess: () => {
            setUser(null);
            toast.success('Signed out.');
            router.push('/');
        },
        onError: (err: Error) => {
            toast.error(err.message || 'Failed to sign out. Please try again.');
        },
    });
}

export function useResetPassword() {
    return useMutation({
        mutationFn: (email: string) => authApi.requestReset(email),
        onSuccess: () => {
            toast.success('Password reset link sent! Check your inbox.');
        },
        onError: (err: Error) => {
            toast.error(err.message || 'Failed to send reset link.');
        },
    });
}
