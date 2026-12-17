import { http } from '@/shared/lib/http';

/**
 * The consent half of api-v2's OIDC provider.
 *
 * Only the grant is here. Everything else in the flow — authorize, token, userinfo — happens
 * between the partner and api-v2 and never touches this app: the browser is only ever passing
 * through. This one call exists because consent is the single step that needs a person to look
 * at something and agree, which is a page, not an API.
 *
 * `http` sends the session cookie (`credentials: 'include'`), and api-v2 reads it to decide who
 * is granting. So the grant is attributed to whoever is actually signed in, not to whatever
 * this page claims — the page cannot consent on someone else's behalf.
 */
export const oauthApi = {
    grantConsent: (clientId: string, scope: string) =>
        http.post<{ success: boolean }>('/oauth/consent', { client_id: clientId, scope }),
};
