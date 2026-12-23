# Airport lounges as a service of their own — design

- **Date:** 2026-12-23
- **Status:** agreed with the user in conversation
- **Repos:** cheapestgo-app-v2 only. cheapestgo-api-v2 needs no change: `POST /api/v2/referrals/lounges` already
  answers for any airport on its list, with or without a flight.
- **Builds on:** `2026-12-17-airport-lounges-design.md`, `2026-12-21-loungepair-live-provider-design.md`,
  `2026-12-22-lounges-destination-and-kinds-design.md`, `2026-12-22-lounge-fetch-log-and-names-design.md`, and the
  lounges inside each flight card (app `ff15d3a`), all on `feat/airport-lounges` in both repos and not merged. Where
  they disagree with this one, this one is right.
- **Plan:** `docs/superpowers/plans/2026-12-23-lounges-standalone-service.md` (to be written)

## Goal

Lounges become a service of their own, beside Stays, Flights and Golf: a Lounges tab in the home page's search, a
search of its own, and a page of its own, `/lounges`, for any airport.

They stay part of Flights too. The lounges inside each flight card, on the flight confirmation and in My Trips don't
change, and a flight card's "Compare lounges" opens the same `/lounges` page, still tied to that flight search.

## What the user chose (2026-12-23)

| Question | Choice |
|---|---|
| Where can a lounge search start on its own? | A Lounges tab in the home page's search bar, after Stays, Flights and Golf. No header link, no icon in the phone's bottom bar |
| What does the search ask? | The airport, and how many people. No date: LoungePair's links take none, and its "from" prices don't change by day |
| Flying out or just landed? | Asked in the search box |
| Lounges only for domestic, or only for international, flights? | All shown; each such card says which ("International flights only", "Domestic flights only"), since no flight is known |
| One page or two? | One page, `/lounges`, with two ways in: the tab's search, and a flight card's "Compare lounges". `/flights/lounges` forwards to it |
| A search bar on the page? | Yes, at the top: way, airport, people |
| How is it built? | A search box of its own, built like Golf's sentence (approach C). Not a third kind of step in the Stays and Flights search (A), nor A plus moving the lounge code to a folder of its own (B) |
| The home page's Lounges background | A free-to-use lounge photo that Claude finds and shows the user, with its licence, before adding it |

## LoungePair's terms

- **A new placement.** LoungePair approved lounge information "displayed on your platforms", with travellers sent to
  LoungePair to buy (their email of 2026-12-18), for the placement we described: under the flight results. A tab on
  the home page, and lounge searches with no flight behind them, are new. Their terms allow approved integrations only
  (2.1), so this needs their OK before production.
- **No guessing airport codes.** api-v2 asks LoungePair only about airports on its own list (`lib/airports.ts`, 156
  airports; `lounges.service.ts`), whatever an address or a picker says.
- **15 minutes.** Unchanged: api-v2 keeps an airport's answer 10 minutes, the browser 4.
- **More airports asked about.** Until now only the airports of a flight search were asked about; now anyone can look
  up any airport on our list. Each airport is still at most one LoungePair call per 10 minutes, and the route's limit
  of 20 calls a minute per visitor stays. LoungePair's own rate limit for our token (loungepair.com/account/api) is
  still to be confirmed.

## Ways in

### The Lounges tab

- The home page's search bar (`immersive-search-bar.tsx`) gains a fourth tab, "Lounges", after Stays, Flights and
  Golf. In production, where Golf is hidden, that is Stays · Flights · Lounges.
- The tab shows only where lounges do (`loungesVisible()`, `NEXT_PUBLIC_SHOW_LOUNGES`): hidden on a production build
  unless the deployment says otherwise, shown in local development and tests.
- On a 360px-wide phone the tabs fit on one row, all four of them where Golf shows too (staging). If they don't, the
  tabs get smaller on narrow screens rather than wrap or scroll.

### The search sentence

A new component, `lounge-sentence.tsx`, built like `golf-sentence.tsx` from the same parts (`prose-parts.tsx`: the
tokens, the panels, the GO pill, the sheet a panel becomes on a phone):

> Lounges **[before flying out of]** **[Manila (MNL)]** for **[1 person]** **GO**

- **Way:** "before flying out of" (the default) or "after landing at". Its panel offers the two.
- **Airport:** its panel has a search field. Until two letters are typed it lists the popular airports
  (`POPULAR_AIRPORTS`, as Flights does); after that, the airport index (api-v2's `/airports/search`, the one Flights
  uses). Only what the panel lists can be picked.
  - **Filled in from the start:** the airport the last flight search left from (the search store, as Flights reads
    it), else the one for the page's language (Incheon for Korean, Narita for Japanese, Manila otherwise). So GO can
    be one tap.
  - The index lists our own airports first, then places from Duffel that are not on our list (city codes like
    "Tokyo (TYO)" among them). api-v2 doesn't ask LoungePair about those, so the page shows its "No lounges" state
    for them.
