# Airport lounges: the destination's, and LoungePair's other offers — design

- **Date:** 2026-12-22
- **Status:** agreed with the user in conversation, after a clickable prototype on the real search page (deleted)
- **Repos:** cheapestgo-api-v2 (the provider, the lists, the cache), cheapestgo-app-v2 (the section, the compare
  page, the booked-trip sections, the words)
- **Builds on:** `2026-12-17-airport-lounges-design.md` and `2026-12-21-loungepair-live-provider-design.md`,
  built on `feat/airport-lounges` in both repos and not merged. Where they disagree with this one, this one is right.
- **Plan:** `docs/superpowers/plans/2026-12-22-lounges-destination-and-kinds.md`

## Goal

Two changes to what LoungePair offers a traveller on our pages:

1. **The destination.** Under the flight results, the airport the trip lands at gets its own row: the lounges a
   traveller can use **after landing**. A one-way trip used to show only the origin.
2. **More than lounges.** LoungePair also sells dining, spas, sleep pods and activities at airports. They are
   shown wherever its lounges are, each kind in its own row.

## What the user chose (2026-12-22)

| Question | Choice |
|---|---|
| Which offers at the destination? | Both kinds: what serves arrivals on every trip, and on a round trip what serves the flight home (as today) |
| How do they sit in the section? | One row per moment of the trip, in trip order: Flying out of → Landing in → Flying home from |
| A "Compare" link on the landing row? | No. Arrival lounges are few; the compare page stays departures-only |
| How does api-v2 hand arrivals over? | A separate `arrivals` list in the same call. Callers that do not ask get the answer they get today |
| Dining, spas, sleep pods, activities: where? | Everywhere lounges show: search section, compare page, flight confirmation, My Trips |
| How does a traveller tell a spa from a lounge? | A row per kind under each moment: lounges first, then spas, sleep pods, dining, activities |
| Layout after the prototype | Variant A, "a row per moment, in trip order", titled "Airport lounges and more" |

## What LoungePair's answers look like (checked live, 2026-12-22)

`GET /at/{IATA}` for 13 airports (SIN, BKK, LHR, MNL, ICN, HKG, DXB, DOH, NRT, AMS, IST, KUL, SYD). Nothing was kept.

- **`type`** is one of `LOUNGE`, `DINING`, `SPA`, `SLEEP`, `ACTIVITY`. Other kinds are common only at hubs:
  Dubai 7 spas, 4 sleep pods and an activity; Doha 3 spas and 2 sleep pods; Kuala Lumpur 5 sleep pods;
  Istanbul 1 sleep pod; Singapore and Hong Kong 1 dining each; the other six airports none.
- **`location`** reads the same for every type: place · access · traffic, e.g.
  `Terminal 3 - Concourse B · Airside (after security) · International Departures`.
- **Traffic** (the last part) is one of: `Departures`, `International Departures`, `Domestic Departures`,
  `Schengen Departures`, `Non-Schengen Departures`, `Arrivals`, `International Arrivals`,
  `Departures & Arrivals`.
- **Arrival offers are rare, and all lounges:** one each at London T3, Hong Kong T2, Kuala Lumpur T2 and
  Sydney T1 (`Arrivals hall (landside), after exiting baggage claim`). Singapore, Narita and Kuala Lumpur
  also have landside lounges for `Departures & Arrivals`. No spa, sleep pod, dining or activity served
  arrivals. Expect the "Landing in" row to show 0–2 cards, and mostly nothing.
- There is a `side` field (`airside` or `landside`). We do not need it.

## Server: cheapestgo-api-v2

### Every offer, with its kind and who can reach it

The LoungePair provider (`lib/lounges/loungepair.ts`) stops dropping offers. Each one it maps carries two
new fields on our `Lounge`:

- **`kind`**: `lounge` | `spa` | `sleep` | `dining` | `activity`, from `type`. Any other `type` is still left out
  (we cannot name it on a page).
- **`access`**: who can reach it, from the traffic part of `location`:
  - mentions arrivals and departures → `both`
  - mentions arrivals only → `arrivals`
  - anything else (departures of any kind, or no traffic given) → `departures`, as every lounge counts today.

`serves` (international or domestic only) stays as it is, and is read the same way for every kind.
`safeLounges` (normalize.ts) keeps a known `kind` and `access`. An offer with an unknown `kind` is dropped,
and a missing `access` becomes `departures`.

The mock provider gets a spa and a sleep pod at Manila, and an arrivals-only lounge and one for both at
Seoul Incheon, so every row can be seen locally on a Manila–Seoul search.

### The request and the answer

`POST /api/v2/referrals/lounges` takes `{ airports, arrivals?, route? }`:

- `airports`: the airports the trip leaves from, as today (1–4).
- `arrivals` (new, optional, 0–4): the airports the trip lands at. Same checks as `airports`: three-letter
  codes, duplicates removed, and only airports on our own list are asked about.

The answer is `{ airports, arrivals, partner, mode }`:

- `airports`: one entry per departure airport, in the order asked, with the offers whose `access` is
  `departures` or `both`.
- `arrivals` (new, always present, `[]` when none were asked for): one entry per arrival airport, in the
  order asked, with the offers whose `access` is `arrivals` or `both`.
- Both lists are cheapest first, unpriced last, across kinds (the page splits them by kind). The
  domestic/international filter applies to both: an `International Arrivals` lounge is only for someone
  landing on an international flight.
- `access` goes along too, but the page does not use it: the list an offer is in says it.

### Cache and load

- An airport is still asked once and kept 10 minutes (CACHE_TTL_SECONDS), whatever the list. An airport in
  both lists is one call.
