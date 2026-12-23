/**
 * Where a flow that bounced through this site should go back to.
 *
 * Two screens need this — the sign-in form, and the OIDC consent screen — and both are places
 * where getting it wrong is an open redirect that a partner's link can aim anywhere. One
 * implementation, so the two cannot drift apart on the part that matters.
 *
 * The rule: follow it only if it resolves to this same origin, otherwise go home. The origin
 * comparison is the guard, not a leading `/`. A fully-qualified URL has to be accepted because
 * that is the shape api-v2's `/oauth/authorize` sends, and `new URL` already folds the usual
 * tricks — `//host`, `/\host`, a scheme-relative URL — into an origin that fails the check.
 */
export function sameOriginTarget(raw: string | null | undefined, origin: string): string {
    if (!raw) return '/';
    try {
        const url = new URL(raw, origin);
        if (url.origin !== origin) return '/';
        return (url.pathname || '/') + url.search + url.hash;
    } catch {
        return '/';
    }
}

/**
 * Whether a target belongs to api-v2 rather than to Next.
 *
 * api-v2 is served under /api on this same origin, so a return target can point at a route
 * Next does not own. The locale-aware router would prefix it with a locale and 404 — it has to
 * be a real navigation instead.
 */
export function isApiTarget(target: string): boolean {
    return target.startsWith('/api/');
}
