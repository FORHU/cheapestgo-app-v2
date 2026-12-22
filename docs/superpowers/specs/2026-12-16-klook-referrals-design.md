# Klook referrals on hotel search — design

- **Date:** 2026-12-16
- **Status:** approved in brainstorming, not yet planned
- **Repos:** cheapestgo-app-v2 (most of it), cheapestgo-api-v2 (the click link only)
- **Branch it builds on:** `feat/referral-offers` in both (renamed from `feat/price-comparison`), where the flight "Recommended Referrals" live

## Goal

Earn on hotel searches the way flight search earns through Aviasales: show travellers Klook's
offers for the place they are searching, and credit every booking they make there to CheapestGo
through Travelpayouts.

## Constraints that shaped it

- **No hotel prices.** No Travelpayouts program gives hotel price data since Hotellook's API was
  switched off (October 2025). The account has joined Aviasales and Klook; Klook offers no data
  API. So every Klook offer here is a **link to a Klook page**, never a priced card.
- **Klook links earn only once converted.** A plain klook.com link carries no affiliate id at all
  (unlike Aviasales, whose links carry our marker). A click is credited only when it goes through
  a link Travelpayouts' Links API made — the same `POST /api/v2/referrals/link` step the
  "Taking you to Aviasales…" page already takes.
- **Klook names places by its own ids**, and publishes no list. The ids are kept by hand.
- **The flight referrals stay as they are.** Nothing here changes their offers, cards or Duffel's
  list; the only shared pieces touched are the partner allow-list and the click-link endpoint.

## Decisions taken in brainstorming

| Question | Decision |
|---|---|
| What the hotel referral shows | Links now, no prices. Built so a priced partner can be added later. |
| Where | Map view: a **Klook dropdown on the top bar**. List view: a **"Recommended Referrals" section** under the hotel results. |
| What the dropdown lists | One item per Klook category, for the searched city: hotels, tours & things to do, transport & airport transfers. |
| A city not on the Klook list | Still shown; each item opens that category's Klook home page. |
| Where the links are built | **In the app** (approach B). The server only converts a link at click time. A priced partner later will need a server endpoint of its own; that is accepted. |

## What the traveller sees

### Map view: the Klook menu

- A **Klook** button on the map's top bar (`SearchTopBar`), in the left group after filters and
  nearby places. Map view only, as nearby places is: the list view does not pass it.
- Below `md` it is a 36px icon circle like its neighbours (a `Ticket` icon); from `md` up it is a
  pill at the bar's 40px height: icon, "Klook", chevron.
- It opens a panel hanging under the button (same motion and offset as the filters panel, the
  bar's palette from `barStyles(tone)`). The panel closes on a click outside it, on Esc (focus goes
  back to the button), and when an item is chosen.
- **Header:** "{city} on Klook", or "Explore on Klook" when the search names no city (a map area).
- **Items**, in this order, each a link that opens `/go/klook?to=<Klook link>&from=map_menu` in a
  new tab:
  1. **Hotels** — second line: the stay, e.g. "12–15 Jan · 2 guests"
  2. **Tours & things to do**
  3. **Transport & airport transfers**
