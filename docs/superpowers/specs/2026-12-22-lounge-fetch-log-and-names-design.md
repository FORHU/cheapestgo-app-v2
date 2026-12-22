# Airport lounges: a log of every fetch, and the names on the cards — design

- **Date:** 2026-12-22
- **Status:** agreed with the user in conversation
- **Repos:** cheapestgo-api-v2 (the reasons an offer is dropped, the server log, the 15-minute log, the admin
  endpoint), cheapestgo-app-v2 (the admin page, the cards)
- **Builds on:** `2026-12-17-airport-lounges-design.md`, `2026-12-21-loungepair-live-provider-design.md` and
  `2026-12-22-lounges-destination-and-kinds-design.md`, built on `feat/airport-lounges` in both repos and not
  merged. Where they disagree with this one, this one is right.
- **Plan:** `docs/superpowers/plans/2026-12-22-lounge-fetch-log-and-names.md`

## Goal

1. **Names on the cards.** The lounge cards under the flight results, on the flight confirmation and in My Trips
   show each lounge's name. Until now a priced card showed only its price and terminal (the user's own card
   design, 2026-12-17); the name was read out to screen readers only.
2. **A log of every fetch**, the failing ones included: in the server log, and on an admin page.

## What the user chose (2026-12-22)

| Question | Choice |
|---|---|
| Where does the name go? | On the card, over the price: three white lines, name, price, terminal |
| Where do the logs go? | The server log, and a page in the back office |
| How long does the admin page keep its log? | Everything 15 minutes, names included, as LoungePair's terms allow |
| Where are those 15 minutes kept? | Redis, beside the lounge cache |
| Does the server log name each lounge? | Yes, names, not only LoungePair's ids |

Also asked, and answered without building anything: should LoungePair passes and Aviasales bookings appear on the
traveller's Bookings page? No. Neither partner tells us which of our travellers bought what (LoungePair tracks with
one tag per brand and a cookie; every Aviasales link carries the same sub id), and a booking we did not sell, and
cannot change or refund, would bring the traveller to our support for it. Travelpayouts' statistics API could match
Aviasales bookings to a per-click sub id, but what it returns is commission data, not a trip. A "booked through
partners" list would be its own project.

## LoungePair's terms

From <https://www.loungepair.com/api-terms/>: their data may not be stored or republished (3.1, 3.2), and an
answer may be kept 15 minutes in all. The admin page's log keeps everything 15 minutes, as the lounge cache does.

The server log names each lounge, as the user asked. It goes to the host's log, which keeps lines longer than
15 minutes. The user accepted that on 2026-12-22.

## Server: cheapestgo-api-v2

### A fetch

A **fetch** is one call to the provider for one airport. It happens only when the lounge cache does not hold that
airport (`lounges.service.ts`, `loungesAt`); a search answered from the cache fetches nothing and logs nothing. A
provider that fails is not cached, so each search retries it, and each retry is a fetch.

Not logged, because they are not fetches or not failures:

- an airport not on our own list (it is never asked about);
- an offer left out for one trip: a domestic-only lounge on an international flight, an arrivals-only lounge on the
  way out. Those are the trip's filters, applied after the fetch.

### Why an offer was dropped

Offers are dropped in two places today, mostly without a word. Both now say which and why.

```ts
type DropReason = 'unreadable' | 'unknown_kind' | 'no_id' | 'no_name' | 'bad_link' | 'duplicate';

interface DroppedOffer {
    id: string | null;      // the partner's id, when it sent one we can read
    name: string | null;    // its name, when it sent one we can read
    reason: DropReason;
    detail: string | null;  // what was wrong: field names, the partner's type, the link's host
}
```

| Where | Reason | Detail |
|---|---|---|
| `loungepair.ts`, reading an entry | `unreadable` | the fields that failed, e.g. `url, fromPrice.0.amount` |
| `loungepair.ts`, `toLounge` | `unknown_kind` | LoungePair's `type`, e.g. `SHOWER` |
| `normalize.ts`, `sortOutLounges` | `no_id` / `no_name` | none |
| `normalize.ts`, `sortOutLounges` | `unknown_kind` | the kind the provider gave |
| `normalize.ts`, `sortOutLounges` | `bad_link` | `no link`, `not a URL`, `not https`, `a login in the address`, the host, or `another page: /path` |
| `normalize.ts`, `sortOutLounges` | `duplicate` | none |

