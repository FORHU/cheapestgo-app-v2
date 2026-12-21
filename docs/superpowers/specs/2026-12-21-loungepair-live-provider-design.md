# LoungePair airport lounges, live — design

- **Date:** 2026-12-21
- **Status:** written from LoungePair's own documentation and live answers; awaiting the user's review
- **Repos:** cheapestgo-api-v2 (the provider, the filters, the cache), cheapestgo-app-v2 (freshness, the build flag)
- **Builds on:** `docs/superpowers/specs/2026-12-17-airport-lounges-design.md`, built on `feat/airport-lounges`
  in both repos against made-up lounges. This is the "real provider" step that design left for later. Where the
  two disagree, this one is right.
- **Plan:** `docs/superpowers/plans/2026-12-21-loungepair-live-provider.md`

## Goal

Replace the made-up lounges under CheapestGo's flight results with LoungePair's real ones, within LoungePair's
terms, and turn the section on. LoungePair pays 8% on every pass that gets **used**, so a lounge the traveller
cannot get into earns nothing and costs them the price of a pass.

## Where things stand

The section, the `/go/loungepair` redirect that adds `?ref=cheapestgo`, the click event, the four languages and
`POST /api/v2/referrals/lounges` are built. The first design assumed that only one new file would be needed once
the API arrived. LoungePair opened the API on 2026-12-18 and approved the placement; real answers show that four
things built on assumptions also have to change.

| Assumed on 2026-12-17 | What LoungePair does | What changes |
|---|---|---|
| Lounges can be kept 6 hours (and 30 minutes in the browser) | 15 minutes in all, prices and photos included | 10 minutes in api-v2, 4 in the browser |
| One airport's lounges share a currency, so amounts can be sorted | Each is priced in its own: Singapore mixes SGD and USD, Dubai AED and USD, Sydney AUD and USD | Ask for USD |
| It lists lounges | It lists everything it sells, with a `type`: more than half of Dubai's list is spas, sleep pods and an activity | Keep `LOUNGE` only |
| Any lounge at the airport suits someone leaving from it | Some are past baggage claim (Sydney's cheapest), some past domestic security (Bangkok's cheapest) | Leave out what the traveller cannot reach |

## What LoungePair gives us

Read from the Postman collection for our token (2026-12-21) and checked with real calls.

- **Credentials:** a client ID and secret, exchanged at `POST https://www.loungepair.com/api/v1/auth/token`
  (`grant_type: client_credentials`, `scope: airports:read`) for a bearer token that lasts one hour. There is a
  refresh token too; a server that holds the credentials has no use for it.
- **One endpoint:** `GET /api/v1/at/{IATA}`, optionally `?currency=USD`, which converts every price.

```jsonc
{
  "iata": "MNL", "name": "…", "city": "Manila", "country": "Philippines",
  "lounges": [                       // [] at an airport where it sells nothing, still a 200
    {
      "slug": "example-airport-terminal-1-garden-lounge",
      "name": "Garden Lounge",
      "type": "LOUNGE",              // or DINING, SPA, SLEEP, ACTIVITY
      "location": "Terminal 1 · Airside (after security) · International Departures",
      "side": "airside",
      "image": "https://is.loungepair.com/images-prod/…/photo 2.jpg?v=1",   // may contain spaces
      "fromPrice": [ { "amount": 28, "audience": "ALL", "currency": "USD", "durationMinutes": 180 } ],
      "url": "https://www.loungepair.com/at/MNL/example-airport-terminal-1-garden-lounge/"
    }
  ]
}
```

- **There is no `terminal`.** `location` reads as place, access and traffic, joined by ` · `.
- **`fromPrice` is a list**, one entry per audience (`ALL`, or `ADULT` with children apart).
- **Speed:** about 0.2 seconds an airport, and half a second more when a token is needed.
- **The tag** goes on `url` as before: `?ref=cheapestgo`, or `&ref=…` when there is a query already.

## LoungePair's terms, and how each is kept

From <https://www.loungepair.com/api-terms/> (effective 2026-12-07), the collection, and the email of 2026-12-18.

