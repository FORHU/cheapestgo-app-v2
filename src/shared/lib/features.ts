import { canonicalBrandName } from '@/shared/lib/brand';

/**
 * Things that are built, and whether this deployment sells them.
 *
 * Not the brand profile, which says what a brand *is* — this says what is finished enough to
 * put in front of a paying visitor. The difference matters when the answer is "yes here and
 * no there" rather than "yes for CheapestGo and no for AirangGo".
 */

/**
 * Golf: built, and not on sale in production yet.
 *
 * Every course, booking and admin screen stays in the codebase and keeps working on staging,
 * which is the point — the way to look at it is to open the staging domain, not to run a
 * branch locally. Production simply offers no way in: no stage on the landing, no tab in the
 * search bar, and `/golf` answers as though it were not a page.
 *
 * Read from `NEXT_PUBLIC_SHOW_GOLF`, and **hidden unless a deployment says otherwise**. A
 * forgotten variable therefore hides it, which is the safe direction for something not ready
 * to sell; the opposite default would put it in front of customers the first time somebody
 * stood up a new production environment and did not know to switch it off.
 *
 * Local development and the test run are the exception and show it without configuration, so
 * that working on golf — or asserting how it behaves — does not require remembering a variable
 * that exists only to hide it. Note that a *staging* build is a production build as far as
 * Node is concerned, so staging is a deployment that opts in rather than one that inherits
 * the development default. That is the intended reading: staging shows golf because somebody
 * set the variable, not by accident of how it was built.
 *
 * `process.env.NEXT_PUBLIC_*` is read directly rather than through `env.ts` because Next
 * inlines it at build time only when it appears literally, and this has to hold on the client
 * as well as the server.
 */
export function golfVisible(): boolean {
    // Golf is sold through Deemples, whose courses are CheapestGo's only (api-v2 ADR-0007): with our
    // own courses hidden too, AirangGo has none to sell (ADR-0010).
    if (!ownGolfVisible() && canonicalBrandName(process.env.NEXT_PUBLIC_BRAND_NAME) === 'AirangGo') return false;
    const shown = process.env.NEXT_PUBLIC_SHOW_GOLF;
    if (shown === 'true')  return true;
    if (shown === 'false') return false;
    return process.env.NODE_ENV !== 'production';
}

/**
 * Our own golf courses and booking: built, kept, and not shown (ADR-0010).
 *
 * Golf is sold through Deemples: its golfers pick a tee time and pay on Deemples' site, and we are
 * paid a share. So our own courses, our booking form, a booking's page and My Bookings' Golf tab
 * are left out wherever this is false. Nothing is deleted: a deployment that sets
 * `NEXT_PUBLIC_SHOW_OWN_GOLF=true` has them all back.
 *
 * Hidden unless `true` **in every environment**, local development and tests included, unlike the
 * switches around it: our own booking is not part of the product, and it was seen in local
 * development and taken for the real thing. Working on it means setting the variable on purpose.
 */
export function ownGolfVisible(): boolean {
    return process.env.NEXT_PUBLIC_SHOW_OWN_GOLF === 'true';
}

/**
 * "Continue with SHOPRO": built, and offered only where SHOPRO sign-in is set up.
 *
 * The button is AirangGo's alone (`shoproService`), and it is a link to api-v2's
 * `/auth/shopro/start` — which answers 404 until that deployment's SHOPRO_* settings are in.
 * Shown before then, every press would land on a "not found" page. So a deployment turns it on
 * once its API holds SHOPRO's credentials: dev.airanggo.com against SHOPRO's QA client, and
 * airanggo.com once SHOPRO's production client is live.
 *
 * Read from `NEXT_PUBLIC_SHOPRO_SIGN_IN`, hidden unless a deployment says otherwise, and shown
 * without configuration in local development and the test run — the same reading, and the same
 * reasons, as `golfVisible` above. A build arg in the Dockerfile for the same reason too.
 */
export function shoproSignInVisible(): boolean {
    const shown = process.env.NEXT_PUBLIC_SHOPRO_SIGN_IN;
    if (shown === 'true')  return true;
    if (shown === 'false') return false;
    return process.env.NODE_ENV !== 'production';
}

/**
 * Airport lounges (LoungePair): under the flight search results, on the page that compares one
 * airport's, on the flight confirmation and on the booking's page under My Trips. LoungePair confirmed
 * the first on 2026-12-18; the rest came after. A deployment says when it shows them, since it also needs an api-v2 with
 * LOUNGE_PROVIDER=loungepair behind it.
 *
 * Read from `NEXT_PUBLIC_SHOW_LOUNGES`, by golf's rules above: `true` shows, `false` hides, and
 * unset hides on a production build (staging included) and shows in local development and tests.
 */
export function loungesVisible(): boolean {
    const shown = process.env.NEXT_PUBLIC_SHOW_LOUNGES;
    if (shown === 'true')  return true;
    if (shown === 'false') return false;
    return process.env.NODE_ENV !== 'production';
}

/**
 * Klook's offers on the hotel search (Travelpayouts): the map bar's Klook menu and the "Recommended
 * Referrals" section under the list. Each sends the traveller to Klook, so a deployment turns them on
 * once it means to, and once its api-v2 holds the Travelpayouts values that credit the click.
 *
 * Read from `NEXT_PUBLIC_SHOW_KLOOK`, by golf's rules above: `true` shows, `false` hides, and unset
 * hides on a production build (staging included) and shows in local development and tests.
 */
export function klookVisible(): boolean {
    const shown = process.env.NEXT_PUBLIC_SHOW_KLOOK;
    if (shown === 'true')  return true;
    if (shown === 'false') return false;
    return process.env.NODE_ENV !== 'production';
}

/**
 * Aviasales' fares on the flight search (the "Recommended Referrals" under the flight offers). The
 * section already hides when api-v2 has no Travelpayouts values; this is the deployment's own say,
 * so the fares appear only where someone chose to show them.
 *
 * Read from `NEXT_PUBLIC_SHOW_FLIGHT_REFERRALS`, by golf's rules above: `true` shows, `false` hides,
 * and unset hides on a production build (staging included) and shows in local development and tests.
 */
export function flightReferralsVisible(): boolean {
    const shown = process.env.NEXT_PUBLIC_SHOW_FLIGHT_REFERRALS;
    if (shown === 'true')  return true;
    if (shown === 'false') return false;
    return process.env.NODE_ENV !== 'production';
}
