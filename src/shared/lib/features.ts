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
    const shown = process.env.NEXT_PUBLIC_SHOW_GOLF;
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