- The key moves from `lounges:v1:` to `lounges:v2:`: lists kept before this change are missing everything it
  adds. Old entries expire within 10 minutes.
- A one-way search now asks about two airports instead of one; a round trip still two. LoungePair's rate
  limit for our token is still to be confirmed (loungepair.com/account/api).

### Failures

No change. An airport that fails gets an empty list in both, and is logged. The others still answer.

## App: cheapestgo-app-v2

### Shapes

- `Lounge` (lounges.api.ts) gets `kind: LoungeKind`. `LoungesResponse` gets `arrivals: AirportLounges[]`.
- `LoungeLeg` becomes `'outbound' | 'arrival' | 'return'`.
- `fetchLounges` sends `arrivals` when there are any.
- `useLounges(airports, route)` takes airports of every leg, in the order the page shows them. It asks with
  `arrival` ones in `arrivals` and the rest in `airports`, and builds each group from the list its leg
  belongs to. The query key includes the legs. Freshness, timeout and the "hidden on failure" rule are
  unchanged.

### Which airports

- `loungeAirports(query)` keeps its meaning (where the trip leaves from), because the compare page uses it to
  decide which airports it accepts.
- `searchLoungeAirports(query)` (new): in trip order, the origin (`outbound`), the destination (`arrival`)
  and, on a round trip, the destination again (`return`). None without a search; the origin alone when
  origin and destination are the same.
- The flight confirmation and My Trips keep `bookedDepartures`. No landing row there (see Not included).

### The section under the flight results

- Rows in trip order: "Flying out of {airport}", **"Landing in {airport}"**, "Flying home from {airport}".
  A row with nothing in it is not drawn; with none, the whole section is hidden, as today.
- **Kinds.** Inside each row, the offers split into a row per kind, in this order: Lounges, Spas, Sleep
  pods, Dining, Activities. Each keeps its own cheapest-first order. A kind with nothing is left out.
  The kind headings are drawn only when the row holds **two or more kinds**, so an airport with only lounges
  looks exactly as it does today.
- The cards stay as they are (photo, "From" price, terminal; name for screen readers and on hover). An
  offer without a photo shows its kind's icon instead of the sofa: sofa, sparkles (spa), bed (sleep),
  fork and knife (dining), ticket (activity).
- The "Compare lounges" link (wording unchanged) sits on the outbound and return rows when they hold more
  than one offer. Never on the landing row.
- **Title.** "Airport lounges" when every offer shown is a lounge; **"Airport lounges and more"** when any
  is another kind. The same rule applies on the flight confirmation and My Trips.

### The compare page (`/flights/lounges`)

- Still one departure airport at a time. It now lists every kind there.
- **Kind filter**, next to Terminal: a "Type" section in the sidebar (with counts) and chips on a phone,
  shown when the airport has two or more kinds. None picked means all.
- Title "Airport lounges in {airport}" ("Lounges in {airport}" short) when every offer is a lounge, and
  "Lounges and more in {airport}" ("Lounges & more in {airport}" short) otherwise. "{count} lounges found"
  likewise becomes "{count} found" when there is more than lounges. "No lounges match these filters" becomes
  "Nothing matches these filters" for every airport.

### The flight confirmation and My Trips

They show the kind rows and the title rule above. The traveller's own terminal still comes first, within
each kind row.

### Words

New keys under `flights.lounges`, in en, ko, ja and zh, with the new Korean, Japanese and Chinese added to
`NEEDS_NATIVE_REVIEW.md`:

| Key | English |
|---|---|
| `landingIn` | Landing in {airport} |
| `titleMore` | Airport lounges and more |
| `kinds.lounge` / `spa` / `sleep` / `dining` / `activity` | Lounges / Spas / Sleep pods / Dining / Activities |
| `page.titleInMore` / `page.titleInShortMore` | Lounges and more in {airport} / Lounges & more in {airport} |
| `page.foundMore` | {count} found |
| `page.kind` | Type |

`page.noMatch` changes to "Nothing matches these filters".

### Analytics

`lounge_clicked` gets `kind` (`lounge`, `spa`, `sleep`, `dining`, `activity`), and `leg` can be `arrival`.
`position` stays the offer's place among its airport's list, cheapest first.

## Testing

- **api-v2:** the provider maps each `type` to its `kind`, leaves out unknown types, and reads `access` from
  each traffic wording above; `safeLounges` keeps and checks both fields; the service puts `departures`,
  `arrivals` and `both` in the right lists, applies the domestic/international filter to each, makes one
  call for an airport in both, and uses the `v2` key; the route accepts `arrivals` and refuses bad codes.
- **app-v2:** `searchLoungeAirports`; `useLounges` asks with the right lists and builds groups in order;
  the section's rows, headings, kind rows (with and without headings), no Compare on the landing row, and
  title rule; the compare page's kind filter and titles; analytics carries `kind` and `arrival`; every new key
  in all four languages.
- **In a browser:** one-way and round trip against the mock provider, then against LoungePair live with
  loungepair.com blocked in the test browser. Dubai or Doha to see the kind rows, London, Hong Kong or
  Sydney to see a real landing row.

## Not included

- No landing row on the flight confirmation or My Trips. A booked trip's last arrival would be a natural
  follow-up.
- No compare page for arrival offers.
- No change to the build flag: production stays hidden behind `NEXT_PUBLIC_SHOW_LOUNGES`.

## Before production

- LoungePair approved "lounge information" in the flight-results section and pays 8% on used **passes**.
  Confirm with them that dining, spa, sleep and activity bookings earn the same, and that showing them
  (and on the confirmation and My Trips) is within the approved integration.
- api-v2 and app-v2 must ship together: an app from before this change would show spas as lounges.
