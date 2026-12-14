import { useAuthStore } from '@/shared/stores/auth.store';

/** The bookings page: the footer's "Manage booking", the header's "Bookings", the phone bar's trips tab. */
export const TRIPS_PATH = '/trips';

/**
 * Sign in, then on to the bookings page. `redirect` is the parameter the sign-in page reads
 * (`returnPath` in use-auth.ts), which also puts the visitor's language back on the path.
 */
export const TRIPS_SIGN_IN_HREF = `/login?redirect=${encodeURIComponent(TRIPS_PATH)}`;

/** The session check has come back and found nobody signed in. Not yet known is not signed out. */
export function isSignedOut(state: { user: unknown; isLoading: boolean }): boolean {
    return !state.isLoading && !state.user;
}

/**
 * Where a link to the bookings page goes: straight to sign-in for a visitor already known to be
 * signed out, so they never pass through a page with nothing to show them; the page itself for
 * someone signed in, or while that is still being checked.
 *
 * A link rather than the page deciding, because a link that is prefetched (production, static
 * pages) opens without asking the server, so the page would be drawn before it could send anyone
 * on. The page still does (`TripsList`), for an address typed in or a link followed before the
 * session check is back.
 */
export function useBookingsHref(): string {
    const signedOut = useAuthStore(isSignedOut);
    return signedOut ? TRIPS_SIGN_IN_HREF : TRIPS_PATH;
}
