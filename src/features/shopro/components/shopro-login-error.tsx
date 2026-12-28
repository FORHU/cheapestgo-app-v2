'use client';

import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';

/** api-v2's `shopro_<category>` codes (routes/shopro.route.ts), as message keys. */
export const MESSAGES: Record<string, string> = {
    shopro_denied:      'errorDenied',
    shopro_state:       'errorState',
    shopro_expired:     'errorCallbackExpired',
    shopro_config:      'errorConfig',
    shopro_invalid:     'errorConfig',
    shopro_unavailable: 'errorUnavailable',
    shopro_banned:      'errorBanned',
    shopro_staff:       'errorStaff',
    shopro_failed:      'errorGeneral',
    shopro_linked_elsewhere:   'errorLinkedElsewhere',
    shopro_already_linked:     'errorAlreadyLinked',
    shopro_connect_signed_out: 'errorConnectSignedOut',
    shopro_unconfirmed:        'connectNeedsConfirm',
};

/**
 * Why a SHOPRO sign-in ended back here, with the reference api-v2 recorded it under.
 *
 * Every failed SHOPRO sign-in lands on `/login?error=shopro_<category>&ref=<trace>` (a failed
 * "Connect SHOPRO" on `/account?error=…`, which `ShoproConnectSection` shows with `MESSAGES`). The
 * reference is what support looks up in the audit table, so it is shown, not hidden.
 */
export function ShoproLoginError() {
    const params = useSearchParams();
    const t = useTranslations('auth.shopro');
    const tAll = useTranslations();
    const error = params.get('error') ?? '';
    // Google's own refusal lands here too: an address Google has not verified does not open an
    // account somebody else may hold the password to (api-v2 `secureGoogleSignIn`).
    if (error === 'oauth_unverified_email') {
        return (
            <div role="alert" data-testid="google-login-error"
                 className="mb-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300">
                <p>{tAll('auth.signIn.googleUnverified')}</p>
            </div>
        );
    }
    if (!error.startsWith('shopro_')) return null;

    const ref = params.get('ref');
    return (
        <div role="alert" data-testid="shopro-login-error"
             className="mb-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300">
            <p>{t(MESSAGES[error] ?? 'errorGeneral')}</p>
            {ref && /^[0-9a-f]{12}$/.test(ref) && <p className="mt-1 text-xs opacity-80">{t('reference', { ref })}</p>}
        </div>
    );
}
