# Golf is Deemples-only: our own booking is kept, not shown

**Date:** 2026-12-29 · **Status:** approved design · **Builds on:** `2026-12-23-golf-deemples-partner-design.md` (replaces its §7.4 picker behaviour and the golf search's date and players)

## 1. Why

Our golf offers are affiliate offers. A golfer books and pays on Deemples, and we are paid a share of the booking. Golfers must not book golf on our own site.

The user's decisions (2026-12-29):

| # | Question | Decision |
|---|---|---|
| 1 | Our own courses and our own booking | Kept in the code, **not shown** in the app. Nothing is deleted. |
| 2 | How much of golf stays on our site | The golf **search sends the golfer straight to Deemples**. The golf list still opens our course page, which shows Deemples' tee times and prices and one **Book on Deemples** button. Golfers no longer pick a time on our site. |
| 3 | The date and number of players | **The golf search stops asking for them.** Deemples' site cannot take them from a link today (§7), so links carry the course only. |
| 4 | Admin golf screens | **Kept** for staff. |

## 2. The switch: `ownGolfVisible()`

New in `src/shared/lib/features.ts`, read from `NEXT_PUBLIC_SHOW_OWN_GOLF`.

- `true` shows our own golf. Anything else, unset included, hides it **in every environment**, local development and the test run too. This differs from `golfVisible()`, which shows golf by default in development. Our own golf was seen in local development and is not meant to be shown anywhere.
- Added to the `Dockerfile` as a build arg and passed by `deploy-dev.yml` from `vars.NEXT_PUBLIC_SHOW_OWN_GOLF`, the same way as `NEXT_PUBLIC_SHOW_GOLF`. A deployment can then bring our own golf back without a code change.
- `golfVisible()` keeps its meaning (whether this deployment sells golf) and gains one rule: **false on an AirangGo deployment while `ownGolfVisible()` is false.** Deemples' courses are CheapestGo-only (api-v2 ADR-0007), so AirangGo would otherwise show a golf tab with no courses. The brand is `DEPLOYMENT_BRAND_NAME` from `shared/lib/brand.ts`. A brand preview (`?brand_preview=airanggo`) on a CheapestGo dev server does not change it.

## 3. Where our own golf stops showing

With `ownGolfVisible()` false:

| Place | What changes |
|---|---|
| Golf list (`/golf`), the landing page's golf search, the suggestion after a hotel booking (`trip-next-steps`) | All read the list through `fetchGolfCatalogue`, which keeps only partner courses (`partner != null`). Its countries are the partner courses' countries. With a country asked, it asks api-v2 for the whole list and narrows it in the app, because api-v2's countries include ours. |
| A course page for one of our own courses (`/golf/[slug]`) | Not found: the server lookup treats it as missing, and `fetchGolfCourse` rejects with `status: 404`, which the course view already shows as missing. The page title is the generic golf title. |
| Our booking form (`/golf/[slug]/book`) | Not found. |
| Our booking page (`/golf/bookings/[reference]`) | Not found. |
| Trips | No Golf tab, and our golf bookings are not fetched. |
| Admin golf screens | No change (decision 4). |

Nothing under `features/golf` that belongs to our own booking is deleted or changed: the booking form, the booking page, the quote, the extras and their tests stay as they are. They work again as soon as the switch is on.

## 4. The golf search

- The sentence becomes **"Tee off at [course]."** The date and players tokens, their panels and the code behind them are removed from `golf-sentence.tsx`.
- **GO on a partner course** goes to `/go/deemples?to=<the course's book link>&from=golf_search` **in the same tab**. The hand-off page adds our tags and sends the golfer on to the course's Deemples page. GO records `referral_link_clicked` the way Book on Deemples does, with placement `golf_search`.
- **GO on one of our own courses** (only possible with the switch on) opens our course page, `/golf/[slug]`, where the golfer picks the day and party.

## 5. The course page of a partner course

- **Kept:** photos, details, the day strip, the players picker, and the day's tee times with time, holes (when a day mixes them), spots left and price per player. A time the party is too small for still says "2 players minimum".
- **Changed:** tee times are shown, not picked. They are no longer buttons, and the address carries `date` and `players` only. An old link's `time=dm-…` is ignored.
- **One Book on Deemples button**, always shown under the times: for a day with times, a day without (this replaces the dead end where a course with no open days only said "try another date"), and the error state as today. It opens `/go/deemples?…&from=course_page` in a new tab, as today. Under it: "You'll pick your tee time and pay on Deemples." No currency: a course's currency is the visitor's display currency when api-v2 could convert its prices, and with no time picked there is no other source of Deemples' own.
- **Removed:** the picked time's summary (`PartnerOfferSummary`: total for the party, "Deemples charges …", paid at the course, price groups, the note) and the "pick a time" hint. api-v2 still sends those details; the app no longer shows them. Deemples shows them before the golfer pays.
- **Our own course pages (switch on) do not change.**

## 6. Links to Deemples

- They carry **the course only**, the course page link api-v2 already sends (`partner.bookUrl`), plus our tags: `utm_source=cheapestgo&utm_medium=referral&utm_content=<placement>`.
- **New placement `golf_search`**, next to `course_page`, in `REFERRAL_PLACEMENTS` and Deemples' allowed placements. Deemples' monthly report then tells the search apart from the course page.

## 7. What Deemples' site can take (checked on the sandbox, 2026-12-29)

- The course page ignores `date`, `players` and similar parameters in its link. It always opens on today.
- Its booking form (`date`, `players`, `tee_time`, `tee_time_id`) posts to `/my/game/reservation` with a CSRF token from the golfer's own Deemples session. A link from our site cannot fill it in or skip it.
- The home page search takes a club or city name and filter chips only.

**Question for Daleen (adds to the earlier spec's §13):** could the course page read `date` (YYYY-MM-DD) and `players` (1–4) from its link, the names its own booking form uses? If they do, the golf search can ask for them again and pass them on, with no other change here.

## 8. What does not change

- **api-v2.** It still lists our own published courses and still takes quotes and bookings for them if called directly. Production has no published courses of ours. Staff should not publish any while our own golf is hidden.
- **The Flutter app.** `mirrored-screens.json` lists only the About page, so no mobile pull request is required (ADR-0008). Mobile golf is separate and hidden in release builds (ADR-0009). Tell the mobile team about this decision.

## 9. Records

- New `docs/adr/0010-golf-is-deemples-only.md`: our own golf booking is kept and not shown, why it is hidden rather than deleted, and the AirangGo rule.
- `CONTEXT.md`: golf is sold through Deemples only. Our own courses and booking are kept and hidden.
- Locales `en`, `ko`, `ja`, `zh`: the shorter search sentence and the new note under Book on Deemples. Strings that nothing uses any more are removed. New strings go in `NEEDS_NATIVE_REVIEW.md`.
- The 2026-12-23 spec gets a line at the top pointing here for §7.4 and the golf search.

## 10. Testing

Unit (vitest):
- `ownGolfVisible`: hidden when unset in production, development and test; hidden on `false`; shown on `true`.
- `golfVisible`: false on AirangGo with our own golf hidden; true on AirangGo with it shown; CheapestGo unchanged.
- `fetchGolfCatalogue` with the switch off: partner courses only; countries from them; a country asked is narrowed in the app; api-v2 is asked without a country. With it on: as today.
- `fetchGolfCourse` with the switch off rejects one of our own courses with `status: 404` and returns a partner course.
- Golf pages: an own course page, the booking form and the booking page are not found with the switch off.
- Trips: no Golf tab and no golf booking call with the switch off.
- Golf search: only the course token. GO on a partner course goes to the `/go/deemples` link with `from=golf_search` and records the click. GO on our own course opens our course page.
- Tee-time picker on a partner course: times are not buttons; Book on Deemples is shown on a day with times, a day without and the error state; the note; no `time` in the address; the minimum still shows.
- Referrals: `golf_search` is accepted and becomes `utm_content=golf_search`.
- The existing tests of our own booking (book view, booking view, own-course picker) pass unchanged.

Manual QA:
- Local, with the API on the Deemples sandbox (`GOLF_PARTNER=deemples`):
  - the list shows partner courses only;
  - GO lands on the sandbox course page with our tags in the same tab;
  - a course page shows times and the button, and the button opens the sandbox page in a new tab;
  - one of our own course pages, `/golf/x/book` and a booking page are not found;
  - Trips has no Golf tab.
- With `NEXT_PUBLIC_SHOW_OWN_GOLF=true`, our own courses and booking are back.