- **Footer:** "Booked and paid on Klook. Prices are confirmed there."
- Accessibility: a disclosure, not an ARIA menu — the button carries `aria-expanded` and
  `aria-controls`; the panel is a list of ordinary links, each announcing that it opens in a new
  tab (the flights' existing "(opens in a new tab)" string).

### List view: the "Recommended Referrals" section

- Under `HotelResults`, inside the same width cap, outside its sorting, filters and "Show more".
- The **same three items as cards**, with the same footer line. Each opens
  `/go/klook?to=<Klook link>&from=list_section` in a new tab.
- Shown for every search, including one that failed or found nothing, as the flight section is.
- Hidden while stays are under maintenance (the page already replaces both views then).

### The redirect page

`/go/klook` is the existing "Taking you to {partner}…" page with Klook added as a partner. Its
icon becomes per partner: Aviasales keeps the plane; Klook gets the `Ticket` icon. Its copy is
already partner-neutral.

## Klook links

One function builds the three items from the search, and both the menu and the section draw from
it, so they cannot disagree:

```ts
klookOffers(search: KlookSearch): KlookOffer[]

interface KlookSearch {
  city: string | null;        // canonicalCity, else the destination's part before the first comma
  countryCode: string | null;
  checkIn: string | null;     // YYYY-MM-DD
  checkOut: string | null;
  adults: number;
  rooms: number;
}

interface KlookOffer {
  category: 'hotels' | 'things_to_do' | 'transport';
  url: string;                // the plain Klook link, before Travelpayouts converts it
}
```

### The city list

Ported from api-v2's deleted `src/lib/recommendations/klookCities.ts` (in git at `b1bf341`):
21 entries (19 cities; Cebu and Davao under two names each) keyed by `placeKey` — capitals, accents dropped,
words joined by underscores — each with Klook's id and the country it is in:

`MANILA 96 PH`, `MAKATI 10908 PH`, `CEBU / CEBU_CITY 97 PH`, `BORACAY 701053 PH`,
`DAVAO / DAVAO_CITY 331 PH`, `PUERTO_PRINCESA 88695 PH`, `BAGUIO 365498 PH`, `SEOUL 13 KR`,
`BUSAN 46 KR`, `JEJU 20544 KR`, `TOKYO 28 JP`, `OSAKA 29 JP`, `BANGKOK 4 TH`, `SINGAPORE 6 SG`,
`HONG_KONG 2 HK`, `TAIPEI 19 TW`, `KUALA_LUMPUR 49 MY`, `BALI 8 ID`, `DUBAI 78 AE`.

Each entry also gets an optional **`destination`**, Klook's destination path for the city
(`c13-seoul`), filled in only once its transport page has been opened and checked by eye. A city
matches only when the search's country is the entry's, or the search names no country, so a
namesake elsewhere is not sent to the wrong city.

### The links

No language in any path: Klook sends each visitor to their own country's site.

| Item | Listed city | Otherwise |
|---|---|---|
| Hotels | `https://www.klook.com/hotels/searchresult/?city_id={id}&stype=city&svalue={id}&check_in={checkIn}&check_out={checkOut}&room_num={rooms}&adult_num={adults}&child_num=0` | `https://www.klook.com/hotels/` (also when either date is missing) |
| Tours & things to do | `https://www.klook.com/search/result/?query={city}` — works for any city name (checked 2026-12-11) | the same, when there is a city; `https://www.klook.com/` when there is none |
| Transport & airport transfers | `https://www.klook.com/destination/{destination}/4-transport/` (Seoul's checked 2026-12-16: transfers, rail and car rentals on one page) | `https://www.klook.com/airport-transfers/`, also for a listed city with no `destination` yet |

Children are left out of the hotel link (`child_num=0`): Klook asks for each child's age, and the
search does not carry ages. The adults still are.

## App changes (cheapestgo-app-v2)

| File | Change |
|---|---|
| `src/features/referrals/lib/klook.ts` (new) | The city list, `placeKey`, `klookOffers`. |
| `src/features/referrals/components/klook-menu.tsx` (new) | The map bar's button and panel. |
| `src/features/referrals/components/hotel-referrals.tsx` (new) | The list view's section. |
| `src/features/referrals/lib/partners.ts` | `klook`: hosts `www.klook.com`, `klook.com`; paths `/hotels/`, `/search/result/`, `/destination/`, `/airport-transfers/` and the site root; plus an icon per partner. |
| `src/features/referrals/components/partner-redirect.tsx` | The partner's icon instead of the fixed plane; reads `from` and passes it on. |
| `src/app/[locale]/go/[partner]/page.tsx` | Passes `from` (`map_menu` or `list_section`; anything else is dropped) to the redirect. |
| `src/features/referrals/api/referral-flights.api.ts` | `fetchReferralLink(partner, url, placement?, signal?)` for any partner. |
| `src/features/referrals/lib/analytics.ts` | Two events, below. |
| `src/features/search/components/search-top-bar.tsx` | An optional `klook?: KlookSearch` prop; present → the menu is drawn, as `pois` works. |
| `src/app/[locale]/search/page.tsx` | Builds the `KlookSearch` from the page's own values; passes it to the map view's bar and renders the section under the list. |
| `src/locales/{en,ja,ko,zh}.json` | `hotels.referrals.*`, below. |

### Analytics

Pushed to `window.dataLayer` like the flight events, with their own names, because the flight
events carry fields a link has none of (price, airline, stops):

- `referral_menu_opened` — `{ referral_partner: 'klook', city }`
- `referral_link_clicked` — `{ referral_partner: 'klook', category, placement, city, check_in, check_out }`

### Copy (en)

| Key | Text |
|---|---|
| `hotels.referrals.button` | Klook |
| `hotels.referrals.menuTitle` | {city} on Klook |
| `hotels.referrals.menuTitleNoCity` | Explore on Klook |
| `hotels.referrals.sectionTitle` | Recommended Referrals |
| `hotels.referrals.hotels` | Hotels |
| `hotels.referrals.thingsToDo` | Tours & things to do |
| `hotels.referrals.transport` | Transport & airport transfers |
| `hotels.referrals.stay` | {dates} · {guests, plural, one {# guest} other {# guests}} |
| `hotels.referrals.disclaimer` | Booked and paid on Klook. Prices are confirmed there. |

ja, ko and zh get translations of the same strings; "Klook" stays as is.

## API changes (cheapestgo-api-v2)

All in `src/lib/referrals/links.ts` and its route; the flight offers are not touched.

- **Request:** `{ partner: 'aviasales' | 'klook', url, placement?: 'map_menu' | 'list_section' }`.
  `partner` still defaults to `aviasales`, so the flight page's requests are unchanged. Each
  partner checks its own link: https, no login in it, one of its hosts, one of its paths (Klook's
  as in the app's allow-list above). Anything else is a 422.
- **Sub ids** (how the Travelpayouts dashboard tells placements apart), fixed by the server, never
  taken from the request:

  | partner | placement | sub id |
  |---|---|---|
  | aviasales | any | `grok_flight_search` (unchanged) |
  | klook | `map_menu` | `hotel_map_klook` |
  | klook | `list_section` | `hotel_list_klook` |
  | klook | none | `hotel_klook` |

- **Cache key:** includes the partner and the sub id (today it uses the flight sub id constant).
- **When the Links API cannot convert** (unset `TRAVELPAYOUTS_TRS`, a refusal, a failure, a
  timeout, or `REFERRAL_PROVIDER=mock`): Aviasales as today (its link plus our marker); Klook gets
  its plain link back, `tracked: false`, so the traveller still reaches Klook. The click is not
  credited, and a warning is logged naming the partner.

## Errors and edge cases

- The menu and section make no request to show; only a click calls the server, from the redirect
  page, which already falls back to the plain link after 4s.
- A `/go/klook?to=` link that is not on Klook's hosts and paths shows "This link can't be opened."
- A search with no city (map area) still shows the menu and section, every item on its Klook home
  page.
- A Default Stay (dates the page picked) is what the hotel link carries, the same dates the page
  is quoting.

## Testing

**App (vitest):**
- `klook.test.ts` — a listed city (every query parameter); the same name with another country
  → home pages; no country → matched; accents and "City, Country" forms; no city; a missing
  date → hotel home page; a listed city without `destination` → the transfers page; rooms and
  adults carried, children not.
- `partners.test.ts` — Klook's hosts and paths allowed; another host, http, a login in the link,
  and a path outside the list refused.
- `klook-menu.test.tsx` — opens and closes (button, outside click, Esc with focus back); the three
  links point at `/go/klook?to=…&from=map_menu` and open in a new tab; header with and without a
  city; the opened event is pushed.
- `hotel-referrals.test.tsx` — the same three items with `from=list_section`; the click event.
- `partner-redirect.test.tsx` — Klook's page shows its icon and sends `placement`.
- The search page: the menu only in the map view; the section only in the list view.

**API (vitest):** `referrals.links.test.ts` and `referrals.route.test.ts` — Klook links accepted
and refused as above; each placement's sub id; the cache key differs per sub id; Klook's
fallback carries no marker; Aviasales requests without `partner` behave exactly as before.

**By hand** (v2 local QA: app on :3001): search Seoul hotels, open the map, open the Klook menu,
click each item, and check that the tab converts to a Travelpayouts link and lands on Klook's
Seoul page for that category; then once from the list section. The click shows on the
Travelpayouts dashboard under its sub id.

## Out of scope

- Prices of any kind, and Agoda or any other partner.
- Klook on the hotel details page.
- Splitting "Transport & airport transfers" into airport transfers and car rentals. Klook also has
  per-city airport-transfer pages (`/airport-transfers/city/28-tokyo-airport/`); if each city's
  can be checked, a separate item is a small follow-up.
- Any change to the flight referrals beyond the shared allow-list and link endpoint.
