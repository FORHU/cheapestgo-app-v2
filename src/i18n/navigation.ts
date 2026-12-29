import { createNavigation } from 'next-intl/navigation';
import { linkRouting } from './routing';

/**
 * Locale-aware replacements for next/link and next/navigation.
 *
 * They have the same API as the originals, so a call site only changes its
 * import. What they add is the locale prefix: a `<Link href="/deals">` rendered
 * on /ko/about navigates to /ko/deals rather than dropping to English. That is
 * the whole point of ADR-0015 - the language belongs to the URL, so a link
 * someone shares carries it, and a crawler stays in one language across the site.
 *
 * Link and useRouter also report each move to another page as it is asked for,
 * for the bar across the top of the screen while the next page loads - which is
 * why they come from a client file of their own (./navigationClient).
 *
 * On a build locked to a language other than English (AirangGo), no link carries a prefix:
 * that language is served at the root there. See `linkRouting`.
 *
 * Import these everywhere under app/[locale]. Routes outside the locale segment
 * (/admin) keep next/navigation: they are staff-facing and English-only.
 */
export const { redirect, permanentRedirect, usePathname, getPathname } = createNavigation(linkRouting);
export { Link, useRouter } from './navigationClient';