- **People:** 1 to 9, starting at 1. Each person is counted at LoungePair's "from" price, which is an adult's;
  LoungePair's own page sets the final price, children's included.
- **GO** opens `/lounges?airport=MNL&way=out&people=1`, with `way=in` for "after landing at".

### The home page's scroll

- The section of the home page that switches between Hotels, Flights and Golf (the Journey, `stages.ts`) gains a
  Lounges face, under the same flag as the tab. A tab with no face behind it would slide the panel to a place that
  isn't there, so the two must agree.
- **Side:** the centre. Where Golf also shows (staging), Golf and Lounges share it, and switching between them
  changes only the photo.
- **Heading and caption** (`landing.journey.stages.lounges`): "Or" / "wait in comfort." and "Lounge, spa and
  sleep-pod passes at the airport, priced per person and booked on LoungePair."
- **Background:** the new lounge photo (see "The photo"), held still like Flights' and Golf's, over a dark ground
  that shows only if the photo can't load.
- **On a phone** (the stacked page): Lounges is folded into the first section, like Flights (`FOLDED_FACES`). The
  tab switches the search in place, and Lounges gets no section of its own.

## The `/lounges` page

### The address

`app/[locale]/lounges/page.tsx`, behind a layout that answers "not found" where lounges are hidden, as Golf's does.
An address is read in this order:

1. **From a flight.** The address carries a flight search (`origin`, `destination`, dates and travellers, as the
   flight results' address does) and `airport`, an airport that trip leaves from: its origin, or its destination on a
   round trip. It is read by the rules `loungesTrip` (`lounges-page.ts`) uses today, and `way` and `people` are
   ignored. The page shows that airport's departure offers for that flight, leaving out those only the other kind of
   flight can reach, as now.
2. **A lounge search.** Otherwise, `airport`, `way` and `people`:
   - `airport`: three letters, upper-cased. Anything else counts as no airport.
   - `way`: `out` or `in`. Missing or anything else is `out`.
   - `people`: a whole number, held to 1–9. Missing or unreadable is 1.
   - A flight search in the address that doesn't fit `airport` is ignored.
3. **No airport.** The bar, and "Pick an airport to see its lounges".

`loungesPageHref` (`lounges-page.ts`) builds the flight-door address on the new path, so flight cards link straight
to `/lounges`.

**The old address.** `/flights/lounges?…`, with or without a language prefix (`/ko/flights/lounges?…`), forwards
permanently (308) to `/lounges?…`, the query and the language kept.

**Search engines.** `noindex`, canonical `/lounges`, as the old page had. Not in the sitemap.

### The top of the page

Under the site header, as now:

- **A search bar** with the sentence's three choices as buttons: the way ("Flying out" / "Just landed"), the airport,
  and the people. Each opens a small panel, a sheet on a phone. The airport panel behaves like one end of the flight
  results bar's route (`route-editor.tsx`): it empties for typing, offers the popular airports, then the index.
  - Any change runs the new search at once, as a new address in the browser's history, as the flight results bar
    does, so Back returns to the search before.
  - A new airport or way starts the filters over: a terminal at one airport means nothing at another. A change of
    people keeps them.
  - The airport button names the airport as the heading does. On a phone it shows the code only ("MNL"), as the
    flight bar does, so the row fits 360px.
- **From a flight:**
  - The back arrow to the flight search stays, to the left of the bar.
  - The bar starts as "Flying out", the airport, and the flight's adults (the passes the total counts).
  - Any change in the bar makes it a plain lounge search: the flight search leaves the address, and the back arrow
    goes with it.
- **The heading** stays: "Airport lounges in Manila (MNL)", or "Lounges and more in Manila (MNL)" when there are spas,
  sleep pods, dining or activities too. The city comes from api-v2's answer: while it loads, and when there are no
  offers, the code alone, as now.
- **The line under it:**
  - From a flight, as now: "Flying out Tue, Dec 30 · 3 travellers".
  - A lounge search: "Flying out · 1 person", or "Just landed · 2 people".

### The body

As now — the photo cards, the cheapest as the lead card, the filters (type, terminal, price), and the picked bar with
the total and "Continue on LoungePair" — with these changes:

- **Just landed** shows the airport's offers for arriving travellers: those LoungePair says serve arrivals, or both.
- **The flight-kind line.** On a lounge search, a card whose lounge serves only one kind of flight says so on a line of
  its own: "International flights only" or "Domestic flights only". From a flight there is no such line: those
  lounges are already left out.
- **The terminal tip** (on a phone): "Check which terminal your flight leaves from before you buy a pass." when flying
  out, as now; "Check which terminal you land at before you buy a pass." when just landed.
- **The picked bar's total** is the price times the people; from a flight, times its adults, as now.

### Empty and error states

| State | What shows |
|---|---|
| No airport | The bar, and "Pick an airport to see its lounges" with a "Pick an airport" button that opens the bar's airport panel |
| Loading | The skeleton, as now |
| No offers, LoungePair failing, or an airport not on our list | "No lounges to show right now" and Try again, as now. From a flight: the body and "Back to flights" as now. On a lounge search: "We couldn't find lounge passes at this airport. Try again, or pick another airport." and "Change airport", which opens the bar's airport panel |
| The filters leave nothing | As now |

## Data

- **api-v2: no change.** From a flight, the page asks as now, with the flight's `route`. On a lounge search, flying
  out, it asks `POST /referrals/lounges` with `{ airports: [code] }` and no `route`, so nothing is left out for the
  kind of flight.
- **Just landed.** api-v2 answers for an airport a trip lands at only beside one it leaves from (`airports` needs at
  least one). `useLounges` learns to ask about an airport for landing alone: it sends the same code in both lists and
  keeps only the landing answer. With the live provider that is still one LoungePair call: api-v2 shares one fetch
  between the two lists for the same airport (`loungesAt` and its map of fetches in flight) and caches it. The mock
  provider, which keeps nothing, is simply asked twice.
- **The flight-kind line** reads `serves` (`'international' | 'domestic' | null`), which api-v2 already sends on every
  lounge. The app's `Lounge` type gains it.
- **Freshness:** as now. Kept 4 minutes in the browser, and asked again while the page is open.

## Tracking

`lounge_clicked`:

- `placement`: `lounges_page` from a flight, as now, and a new `lounge_search` on a lounge search. The flight card,
  the confirmation and My Trips keep theirs.
- `leg`: from a flight as now (`outbound`, `return`). On a lounge search, `outbound` flying out, `arrival` just landed.

LoungePair reports one tag per brand, so this is the only count of which way in sends people there.

## Words

In en, ko, ja and zh. Each new key is listed in `NEEDS_NATIVE_REVIEW.md`, as the earlier lounge keys were, and
covered by the lounge keys test (`lounges-keys.test.ts`). Where they go:

- the tab: `landing.search.searchMode.lounges` ("Lounges");
- the home page face: `landing.journey.stages.lounges`;
- the sentence: `search.lounges.*`, beside Golf's `search.golf.*`;
- the page's new lines, states and bar: `flights.lounges.page.*`, with the existing ones;
- the flight-kind line: `flights.lounges.serves.international` and `.domestic`.

The existing `flights.lounges.*` keys stay where they are: moving them would change nothing anyone sees.

## The photo

A photo of an airport lounge from a free-to-use library (Unsplash or Pexels, whose licences allow commercial use
without credit). Claude shows the user a few candidates, each with its page and licence, before adding one. The one
picked is saved as `public/images/destinations/airport-lounge.webp`, at the size and quality of `airport-dusk.webp`.
Until then the Lounges face uses `airport-dusk.webp`.

## Testing

Unit and component tests (vitest), each written to fail first:

- **The address reader:** a flight's address (its origin; a round trip's destination; an airport the trip doesn't leave
  from); a lounge search (`way` in, out, missing and unknown; `people` missing, 0, 12 and "two"; `airport` in lower
  case, missing and too long); no airport.
