# Golf: Deemples partner courses (affiliate, "Option B")

> **Superseded in part (2026-12-29):** golf is Deemples-only and our own booking is kept and hidden. The golf search asks only for the course and goes straight to Deemples, and a Deemples course's tee times are shown, not picked. See `2026-12-29-golf-deemples-only-design.md` and ADR-0010.

- **Date:** 2026-12-23
- **Status:** design agreed in conversation; this spec is awaiting review
- **Repos:** api-v2 and app-v2
- **Build branch:** `feat/golf-deemples` in both repos. It sits on top of `feat/airport-lounges`, because it needs the `/go/[partner]` redirect page, which is not on main yet.
- **Builds on:**
  - the 2026-11-04 golf specs (catalogue, tee times, v2 design);
  - app-v2 ADR-0009 (golf is built but not sold in production);
  - the LoungePair work (the provider pattern in api-v2 `src/lib/lounges/` and the app's `/go/[partner]` page).

## 1. What we are building

Deemples is a golf booking site for Southeast Asia. Under their affiliate offer ("Option B"), we show their courses, tee times and prices, read from their partner API. When a golfer presses **Book**, we send them to the course's page on deemples.com with our referral tags. The golfer books and pays there. Deemples pays us a share of what we send them.

Deemples courses join the golf service we already have. They appear in the same list, search and course pages as our own courses, under the same on-sale switch. Our own courses and our own booking flow do not change.

## 2. Decisions made

| # | Question | Decision |
|---|---|---|
| 1 | Which Deemples courses show? | All of them, automatically, with no curation by the team. |
| 2 | How does it go live? | Through the existing golf switch (`NEXT_PUBLIC_SHOW_GOLF`, app-v2 ADR-0009). There is no separate Deemples switch. |
| 3 | Which brands show them? | CheapestGo only for now. AirangGo keeps showing only our own courses. This is a deliberate exception to "both brands sell the same catalogue" (see §11, ADR). |
| 4 | When do we fetch Deemples data? | When pages ask for it. api-v2 calls Deemples at request time and keeps short-lived copies in Redis. Nothing changes in the database, and there is no nightly import. Sandbox keys now; live keys and URLs arrive later as settings only. |
| 5 | How does booking feel? | The golfer picks a time on our page and sees the group's total, then presses **Book on Deemples**. On Deemples they pick the time again. This is an accepted cost. |
| 6 | Indoor golf venues? | Show them, with an **Indoor golf** label and no hole count. |

## 3. The deal, in short

- We use Deemples' read endpoints only: courses, available dates, tee times.
- **Book** opens the course page on deemples.com with `utm_source=cheapestgo&utm_medium=referral&utm_content=<placement>`.
- Attribution is last click. Deemples pays up to 5% of booking value each month, in USD, once a small minimum is reached (about USD 100). No deposit is needed.
- Deemples needs our payout bank details. They issue live keys once our live domain is confirmed.

## 4. What Deemples' API gives us

**The guide is confidential.** The Partner API guide (PDF) must not be committed to either repo, shared, or quoted. Test fixtures are invented data in the documented shape. Responses saved from the sandbox stay out of the repos.

### Calls we make (read only)

| What | Call |
|---|---|
| Every course | `GET /api/partners/v1/courses` |
| Open days in a month, with that day's price per player | `GET /api/partners/v1/courses/{courseId}/tee-times/available-dates?month=YYYY-MM` |
| One day's tee times | `GET /api/partners/v2/courses/{courseId}/tee-times?date=YYYY-MM-DD` |

The booking endpoints (create, read, change a game) belong to Option A. **We never call them.**

### Signing and limits

- Every call sends two headers:
  - `origin`: our registered origin, as a host name.
  - `access-token`: a hex HMAC-SHA256 of `{publicKey}-{DD-MM-YYYY}`, signed with the secret key. The date is today's date **in UTC**, so the token changes at UTC midnight.
- Answers come in the envelope `{ status, message, data }`. `status: false` means an error.
- The guide states a limit of 60 calls a minute. The sandbox reports 100.

### What the sandbox data looks like (measured 2026-12-23)

- **Courses.** About 280 courses in Malaysia, Thailand, Vietnam, Singapore, Indonesia and Brunei. The full list is about 590 KB.
  - Each course has: id, name, address text, city (empty for about 1 in 9), country code, currency, an approximate price, a UTC offset like `+8`, a type (`standard` or `indoorGolf`), photos (1–35, never none) and a set of facility flags.
  - **Missing:** a slug, a hole count, par, and a description.
  - 18 venues are indoor golf. They have no city.
- **Prices** arrive as strings. Some contain thousands separators (`"5,800"`).
- **Available dates.** These are sparse: courses close on some weekdays.
- **Tee times.** These arrive in no particular order. Each tee time has:
  - holes, capacity, players still free, and a **minimum party size** (often 2);
  - one or more **price tiers** (usually one; sometimes, for example, residents and visitors);
  - **add-ons**. Each add-on is either included, paid online, or paid at the course. It is either required or optional, and some are shared between N players (a cart shared by 2, for example);
  - a free-text note.
- Per hole count, a course may set a **surcharge for an odd player** (the player who rides a shared cart alone).
- For tee times we checked, the price for the day equals the top tier plus the required add-ons paid online.

### Course pages on the sandbox site

- **Address.** Malaysian courses live at `/my/course/{slug}`. Courses in other countries live at `/{code}-en/course/{slug}`, for example `/th-en/…` or `/vn-en/…`.
- **Wrong country paths.** `/th/course/…` (the form given in Deemples' email) redirects to a broken address. `/my/course/…` for a Thai course redirects to the right page, **but the redirect drops our utm tags**. So we must link straight to the right address.
- **Slugs.** The slug that works is the one in the course's photo file names (`…/courses/{slug}-{digits}.webp`). That slug differs from the slugified name for about 1 course in 10.
- **No pre-filling.** A course page cannot be opened on a chosen date or for a chosen party size.

## 5. How it fits together

```
browser ─► app-v2 /golf pages ─► api-v2 /api/v2/golf/…
                                   ├─ GolfService: our courses (Postgres) + partner courses
                                   └─ GolfPartnerService ─► Deemples read API   (keys stay in api-v2)

Book on Deemples ─► app-v2 /go/deemples?to=<course page>&from=course_page   (new tab)
                    └─► deemples.com course page + utm tags
```

Deemples is called only from api-v2. The browser never sees the keys.

## 6. api-v2

### 6.1 Settings

| Variable | Meaning |
|---|---|
| `GOLF_PARTNER` | `off` (the default), `deemples` or `mock` |
| `DEEMPLES_API_URL` | The sandbox URL from Deemples' email now; `https://api.deemples.com` when live |
| `DEEMPLES_SITE_URL` | The site that **Book** opens. This is the sandbox site now (the same host as the sandbox API) and `https://deemples.com` when live. |
| `DEEMPLES_ORIGIN` | The registered origin, now `v2.cheapestgo.com` |
| `DEEMPLES_PUBLIC_KEY` | Secret setting; never logged |
| `DEEMPLES_SECRET_KEY` | Secret setting; never logged |

- Add the variables to `src/config.ts` (zod) and the names to `.env.example`, next to the lounge settings.
- **Partner courses are off unless all of these hold:**
  - the brand is CheapestGo (`canonicalBrandName(BRAND_NAME)`);
  - `GOLF_PARTNER` is `deemples` (with all five `DEEMPLES_*` values set) or `mock` (with `DEEMPLES_SITE_URL` set, so mock Book links never reach the real deemples.com).
- When a setting is missing or the brand is wrong, the service warns once and stays off. This follows `loungeProvider()`.

### 6.2 Units

These follow the lounges layout.

| File | Does |
|---|---|
| `src/lib/golf/partner/types.ts` | Our own shapes for a partner's course, open days and day of tee times. Nothing Deemples-specific leaks past the client. |
| `src/lib/golf/partner/deemples.ts` | The Deemples client: signs, calls, times out, checks every answer with zod, and drops bad items with a reason. It also pauses after refusals. |
| `src/lib/golf/partner/normalize.ts` | Turns Deemples data into our shapes: course mapping, slugs, the Book address, prices. Pure functions. |
| `src/lib/golf/partner/mock.ts` | Invented data: a few courses in two countries, one indoor venue, and one course whose tee times always fail. Its Book links use `DEEMPLES_SITE_URL`. |
| `src/lib/golf/partner/provider.ts` | `golfPartner()`: picks off, mock or Deemples, checks the brand and warns once. |
| `src/lib/golf/partner/budget.ts` | The shared per-minute call counter (§6.9). |
| `src/services/golfPartner.service.ts` | Caching and one-request-at-a-time, used by `GolfService` and `GolfTeeTimesService`. |

### 6.3 Signing and calling

- **Signing.** The token is computed for each call from the current UTC date. It is cheap, and there is nothing to go stale at midnight. If a call is refused with 401, the client signs again and retries once; this covers a call made just before UTC midnight. A second 401 pauses the client.
- **Headers.** `origin`, `access-token` and `accept: application/json`.
- **Timeouts.** 10 s for the course list, 5 s for open days and tee times.
- **Pauses.** After 401, 403 or 429, the process makes no calls for 60 s (as `PAUSE_MS` does for LoungePair).
- **Parsing.** Each course and each tee time is checked on its own. One bad item is dropped and logged with its reason; the rest are kept.

### 6.4 Mapping a Deemples course to our `GolfCourse`

| Field | Value | Notes |
|---|---|---|
| `id` | `deemples:{id}` | Cannot collide with our UUIDs |
| `slug` | See §6.5 | |
| `name` | name, trimmed | |
| `country` | Display name from the country code | MY Malaysia, TH Thailand, VN Vietnam, SG Singapore, ID Indonesia, BN/BRN Brunei. Another code uses Deemples' own country text. |
| `city` | city, or `''` | The app joins place parts without empty ones (§7.2) |
| `address` | address text, or `null` | |
| `description` | `''` | Deemples sends none; the About section hides |
| `holes` | `null` | The course list has no hole count. **`holes` becomes nullable in the answer.** Our own courses always have a number. |
| `par` | `null` | |
| `greenFeeFrom` | The approximate price as a number | Separators removed. `null` unless positive. Converted like our own fees. |
| `currency` | The course's currency | |
| `imageUrls` | Every photo | The list answer keeps only the first (the cover) to stay small |
| `amenities` | Facilities flagged true, mapped as: caddies→`caddie`, buggies→`cart`, coaches→`lessons`, driving_range, putting_green, restaurant, pro_shop, night_golf | Other facilities are not shown ("Golf Club" is unclear) |
| `status` | `published` | |
| `createdAt`, `updatedAt` | When we fetched the list | |
| `timezone` | `+8` → `Etc/GMT-8`, `+7` → `Etc/GMT-7` | IANA writes the sign the other way round. A course whose offset can't be read is dropped. |
| `bookingWindowDays` | 60 | |
| `freeCancelHours` | 0 | Only our own checkout shows it; partner courses never reach it |
| `scheduleCount` | 0 | |
| `bookable` | `true` | |
| **`venue`** (new) | `indoor` for `indoorGolf`, otherwise `course` | Our own courses: always `course` |
| **`partner`** (new) | `{ id: 'deemples', name: 'Deemples', bookUrl }` | Our own courses: `null` |

A course without an id, name, currency or readable offset is dropped, with a logged reason.

### 6.5 Slugs and the Book address

1. **Deemples slug.** Take the cover photo's file name, `…/{slug}-{digits}.{ext}`. Use `{slug}` if it is a clean slug (`^[a-z0-9]+(-[a-z0-9]+)*$`).
2. **Fallback.** With no such photo name, slugify the course name for our page. The Book address then falls back to the country's home page on Deemples, because we cannot be sure of the course page.
3. **Two Deemples courses with one slug.** Order them by Deemples id. The first keeps the slug; the rest get `-2`, `-3`, and so on, in our page address only.
4. **Book address.** `{DEEMPLES_SITE_URL}/{countryPath}/course/{deemplesSlug}`, where `countryPath` is `my` for Malaysia and the lower-case code plus `-en` elsewhere (`th-en`, `vn-en`, `sg-en`, `id-en`, `brn-en`). We link to the final address directly, because the redirect drops our tags. The address carries no tags; the app adds them (§7.5).
5. **Clash with our own course.** If a partner course has the same page slug as one of our published courses, or the same name and country, we treat it as the same course. Ours shows and the partner's is hidden, with a log line. This is decided when lists are merged (§6.6), so it follows our catalogue as it changes.

### 6.6 The course list: cached copy and merge

**Where the copy lives**
- Each api-v2 process keeps the mapped Deemples list **in memory**.
- **Redis** holds the last good copy for 7 days (key `golf:partner:deemples:courses:v1`), so a restart starts warm.

**When it refreshes**
- **Fresh** for 6 hours. The guide allows a daily refresh.
- **Stale:** answer with the copy at once and refresh in the background, one refresh per process at a time.
- **No copy anywhere** (first start, Redis empty): wait for Deemples for up to 10 s. If that fails, answer with our own courses only and don't ask again for 60 s.

**`GolfService.listPublished(opts)`**
- Our published courses as today, plus the partner courses that survive the clash rule.
- The `country` filter applies to both.
- Sorted by name.
- `countries` is the union of both lists, sorted.
- Partner courses carry their cover photo only.
- Fees are converted with the existing `inCurrency`.

**`GolfService.getPublished(slug, currency)`**
- Our own published course first.
- Otherwise the partner course whose page slug matches, unless the clash rule hides it.
- Otherwise `null` (404). Partner courses carry all their photos here.

### 6.7 Tee times for a partner course

`GolfTeeTimesService.availability(slug, { date, players, currency }, now)` finds the course as `getPublished` does. Our own courses take today's path unchanged. A partner course takes this path:

1. **Window.** Today, on the course's clock, through today + 59 days.
2. **Open days.**
   - Ask for available dates for every month the window touches (2–3 calls).
   - Each month is cached for 30 min in Redis: `golf:partner:deemples:dates:{courseId}:{YYYY-MM}`.
   - The days inside the window become `openDates`.
   - If this fails, `openDates` is `null` (every day is pickable) and we carry on.
3. **Range.**
   - `firstDate` is the first open day; `lastDate` is the last open day.
   - With no open days, both are today.
   - If open days are unknown, the range is the whole window.
4. **The day.**
   - The asked `date` if it is inside the range; otherwise `firstDate`.
   - If the day is known to be closed, answer with no tee times, without calling Deemples.
5. **Tee times.**
   - Ask for the day: cached 5 min, `golf:partner:deemples:day:{courseId}:{date}`. The cache holds parsed data, not prices, because prices depend on party size and currency.
   - Drop tee times that have started. Sort by time.
   - Price each one (§6.8).
6. **Failure.** If the tee-time call fails, answer **503 `PARTNER_UNAVAILABLE`**.

**Each offer**

| Field | Value |
|---|---|
| `id` | `dm-{teeTimeId}` |
| `startsAt` | The day plus the time plus the course offset, as an ISO instant |
| `localTime` | `HH:MM` |
| `spotsLeft` | Players still free |

Plus `allInPerPlayer`, `currency` and `partner` (§6.10).

`dm-` ids can never enter our booking flow. Any id that is not a UUID already gets a 404 from the quote endpoint and a 422 from booking start. The plan adds a test for each.

### 6.8 Prices

**In the course's currency**
- **Tier.** Take the highest tier. When there are several (residents and visitors, for example), a visitor pays the highest, and every tier is listed in `priceGroups`.
- **Required add-ons paid online** are added per player. An add-on shared by N players counts as its price ÷ N.
- **Required add-ons paid at the course** are not added. They are listed in `payAtCourse`, in the course's currency, with how many players share each one.
- **Included add-ons** add nothing. **Optional add-ons** are ignored; the golfer can add them on Deemples.
- **Per player:** tier + online shares, rounded to 2 places.
- **Party total:** per player × players, plus the odd-player surcharge when the party is odd and the course sets one for that tee time's hole count.

**In the asked currency**
- Per player, party total and price groups are converted with the existing live-rate converter, rounded as `inCurrency` rounds.
- If conversion fails, everything stays in the course's currency, and `currency` says so.

**No fee.** We add no service fee or markup. This is Deemples' price.

**Self-check.** If a day's price in the available-dates answer is over twice the dearest per-player price of that day's tee times, or under half the cheapest (in the course's currency), log it. An exact match cannot be asked for: the sandbox showed on 2026-12-29 that Deemples prices a day from its own rate card, not always at one of its tee times (163 for a day of 163 and 102; 145 for 155, 145 and 100; 130 for 110 and 85). A price that far off means a misread number or currency. Its course list's price is the course's cheapest. This changes nothing on the page. It tells us early if we have read Deemples' pricing wrong.

A tee time we cannot price (no tiers) is dropped, with a logged reason.

### 6.9 Call budget, failures, logs

**Budget**
- A Redis counter per minute (`golf:partner:deemples:budget:{minute}`), shared by all processes, capped at **45 calls**. That leaves room under the guide's 60.
- Over the cap, an answer comes from cache when there is one. Otherwise the list falls back (§6.6) and tee times answer 503.
- If Redis can't be reached, the call goes ahead.

**Duplicates.** The same question asked twice at once makes one call (an in-flight map, as in `LoungesService`).

**Logs.** Lines start with `[golf-partner]`:
- list refreshed (kept and dropped counts);
- each dropped course or tee time, with its reason;
- clashes hidden;
- each failed call, with the kind of call, status and time taken;
- pauses;
- over budget;
- price self-check differences.

**Never logged:** keys, tokens, or the headers that carry them.

**No admin page** in this version.

### 6.10 Answer shapes

Every change is an addition, except that `holes` becomes nullable.

```ts
// GolfCourse (list and course answers)
holes:   number | null;                 // null: the partner doesn't say
venue:   'course' | 'indoor';
partner: { id: 'deemples'; name: string; bookUrl: string } | null;

// TeeTimeDay (GET /golf/courses/:slug/tee-times)
openDates: string[] | null;             // partner courses: days with tee times; ours: null

// TeeTimeOffer
partner: PartnerTeeTime | null;         // ours: null

interface PartnerTeeTime {
    minPlayers:  number;
    holes:       number | null;         // 0 from Deemples (indoor bays) becomes null
    partyTotal:  number;                // for the asked party, in the offer's currency
    local:       { currency: string; partyTotal: number };   // what Deemples will charge
    priceGroups: { label: string; perPlayer: number }[];      // only when Deemples has more than one tier
    payAtCourse: { label: string; amount: number; currency: string; sharedBy: number | null }[];
    note:        string | null;         // Deemples' own text, shown as plain text
}
```

Admin endpoints don't change. Partner courses never appear in the back office.

## 7. app-v2

### 7.1 Types

- `features/golf/types.ts` mirrors §6.10: `holes: number | null`, `venue` and `partner` on `GolfCourse`, `openDates` on `TeeTimeDay`, and `partner` on `TeeTimeOffer`.
- New `features/golf/lib/place.ts`: `coursePlace(c)` joins city and country with ` · `, skipping an empty city.

### 7.2 Where partner courses appear

These need no new code beyond the place line and the chips below:
- the golf list (`/golf`) and its country filter;
- the search Golf sentence (`golf-sentence.tsx`). Its course panel uses `coursePlace`, and its 60-day date limit comes from `bookingWindowDays`;
- the landing golf face (`useGolfCourses`);
- the tee-time link after a stay (`teeTimeLink` matches on city, so partner courses without a city never match).

**Course card** (`golf-course-card.tsx`):
- the place line uses `coursePlace`;
- the holes chip shows only when `holes` is a number;
- an **Indoor golf** chip shows for indoor venues;
- a muted **Tee times from Deemples** line shows for partner courses. It is a label, not a link; the card still opens our course page.

### 7.3 Course page

In `golf-course-view.tsx`:
- The hero place line uses `coursePlace`.
- The holes chip hides when `holes` is null. An **Indoor golf** chip shows for indoor venues.
- The About section hides when the description is empty.
- Address, photos and amenities show as today.
- Above the picker, partner courses show a short line: **Tee times and booking by Deemples.**

### 7.4 Tee-time picker for partner courses

`tee-time-picker.tsx` branches on `course.partner`. Our own courses don't change.

- **Day strip.** Days outside `openDates` are greyed and can't be picked (when `openDates` is not null).
- **Time chips.** These are also greyed when the party is smaller than the tee time's `minPlayers`, with the hint **"2 players minimum"**. When a day mixes hole counts, each chip shows its holes.
- **No quote call.** `fetchTeeTimeQuote` is our own checkout's and is skipped.
- **Summary** after picking:
  - time and holes (when known);
  - **Total for 2: …** (`partyTotal`);
  - **Deemples charges THB 11,600** when the shown currency is not the course's;
  - price groups (when there are several);
  - **Paid at the course:** each item with its amount and "shared by N";
  - Deemples' note, muted, as plain text.
- **Then:**
  - the line **You'll pick this time again on Deemples and pay there, in THB.**;
  - the button **Book on Deemples ↗**, which goes to `partnerRedirectHref('deemples', course.partner.bookUrl, locale, 'course_page')`. It opens a new tab with `rel="sponsored noopener"`.
- **Replaced lines.** Our checkout's lines (`chargedAfter`, `priceNote`) are swapped for the partner lines above.
- **Error state** (503 or no answer): today's message and **Retry**, plus **Book on Deemples ↗**, so a Deemples outage still lets golfers reach Deemples.

### 7.5 `/go/deemples`

Add to `REFERRAL_PARTNERS` in `features/referrals/lib/partners.ts`:

```ts
deemples: {
    name: 'Deemples',
    hosts: ['deemples.com', 'www.deemples.com', /* the sandbox site's host, until live */],
    paths: /^\/(?:my|[a-z]{2,3}-en)(?:\/course\/[a-z0-9-]+)?\/?$/,
    tracking: 'utm',
}
```

- **`tracking: 'utm'`.** The redirect page sets `utm_source=cheapestgo`, `utm_medium=referral` and `utm_content={placement}`. It replaces any utm values already in the address. It then leaves for Deemples as it does for LoungePair.
- **Allowlist.** Any other host or path is refused, as for every partner.
- **Placements.** `REFERRAL_PLACEMENTS` gains `course_page`.
- **The sandbox host** is allowed only until live keys arrive (§12).

### 7.6 Copy

New strings in `src/locales/{en,ko,ja,zh}.json`:
- Indoor golf
- Tee times from Deemples
- Tee times and booking by Deemples.
- {n} players minimum
- Total for {n}
- Deemples charges {amount}
- Paid at the course
- shared by {n}
- You'll pick this time again on Deemples and pay there, in {currency}.
- Book on Deemples

The plan names the keys and drafts the translations; the team checks them.

### 7.7 Analytics

Pressing **Book on Deemples** fires the existing `referral_link_clicked` event with partner `deemples` and placement `course_page`, as the lounge links do.

## 8. Brands and going on sale

- **api-v2** decides the brand rule (§6.1). AirangGo's api-v2 never calls Deemples, so AirangGo pages never see partner courses. The app needs no brand check.
- **The on-sale switch.** `golfVisible()` / `NEXT_PUBLIC_SHOW_GOLF` hides partner courses together with ours. While golf is hidden in production, Deemples courses are too.

## 9. When something fails

| What fails | What the golfer sees |
|---|---|
| Deemples is down, and we have a copy of the list | Partner courses from the copy (up to 7 days old) |
| Deemples is down, and we have no copy | Our own courses only |
| A partner course page while no copy exists | The existing "course not found" page |
| Open days can't be fetched | Every day in the window is pickable |
| Tee times can't be fetched (or we are over budget with nothing cached) | The error state, with **Retry** and **Book on Deemples ↗** |
| Price can't be converted | Prices in the course's own currency |
| One course or tee time is malformed | That one is left out; the others show |
| Wrong brand or missing setting | Our own courses only. api-v2 logs one warning. |

## 10. Testing

### api-v2 (vitest)

- **Signing**
  - The token uses the UTC date (07:00 on 24 Dec in Manila is 23 Dec in UTC).
  - It is a hex digest, checked against a fixed value computed for invented keys.
  - The headers are set.
  - A 401 is retried once with a new token.
- **Client**
  - Invented answers in the documented shapes parse.
  - `status: false` is an error.
  - 401/403/429 pause; a timeout fails the call.
  - A bad item is dropped with its reason.
- **Mapping**
  - Slug from the photo name, and the fallback.
  - Duplicate slugs.
  - Country names; empty city; indoor venue (`venue`, `holes: null`).
  - Amenities; offset → time zone; prices with separators.
  - Courses that are dropped.
- **Book address.** `my` versus `{code}-en`; the country home page as fallback.
- **Merge**
  - Name order; countries; the country filter.
  - A clash hides the partner course (by slug, and by name and country).
  - AirangGo → ours only; `GOLF_PARTNER=off` → ours only.
  - Stale copy answered, then refreshed; no copy → wait, then ours only; the 60 s back-off.
- **Availability**
  - `openDates` and the range; the default day.
  - A closed day makes no call.
  - Sorted; started times dropped; 503 on failure.
- **Prices**
  - Highest tier.
  - Online required add-ons, per player and shared.
  - Odd-player surcharge only for an odd party with a matching hole count.
  - At-the-course add-ons listed, not added; optional ones ignored.
  - Conversion failure → course currency.
  - The self-check log.
- **Budget**
  - Over 45 → cache or 503.
  - Redis down → the call goes ahead.
- **Our flow is untouched.** `dm-` ids are refused by the quote and booking-start endpoints.

### app-v2 (vitest + Testing Library)

- **Card:** place line without a city, the Indoor golf chip, no holes chip, the "Tee times from Deemples" line.
- **Course page:** Indoor golf chip, About hidden.
- **Picker (partner path)**
  - Closed days greyed; minimum-party hint.
  - No quote call; summary contents; the "Deemples charges" line only when the currencies differ.
  - The Book link: href, new tab, `rel`.
  - Error state with Retry and Book.
- **Redirect**
  - Deemples hosts and paths are allowed and others refused.
  - utm tags are added and replace old ones.
  - `course_page` is accepted.
- **Analytics:** the click event fires.

### Manual QA (sandbox keys, CheapestGo build)

- **Pages to check:**
  - the list and country filter;
  - an indoor venue;
  - a course with a 2-player minimum;
  - a course with pay-at-course extras;
  - an odd party at a course with a surcharge;
  - Book opening the right sandbox course page in a new tab, with the tags.
- **Every page at 360 px, in light and dark** (app-v2 ADR-0008).
- **Every page in ko, ja and zh.**
- **Builds and failures:**
  - An AirangGo build shows our courses only.
  - With `NEXT_PUBLIC_SHOW_GOLF` unset, golf is hidden.
  - With `DEEMPLES_API_URL` set to a bad address: the list falls back, and the picker shows Retry and Book.
- **Never open real deemples.com pages with our tags while testing.** That would log referral clicks.

## 11. Docs

- **api-v2 `CONTEXT.md`:**
  - add **Partner Course**: a course whose tee times, prices and booking belong to a partner. We show it and send golfers to the partner to book. It is never in our database or our bookings;
  - amend **Golf Course**: "no supplier behind a course" now applies to our own courses only.
- **api-v2 ADR-0007:** *Deemples courses are shown on CheapestGo only.* This records decision 3 and why it departs from "both brands sell the same catalogue".
- **app-v2 `CONTEXT.md`, "On Sale":** one switch covers our own and partner courses, and AirangGo shows no partner courses (api-v2 ADR-0007).
- **`.env.example`:** the new variable names, with comments.

## 12. Going live

1. **Business** (outside the code): send Deemples our payout bank details, and confirm the live domain they should register.
2. Deemples issues live keys.
3. **Production api-v2 settings:**
   - `GOLF_PARTNER=deemples`
   - `DEEMPLES_API_URL=https://api.deemples.com`
   - `DEEMPLES_SITE_URL=https://deemples.com`
   - `DEEMPLES_ORIGIN=<live domain>`
   - the two keys
4. Confirm the course page rule with Deemples (§13, question 1) before golf goes on sale.
5. Remove the sandbox host from the app's Deemples allowlist.
6. Golf itself goes on sale only when the ADR-0009 switch is turned on. That is a separate decision.

## 13. Open questions for Deemples

None of these blocks the build.

1. **Course page addresses.** Do deemples.com course pages follow the sandbox's rules (`/my/course/{slug}` for Malaysia, `/{code}-en/course/{slug}` elsewhere)?
   - Your email gave `/{country}/course/{slug}` with `th`, `vn`, and so on. On the sandbox, `/th/course/…` doesn't work, and `/my/course/…` for other countries redirects but drops our tags.
   - Could the API include each course's page address, or its slug?
2. **Pre-filled pages.** Can a course page open on a chosen date and party size? Then golfers wouldn't pick twice.
3. **Prices.** Are API prices the same as the prices golfers see on deemples.com, with no partner discount on our account?
4. **Rate limit.** Is our production limit 60 or 100 calls a minute?
5. **Indoor venues.** Is the bay rental price per player or per bay? Until they answer, we treat it like any other price: per player.

## 14. Not in this work

- Booking through Deemples' API (Option A).
- Deemples bookings in My Bookings.
- An admin page or call log for Deemples.
- AirangGo.
- Choosing which Deemples courses show.
- Deemples ratings, maps or contact details.
- Any change to our own courses or booking flow.

## 15. Risks

- **Book lands on the wrong page in production** if Deemples' live address rules differ (§13, question 1). Mitigations: the country home page fallback, and confirming before golf goes on sale.
- **Our total differs from Deemples' checkout** (§13, question 3, plus exchange rates). Mitigations: we show the amount Deemples will charge in its own currency, and the self-check logs differences.
- **Golfers pick the time twice.** This was accepted (decision 5) and goes away if question 2 is answered yes.
- **A bigger list answer.** About 280 more courses add roughly 200 KB uncompressed, even with one photo each. The plan checks whether staging answers are compressed. If not, it adds compression to the golf list route.
- **Sandbox data may not match production.** Each bad item is dropped with a reason in the logs, rather than breaking the list.