| Rule | How it is kept |
|---|---|
| The secret stays on servers we control; never in app code, a repository, email or chat (1.2) | Only api-v2 reads it, from its environment. The deploy takes it from GitHub *secrets*, never *variables*. No log line or error carries it or a token. |
| An answer may be kept, and its prices and photos shown, for 15 minutes | 10 minutes in Redis and 4 in the browser. A page left open asks again; if that fails, the section goes rather than show old prices. |
| No working around rate limits (3.4) | On a 401, 403 or 429 api-v2 asks nothing for as long as LoungePair says, or a minute. |
| No finding airports by guessing codes (3.1); we answer for every request made with our token (1.5) | Our route is public, so it asks only about the 151 airports on api-v2's own list. That also caps the calls: at most 151 in ten minutes per environment. |
| No misrepresenting prices or venues (3.7) | "From" prices, and "Prices are confirmed there" under the heading. Lounges the traveller cannot reach are left out. |
| No storing or republishing the data (3.1, 3.2) | Tests use made-up entries in LoungePair's shape, not saved answers. |
| Delete the data when access ends (6.4) | It expires by itself in ten minutes. |

## Decisions

| Question | Decision |
|---|---|
| Currency | **Always ask in USD**; the app converts to the traveller's currency, as it does now. One stored answer per airport serves everyone, amounts can be sorted, and no currency LoungePair does not know can fail a call. Asking in the traveller's currency would match LoungePair's figure more closely, but costs a call per currency per airport. A price that comes back in another currency is treated as no price. |
| How many cards | **Every lounge at the airport** (the user's choice, 2026-12-21), four across, two on a phone. This replaces the first design's three cards and "See all" tile. |
| Not lounges | Left out. The section and its sofa icon both say lounges. |
| Arrivals-only lounges | Left out, always: the section is about airports the trip leaves *from*. "Departures & Arrivals" stays. |
| Domestic or international | The app now also sends the trip's two ends. api-v2 compares their countries and leaves out lounges marked for the other kind of flight. Marked for neither or both, or an airport api-v2 does not know: the lounge stays. |
| Terminal | The first part of `location`; the rest is the location. A one-part location is a location with no terminal. |
| Price | The cheapest entry an adult can buy (`ALL` or `ADULT`), never a child's. |
| Lounge id | `slug`, which also goes into `lounge_clicked`. |
| Token | Kept in memory until a minute before it runs out; airports asked at the same moment share one request. If refused early, one new token and one more try. |
| An entry that cannot be read | That entry is dropped and logged by field name; the airport's others stay. An answer that is not a list of lounges fails the airport, and nothing is stored. |
| Missing credentials | No lounges, and one warning in the log. The server still starts. |

### What the domestic rule means in practice

Every Manila lounge LoungePair lists is for international departures. So a Manila → Cebu search shows **no**
lounge section, while Manila → Seoul shows all of them. That is the honest answer: a domestic passenger cannot
get past immigration to use the pass.

## How it fits together

```
flight search page (app-v2)
  AirportLounges → useLounges          kept 4 min, asked again while the page is looked at
      │ POST /api/v2/referrals/lounges { airports: [MNL, ICN], route: { origin: MNL, destination: ICN } }
      ▼
lounges.service (api-v2)
  airport on our list? ── no ──→ no lounges, nobody asked
      │ yes
  Redis, 10 min ── miss ──→ LoungePairProvider ──→ /auth/token (hourly), /at/{IATA}?currency=USD
      │                          keeps lounges for departing travellers, maps them onto `Lounge`
      │                     safeLounges: LoungePair links only, https photos, cheapest first
  leave out the other kind of flight's lounges
      ▼
cards → /go/loungepair → loungepair.com/at/MNL/…/?ref=cheapestgo
```

Redis keeps the airport's whole list; the domestic or international filter runs on each request, because the next
traveller's trip may be the other kind.

**In the request:** `route` is optional. An app built before this change still gets lounges, only unfiltered, so
api-v2 can be deployed first.

**In the answer:** each lounge gains `serves: 'international' | 'domestic' | null`. The app does not read it.

## The page for one airport

Added later on 2026-12-21, from the user's lounge offers canvas. The canvas holds five layouts; the page follows
**A · Photo grid**, the only one LoungePair's data can fill. The other four need walking times, terminal maps, opening
hours or passes sold by us.

- **Where:** `/flights/lounges`, with the flight search's own query and `airport=SIN`. "Compare lounges" beside each
  airport in the section opens it, when that airport has more than one lounge. An airport that is not on the trip is a
  404, as is the whole page while the section is hidden. Search engines are told not to list it.
- **What it does:** sorts by price or terminal, filters by terminal and price, and keeps the lounge picked in a bar at
  the foot. Continue goes through `/go/loungepair` in a new tab, as the section's cards do. Nothing is sold here.
- **The total in the bar** is the "from" price times the trip's adults. It leaves children out, because LoungePair's
  price is an adult's.
- **What differs from the drawing, for want of data:** how to reach the lounge ("Airside (after security)") stands where
  showers and Wi-Fi were drawn; "Lowest price at this airport" where it said "in your departure terminal", because a
  search does not know the terminal; and the traveller is asked to check their terminal instead of being told how far
  the walk is.
- **Analytics:** `lounge_clicked` says where it came from, in `placement`: `flight_results` or `lounges_page`.

It makes no calls of its own kind: the page asks the same api-v2 route as the section, for one airport, and the same
ten-minute answer serves both.

## After the flight is booked

Asked for by the user on 2026-12-21. The flight confirmation shows the same cards, under "Complete your trip"
(`trip-lounges.tsx`), once the airline has confirmed. A booking still being confirmed shows none, and neither does a
hotel booking, which has no airport.

- **Which airports:** the first flight of each direction, read off the offer bought. Each is asked about with the
  flight that leaves it, not the trip's two ends: a domestic hop before a flight abroad leaves from the domestic side,
  where an international lounge cannot be reached.
- **The terminal** is known by now, so the page says which one the flight leaves from and puts the lounges there first.
  LoungePair's "Terminal 1 - Concourse D" counts as Terminal 1. A name that is not a terminal number or letter is not
  matched, and an airline that gives no terminal leaves the lounges cheapest first.
- **Leaving:** every card opens a new tab, and there is no "Compare lounges" link, because the confirmation lives in the
  page's state and leaving it would lose the receipt. The printed and downloaded receipt leaves the lounges out.
- **Analytics:** `placement` is `booking_confirmed`.

The booking's own page under My Trips shows them too (`flight-lounges.tsx`, `placement` is `trip_page`), by the same
rules, read off the saved flights. There they last only as long as they are of use:

- **Airports still to be left.** After the flight out, only the way home is shown, and after that nothing. A saved
  departure is the airport's own clock stored as if it were UTC, so a flight counts as gone only 12 hours past it. The
  offers may linger for some hours, but never vanish before the flight.
- **Bookings going ahead.** A booking that failed, or is cancelled, being cancelled or refunded, shows none.
- **Last on a phone,** after the payment, the documents and the cancel button. On a wide screen they stand under the
  passengers.

## When things go wrong

| What happens | What the traveller sees | In the log |
|---|---|---|
| LoungePair is slow (over 5 s) or answers 5xx | That airport is missing; the others still show | `[lounges] airport failed`; the next search tries again |
| Credentials refused, or the rate limit spent | No section | One failure per refusal, then nothing is asked for the wait |
| A page left open cannot refresh its prices | The section disappears | `[lounges] airport lounges unavailable` in the browser console |
| The secret leaks | — | Tell support@loungepair.com at once; they disable it and issue another (1.4) |

## Turning it on

Two switches per environment, both off by default:

1. api-v2: `LOUNGE_PROVIDER=loungepair` with the two credentials.
2. app-v2: `NEXT_PUBLIC_SHOW_LOUNGES=true` at **build** time. Today neither the Dockerfile nor the deploy workflow
   passes this value on, so setting it would do nothing; this work adds it.

Staging first, then CheapestGo production. To switch it off quickly, set `LOUNGE_PROVIDER=off` and redeploy api-v2:
no app build is needed, and the section disappears.

AirangGo runs the same code and would carry `?ref=airango`. It stays off here because the request was for CheapestGo;
turning it on later is the same two switches on `production-airanggo`.

## Testing

- **api-v2:** the provider against made-up entries (token use and renewal, USD, waits after refusals, each filter, the
  terminal, prices, unreadable entries); which provider is chosen, and missing credentials; the service (ten minutes,
  only listed airports, domestic and international); the route.
- **app-v2:** the request carries the trip's two ends; an answer is asked for again in time, and the section goes when
  that fails.
- **By hand:** real lounges on a local search, compared with loungepair.com, without clicking through (a click with our
  tag is counted in LoungePair's live tracker).

The code in the plan was run this way on 2026-12-21, including once against the live API for Manila, Sydney,
Bangkok, Dubai and Singapore.

## To confirm before production

1. **The placement.** LoungePair's approval is taken to cover the section as built: a photo card for every lounge at each
   departure airport, under the flight results. The page for one airport and the cards on the flight confirmation
   and the booking's page came after that approval, so send LoungePair a screenshot of all four first; terms 2.1 allows only the integration they approved.
2. **The rate limit**, shown on the API Access page of the LoungePair account. It should allow at least 151 calls in ten
   minutes for each environment that has the section on.

## Out of scope

- Turning AirangGo on.
- LoungePair's order webhooks and `ref_id`: we do not receive orders.
- Its dining, spa, sleep and activity offers.
- How long a pass lasts (`durationMinutes`) on the card: the card design has two lines, price and terminal.
- Lounges at connection airports, as before.