- **The old address:** `/flights/lounges?…`, and the same under a language prefix, forwarded to `/lounges?…`, the query
  kept.
- **The sentence:** each choice; the airport filled in (from the last flight search; from the page's language); GO's
  address.
- **The tab and the face:** there with lounges shown, gone with them hidden, and the tabs agreeing with the faces.
- **The page:** flying out; just landed; from a flight (the back arrow, no flight-kind lines, the flight's rules); a
  change in the bar dropping the flight; a new airport starting the filters over, and a change of people keeping
  them; no airport; no offers; LoungePair failing; the flight-kind lines; the total; the tracking fields.
- **`useLounges`:** an airport for landing alone is asked in both lists, and only the landing answer is kept.
- **Words:** every new key, in all four languages.

Then in a real browser, against api-v2 with `LOUNGE_PROVIDER=mock`: both ways in; flying out and just landed at
Manila; Hong Kong failing; a phone 360px wide (the tabs, the bar); light and dark. loungepair.com is blocked by
hostname in the test browser, so no real click is counted.

## Before production (the user's, not built here)

- LoungePair's OK for the new placement: the Lounges tab, the home page face, and lounge searches with no flight.
- LoungePair's rate limit for our token, since more airports will be asked about.
- The rest as before: `NEXT_PUBLIC_SHOW_LOUNGES` per deployment, api-v2 with `LOUNGE_PROVIDER=loungepair`, and both
  repos shipped together.

## Not in this design

- A Lounges link in the site header, or an icon in the phone's bottom bar (not chosen).
- A date in the lounge search.
- Links to `/lounges` from the flight confirmation or My Trips.
- A strip of popular airports or lounges under the sentence, as Golf has its courses.
- An airport list for lounges only (just our own airports, without Duffel's), which would need an api-v2 change.
- Letting search engines index `/lounges`.
- Moving the lounge code out of `features/referrals`.
