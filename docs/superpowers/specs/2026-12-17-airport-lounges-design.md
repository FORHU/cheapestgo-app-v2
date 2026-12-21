# Airport lounges (LoungePair) on flight search — design

- **Date:** 2026-12-17
- **Status:** layout, screen and airports chosen by the user on 2026-12-17; not yet planned
- **Repos:** cheapestgo-api-v2 (the lounge data), cheapestgo-app-v2 (the section, the redirect)
- **Builds on:** `feat/referral-offers` in both, which has the `/go/[partner]` redirect page and
  the partner allow-list this extends
- **Plan:** `docs/superpowers/plans/2026-12-17-airport-lounges.md`

## Goal

Earn on flight searches by showing the airport lounges a traveller can buy a pass for at
LoungePair, for the airports their trip leaves from. LoungePair pays 8% on every pass that gets
used (entered), credited to the brand whose tag the visit carried.

## What LoungePair gives us (email of 2026-12-17)

- **A tag per brand:** `?ref=cheapestgo` and `?ref=airango`, on any loungepair.com page. A
  first-party cookie keeps it while the visitor browses; last click wins; no time window.
- **Deep links:** `https://www.loungepair.com/at/{IATA}/` is an airport's page; a lounge's page sits
  under it (`/at/ADL/adelaide-…-lounge/`). An airport or lounge page sells better than the home page.
- **The Airport Discovery API**, once we send them our LoungePair account's email: per airport,
  each lounge's **name, terminal, location, one image, headline price and LoungePair page link**.
  No flight routes. **No documentation yet**: endpoint, authentication, rate limits, the price's
  currency and how long we may cache are all unknown.
- **Their sign-off on every placement** before it goes live.

## Constraints that shaped it

- **The API is not here yet.** Everything is built against our own shape for a lounge and a
  made-up (mock) provider. When the docs arrive, the only new code is one provider file that maps
  LoungePair's answer onto that shape (see "After this design").
- **Nothing goes live before LoungePair approves the placement.** The section ships hidden in
  production behind `NEXT_PUBLIC_SHOW_LOUNGES`, the way golf is behind `NEXT_PUBLIC_SHOW_GOLF`.
- **The tag earns; nothing else does.** Unlike Aviasales and Klook there is no Travelpayouts link
  to make and no server call at click time. Every LoungePair link leaves through our redirect page,
  and that page is the one place the tag is added, so no link can go out without it.
- **One tag per brand, no sub id.** LoungePair's tracker will not say which placement sold a pass.
  Our own click events (`lounge_clicked`) are the only per-placement numbers.
- **Duffel's list stays untouched.** Like the Aviasales "Recommended Referrals", the lounges are a
  section of their own, outside the flight results' sorting, filters and "Show more".

## Decisions