The checks run in the order above. A raw entry's `name` and `slug` are taken for the record whenever they are
strings, even when the entry is otherwise unreadable.

`LoungeProvider.airportLounges` answers `{ lounges, dropped }` instead of a bare list. The cleaning step becomes
`sortOutLounges`, which answers `{ lounges, dropped }`; `safeLounges` stays, as its `lounges`. The mock provider drops
nothing itself.

### The server log (winston)

For each fetch, in this order:

| Line | Level | Fields |
|---|---|---|
| `[lounges] fetched` | info | partner, mode, airport, id, name, kind, terminal, price (`"USD 48"` or null) |
| `[lounges] dropped` | warn | partner, mode, airport, id, name, reason, detail |
| `[lounges] airport answered` | info | partner, mode, airport, lounges (kept), dropped, ms |
| `[lounges] airport failed` | warn | partner, mode, airport, ms, err |

One `fetched` line per offer kept and one `dropped` line per offer dropped, then the airport's line. The last two
exist today; `airport answered` gains `dropped`. The line `LoungePair sent an entry we cannot read` goes, replaced by
`dropped` with reason `unreadable`. No line carries the client secret or a token, as before.

### The 15-minute log (Redis)

Every fetch, answered or failed, live or mock, is saved:

```ts
interface LoungeFetch {
    id: string;                     // random, for the page's rows
    at: string;                     // ISO time the fetch started
    airport: string;
    city: string | null;            // from our airport list
    partner: 'loungepair';
    mode: 'live' | 'mock';
    outcome: 'answered' | 'failed';
    ms: number;
    error: string | null;           // failed only; at most 300 characters
    lounges: Array<Pick<Lounge, 'id' | 'name' | 'kind' | 'terminal' | 'price'>>;  // kept, cheapest first
    dropped: DroppedOffer[];
}
```

- **Where:** one Redis sorted set, `lounges:log:v1`, each fetch a JSON member scored by its time in milliseconds.
- **Writing:** add the fetch, remove members older than 15 minutes, keep only the newest 500, and set the key to
  expire in 15 minutes, in one `MULTI`. So nothing outlives 15 minutes, and an idle log disappears entirely.
- **Reading:** members newer than 15 minutes, newest first. The cut is made again at read time, so a member is
  never shown past its 15 minutes even if no write has trimmed it yet.
- **Redis down:** writing is skipped silently (the search does not wait on it or fail), and reading reports the log
  unavailable. The server log is unaffected.
- **Its own module:** `src/lib/lounges/fetchLog.ts`, with `recordFetch(fetch)` and `recentFetches()`, so the service
  only builds the record and hands it over.

### The admin endpoint

`GET /api/v2/admin/lounges/log`, in its own router (`admin-lounges.route.ts`), mounted above `/admin` like the other
self-guarding admin routers (`admin.mount.order.test.ts` says so). Guarded by `requireAuth` and
`requirePermission('suppliers.view')`, an existing permission, so no migration. `Cache-Control: private, no-store`.

```ts
interface LoungeLogAnswer {
    provider: {
        setting: 'off' | 'mock' | 'loungepair';   // LOUNGE_PROVIDER
        configured: boolean;                      // loungepair: both credentials set; mock: true; off: false
        pausedUntil: string | null;               // LoungePair refused us (401, 403, 429): not asked until then
    };
    available: boolean;                           // false when Redis could not be read
    keptMinutes: 15;
    fetches: LoungeFetch[];                       // newest first
}
```

Credentials are reported as set or not, never their values. `pausedUntil` comes from the live provider, which
already keeps it (`PAUSE_MS`); a getter exposes it.

### The mock provider

So the page can be seen locally without LoungePair, the mock gains two things:

- Manila also offers "Transit Showers" with a link outside LoungePair; the cleaning drops it as `bad_link`. Manila
  still shows its five lounges, spa and sleep pod.
- Hong Kong (HKG) fails, with "Mock: HKG is made to fail, to show a failed fetch". Nothing else changes for HKG: it
  had no made-up offers before.

## App: cheapestgo-app-v2

