import { http } from '@/shared/lib/http';
import type { User } from '@/shared/types';

/**
 * The emailed six-digit code that proves a person reads mail at an address (api-v2
 * `emailConfirmation.service`). Sign-up uses it before an account exists; a signed-in account
 * uses it to confirm the address it already has.
 */

export interface SignupBody { email: string; password: string; first_name?: string; last_name?: string; locale?: string }
export interface PendingSignup { pendingToken: string; email: string; codeExpiresAt: string }

export const emailCodeApi = {
    startSignup:  (body: SignupBody) => http.post<PendingSignup>('/auth/register/start', body),
    resendSignup: (pendingToken: string) => http.post<{ email: string; codeExpiresAt: string }>('/auth/register/resend', { pendingToken }),
    confirmSignup: (pendingToken: string, code: string) => http.post<{ user: User }>('/auth/register/confirm', { pendingToken, code }),
    startConfirmation: (locale: string) =>
        http.post<{ email: string; codeExpiresAt: string } | { alreadyConfirmed: true }>('/auth/email/confirm/start', { locale }),
    confirmEmail: (code: string) => http.post<{ emailVerified: true }>('/auth/email/confirm', { code }),
};

/** How long the API makes a person wait between two codes. */
export const RESEND_WAIT_SECONDS = 60;

/** Told to the rest of the account page when the address is confirmed there. */
export const EMAIL_CONFIRMED_EVENT = 'account:email-confirmed';

/** A refusal from the code endpoints, as the key of its message under `auth.code` and its values. */
export function codeError(err: unknown): { key: string; values?: Record<string, number> } {
    const e = err as { code?: string; body?: { attemptsLeft?: number } } | null;
    switch (e?.code) {
        case 'CODE_INVALID': {
            const left = e.body?.attemptsLeft;
            return typeof left === 'number' && left > 0 ? { key: 'errorInvalid', values: { count: left } } : { key: 'errorLocked' };
        }
        case 'CODE_EXPIRED':      return { key: 'errorExpired' };
        case 'CODE_LOCKED':       return { key: 'errorLocked' };
        case 'SIGNUP_EXPIRED':    return { key: 'errorSignupExpired' };
        case 'RESEND_TOO_SOON':   return { key: 'errorTooSoon' };
        case 'RATE_LIMITED':      return { key: 'errorTooMany' };
        case 'EMAIL_UNAVAILABLE': return { key: 'errorUnavailable' };
        case 'EMAIL_TAKEN':       return { key: 'errorTaken' };
        case 'VALIDATION_ERROR':  return { key: 'errorFormat' };
        default:                  return { key: 'errorGeneral' };
    }
}