| Question | Decision |
|---|---|
| How lounges look | **Photo cards** (the user's design, 2026-12-17): square, the photo edge to edge, "From" price and terminal in white over its foot. Up to 3 per airport, then a "See all N lounges at ICN" tile. First built as compact rows; changed the same day. |
| Where | **Flight search results only**, under the "Recommended Referrals" section. Also under the error when the airlines could not answer, as the referrals are. |
| Which airports | **Every departure on the trip** the search knows: the origin, and on a round trip the destination, which the return leaves from. |
| Connection airports | Not shown. They depend on the flight a traveller picks, and the section is about the search, not one offer. Revisit if lounges ever go inside a flight's details. |
| Price currency | Converted to the traveller's currency once rates are live, as the referral flight cards are; LoungePair's own until then. Whole units ("From $39"): it is a "from" price, and LoungePair confirms it. |
| While loading, or none found | Nothing at all. The section is under the referrals, below the fold, so it has no skeleton to jump around. |
| Which brand's tag | The build's brand (`DEPLOYMENT_BRAND_NAME`): `airango` on AirangGo, `cheapestgo` otherwise. Attribution follows the deployment, as api-v2's bookings do, not the brand preview. |
| Where the tag is added | In the app's redirect page, at the moment it leaves. The API's links carry no tag; any `ref` the provider sends is removed. |

### Layouts considered

| Layout | Why not chosen |
|---|---|
| **Compact rows** (photo thumbnail, name, terminal and location, price on the right) | Built first, then replaced by the user's card design on 2026-12-17. |
| **Photo cards you swipe** (horizontal strip) | More room and more motion for three items; LoungePair's photo quality decides how it looks; swiping hides all but the first card on a phone. |
| **One line that opens a list** ("6 lounges at ICN from $35" → bottom sheet) | Least room, but nobody sees a lounge without a tap, and the sheet is a new component to build and test. A good fit for a crowded screen such as the booking confirmation, if lounges go there later. |
| **Tabs per airport** | Pays off with three or more airports (connections). The search knows at most two, which read fine stacked. |

## What the traveller sees

Under the flight results and the "Recommended Referrals" section, in the same width cap:

```
Airport lounges
Booked and paid on LoungePair. Prices are confirmed there.

Flying out of Manila (MNL)
┌───────────┐ ┌───────────┐ ┌───────────┐ ┌ ─ ─ ─ ─ ─ ┐
│  [photo]  │ │  [photo]  │ │  [sofa]   │      +2
│           │ │           │ │           │ │ See all 5 │
│ From $28  │ │ From $30  │ │ From $35  │   lounges at
│ Terminal 2│ │ Terminal 3│ │ Terminal 1│ │ MNL ↗     │
└───────────┘ └───────────┘ └───────────┘ └ ─ ─ ─ ─ ─ ┘

Flying home from Seoul (ICN)
┌───────────┐ ┌───────────┐
│  [photo]  │ │  [photo]  │
│ From $39  │ │ From $45  │
│ Terminal 1│ │ Terminal 2│
└───────────┘ └───────────┘
```

- **Heading:** "Airport lounges" (h2, the referrals section's sizes), with the line "Booked and
  paid on LoungePair. Prices are confirmed there." (the Klook disclaimer, reused in wording).
- **One group per airport that has lounges**, in trip order: "Flying out of {city} ({code})", and
  on a round trip "Flying home from {city} ({code})" (h3). The city comes from api-v2's airport
  list; an airport not on it shows its code alone. An airport with no lounges has no group; with
  none anywhere there is no section.
- **Cards**, cheapest first, priced ones before unpriced, at most 3, square with rounded corners:
  - the photo edge to edge (slightly larger on hover), or a sofa on a grey gradient when there is
    none; a dark fade at the foot keeps the words legible on any photo;
  - "From {price}" in bold white, and under it the terminal (the location when there is no
    terminal), each one line cut with an ellipsis;
  - the lounge's name is not on the card, as in the design: screen readers hear it first, and it
    shows as the card's tooltip. A lounge without a price shows its name in the price's place;
  - "(opens in a new tab)" for screen readers.
- **A "See all {count} lounges at {code}" tile** after the cards when there are more than 3, the
  same size, dashed, with "+{the rest}": the airport's LoungePair page.
- Every link opens `/go/loungepair?to=<LoungePair page>` in a new tab, `rel="sponsored noopener"`.
- Two cards across on a phone, four from 640px up (three cards and the tile fill a row). Dark
  mode: the referrals sections' colours.

### The redirect page

`/go/loungepair` is the existing "Taking you to {partner}…" page with LoungePair added as a
partner (a `Sofa` icon). For LoungePair it asks api-v2 nothing: it adds `ref=<brand tag>` to the
link and leaves after the page's usual second. "Not moving? Continue to LoungePair" carries the
tagged link too. It opens only `https` links on `www.loungepair.com` or `loungepair.com`, on the
home page or under `/at/`; anything else gets "This link can't be opened".

## api-v2: `POST /api/v2/referrals/lounges`

Under `/referrals`, beside the flight offers and the click link, sharing their rate limit (20 a
minute per address).

**Body:** `{ "airports": ["MNL", "ICN"] }`: 1 to 4 IATA codes, upper-cased, duplicates dropped,
order kept. Anything else is a 422.

**Answer** (always 200 unless the body is wrong; `Cache-Control: no-store`):

```ts
{
  airports: Array<{
    airport:    string;          // "MNL"
    city:       string | null;   // from api-v2's airport list (lib/airports.ts)
    airportUrl: string;          // https://www.loungepair.com/at/MNL/  (no tag)
    lounges:    Array<{
      id:       string;
      name:     string;
      terminal: string | null;
      location: string | null;
      image:    string | null;   // https only
      price:    { amount: number; currency: string } | null;
      url:      string;          // a LoungePair page, no tag
    }>;                          // cheapest first, unpriced last
  }>;                            // one per airport asked, in the order asked
  partner: 'loungepair' | null;  // null: no provider configured
  mode:    'live' | 'mock' | null;
}
```

**How it is built:**

- A **provider** (`LoungeProvider`) answers one airport: `airportLounges(iata, signal)`. Chosen by
  `LOUNGE_PROVIDER`: `off` (the default; no provider, every answer empty) or `mock` (made-up
  lounges for MNL, ICN and NRT, none elsewhere; warns once if used in production). `loungepair`
  is added with the real provider.
- **Every provider's lounges are cleaned** the same way (`safeLounges`), so a provider cannot put
  an unsafe link on our page: a lounge is dropped without an id, a name, or an `https` link on
  LoungePair's hosts under `/` or `/at/` (any `ref` on it is removed); an image that is not `https`
  becomes null; a price that is not a positive number with a three-letter currency becomes null;
  a repeated id is dropped. Then cheapest first, unpriced last.
- **Per airport:** cached in Redis for 6 hours (`lounges:v1:{partner}:{mode}:{IATA}`, an empty list
  included, so an airport with no lounges is not asked again); the same airport asked twice at once
  makes one call; the provider gets 5 seconds. A provider that fails gives that airport no lounges
  (logged, not cached); the other airports still answer. The mock is never cached.

## app-v2

- `loungesVisible()` (`shared/lib/features.ts`): `NEXT_PUBLIC_SHOW_LOUNGES`, `true` shows and
  `false` hides; unset, hidden in production and shown in development and tests.
- `loungeAirports(query)`: from the search the page already sends the referrals
  (`ReferralFlightsQuery`): the origin as `outbound`, and the destination as `return` when there is
  a return date. Null query, none.
- `useLounges(airports)`: one React Query call per set of airports (`['lounges', codes]`), kept 30
  minutes, no retries, 10-second client timeout. Hidden when not visible, failed, or no airport has
  lounges; otherwise the airports with lounges, in trip order, each with its leg.
- `AirportLounges` component (`features/referrals/components/airport-lounges.tsx`) draws the
  section above; `flight-search-client.tsx` renders it after both `RecommendedReferrals`.
- `REFERRAL_PARTNERS` gains `loungepair` and, for every partner, how it is tracked: `travelpayouts`
  (Aviasales, Klook: the redirect page asks api-v2 for the link) or `ref` (LoungePair: the page
  tags the link itself).
- **Analytics:** `lounge_clicked` on `window.dataLayer`, with partner, airport, leg, kind (`lounge`
  or `airport` for "See all"), lounge id, position (1–3), and LoungePair's own price and currency.
- **Strings** under `flights.lounges` in en, ko, ja, zh; the three Claude-written languages listed in
  `NEEDS_NATIVE_REVIEW.md`.

## Testing

- api-v2: cleaning rules (`safeLounges`), provider choice, the service (cache, in-flight sharing,
  failure, order, city), and the route (validation, answer, no-store).
- app-v2: the visibility flag, the tag per brand and airport choice, the partner allow-list, the
  redirect page for LoungePair (no API call, tag added, leaves after the delay), the hook, the
  section (groups, at most three cards, "See all", prices, missing photo, links, click event), the
  strings in four languages, and the flight page placing the section and passing it the search.
- By hand: both servers with `LOUNGE_PROVIDER=mock`, a one-way and a round-trip search, a phone
  width, dark mode, Korean, and a click through to loungepair.com with `ref=cheapestgo`.

## After this design: the real provider

> **Done differently.** LoungePair opened the API on 2026-12-18. The design for it is
> `docs/superpowers/specs/2026-12-21-loungepair-live-provider-design.md`, which replaces this section. Its terms
> do not allow saving a real response as a fixture, or keeping an answer for 6 hours.

When LoungePair sends the API access and docs, one short plan:

1. Ask them, if the docs do not say: the authentication, the rate limit, how long a response may
   be cached, whether the price can be asked in a currency, and that the image may be shown from
   their servers.
2. Add `loungepair` to `LOUNGE_PROVIDER`, its credentials to `config.ts` and `.env.example`, and
   `src/lib/lounges/loungepair.ts`: a `LoungeProvider` mapping their answer onto `Lounge`, tested
   against a saved real response. `safeLounges` and everything above it stay as they are. If their
   links live outside `/at/`, widen the path rule in both allow-lists together.
3. Turn it on on staging, check against loungepair.com, and send LoungePair a screenshot of the
   section as the placement proposal they asked for.
4. Once they approve: `NEXT_PUBLIC_SHOW_LOUNGES=true` on the production builds.

## Out of scope

- Lounges on the booking confirmation or the trip page (possible later; the one-line-and-sheet
  layout suits them).
- Connection airports.
- An Airango mobile app, if one exists outside this web app.
- A per-placement tag (LoungePair offers one per brand).