### The admin page: `/admin/loungepair`

- **Sidebar:** under Integrations, after TravelgateX: "LoungePair", the `Sofa` icon.
- **Words:** English only, like every admin page.
- **Header:** the title "LoungePair", a line "Every fetch from LoungePair in the last 15 minutes. Entries are deleted
  after 15 minutes, as LoungePair's terms require.", the provider's state (Live, Mock or Off; for Live, "Credentials
  set" or "Credentials missing"; "Paused until 15:05:00" when it is), and a Refresh button.
- **Refreshing:** on opening, every 30 seconds while open, and on Refresh.
- **Three numbers:** fetches, failed fetches, offers dropped. All over the last 15 minutes; an airport that failed and
  was asked again counts each time.
- **The table, newest first:** airport (code and city), time (HH:mm:ss), result (an "Answered" or "Failed" badge, and
  "Mock" for made-up fetches), kept, dropped, ms, error. "Nothing matches these filters." when the filters leave none.
  - **Problems only:** a switch that keeps failed fetches and fetches that dropped anything.
  - **Airport:** a box that keeps rows whose code starts with what is typed, case ignored.
- **A row opens** to list, under it, the lounges kept (name, kind, terminal, price) and the offers dropped (name or
  "No name", reason in words, detail), the dropped ones in red. Reasons in words: Unreadable, Unknown kind, No id,
  No name, Not a LoungePair link, Duplicate.
- **Empty:** "No fetches in the last 15 minutes. Airports answered from the cache aren't fetched again."
- **Unavailable** (`available: false`): "The log isn't available because Redis isn't connected. The server log still
  has every line."
- **The endpoint fails:** "Couldn't load the log." with a Try again button.

### Names on the cards

In `AirportGroup` (`airport-lounges.tsx`), used by the section under the flight results, the flight confirmation and
My Trips:

- Three white lines at the foot of the photo: the **name** (13px, semibold, white at 90%, cut short with "…"), the
  **price** (as today), the **place** (terminal, else location, as today).
- Without a price: the name, then the place.
- The screen-reader-only copy of the name goes: the name is now on the card for everyone. The `title` with the full
  name stays, for a name cut short.
- The compare page (`/flights/lounges`) already shows names, and is unchanged.

## Testing

**api-v2**

- `loungepair.ts`: an unreadable entry and an unknown type come back in `dropped` with their reason, detail, id and
  name; good entries still come back in `lounges`.
- `normalize.ts`: each of `no_id`, `no_name`, `unknown_kind`, `bad_link` and `duplicate`, with detail.
- `fetchLog.ts` (Redis stubbed): writing trims by age and by count and sets the expiry; reading drops members older
  than 15 minutes and orders newest first; a Redis error while writing is swallowed; while reading, it reports
  unavailable.
- `lounges.service.ts`: a fetch writes one record and the server log lines above, in order; a failure writes a
  failed record; an airport answered from the cache writes nothing.
- `admin-lounges.route.ts`: 401 without a session, 403 without `suppliers.view`, the answer's shape with it, no
  secret in it; `admin.mount.order.test.ts` covers the new mount.
- The mock: Manila's dropped showers, Hong Kong's failure.

**app-v2**

- The admin page: live with fetches, a row opened, Problems only, the airport box, empty, unavailable, the endpoint
  failing, paused.
- The cards: a priced card shows name, price and place; an unpriced one name and place; the sidebar lists LoungePair.

**In the browser:** the mock provider first (Manila's drop, Hong Kong's failure, the cards' names), then live
LoungePair, with loungepair.com blocked in the test browser so no click is logged on their tracker.

## Not included

- Lounge passes or Aviasales bookings on the traveller's Bookings page (see above).
- Keeping any of the log in the database, or past 15 minutes.
- A log of cache hits, of airports not on our list, or of offers a trip's filters left out.
- Translations: the admin page is English only, and the cards add no words.

## Before production

- api-v2 and app-v2 ship together, as for the earlier lounge work: an older api-v2 has no `/admin/lounges/log`, and
  the page would show "Couldn't load the log."
- Nothing new needs LoungePair's OK: the admin log is internal and keeps nothing past 15 minutes. The cards'
  names change how an approved placement looks, not where it is.
