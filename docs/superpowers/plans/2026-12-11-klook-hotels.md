# Klook Hotel Referral Links Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** On the hotel search page, "Compare prices" offers a "Check Klook" link. It opens Klook's hotel search for the same city, dates and adults, and earns through our Travelpayouts account.

**Architecture:** One new `travelpayouts` entry in the API's partner catalogue, plus a small table of Klook city ids. Everything after that already exists: the API converts the URL to a tracked link, ranks it, and the app draws the button. The app needs no change.

**Tech Stack:** Express, zod, vitest (`cheapestgo-api-v2`).

---

## What is already known (checked 2026-12-11)

- **No signup is needed.** Our Travelpayouts account already converts Klook hotel URLs, to `https://klook.tpo.li/…`.
- **The tracked link keeps the search.** It redirects through `affiliate.klook.com` to `klook.com/hotels/searchresult/` with the city, dates and guests intact.
- **Klook names a city by its own number**, such as 13 for Seoul, and does not publish a list. The ids in Task 1 come from the addresses of Klook's own pages, except Dubai's, which comes from a third-party example of a Klook search URL.
- **Klook publishes no hotel price we can use**, so Klook is a link, never a priced card.
- **Klook answers automated browsers with a 403.** Check its pages by hand, in a normal browser.
- **The code below has been run.** In a throwaway copy, all 255 recommendation tests and the type-check passed.

## Where the link shows

| Page | Klook hotels |
|---|---|
| Hotel search, "Compare prices" | "Check Klook", after Traveloka |
| "Picked for your trip" strip | Only for a visitor with no Traveloka campaign: the strip keeps one partner hotel, and Traveloka comes first |
| A hotel's own page | Never: that page does not advertise other hotels |

A destination with no Klook id opens Klook's hotel page instead of a search. So does one spelled in Korean, Japanese or Chinese.

## Files

All in `C:\Users\USER\Documents\GitHub\cheapestgo-api-v2-nearby`, branch `feat/price-comparison`.

| File | Change |
|---|---|
| `src/lib/recommendations/klookCities.ts` | Create: a destination's Klook city id |
| `src/__tests__/recommendations.klookCities.test.ts` | Create |
| `src/lib/recommendations/partnerCatalogue.ts` | Add the `klook_hotels` entry |
| `src/lib/recommendations/compare.ts` | Add Klook to `BRAND_ORDER` |
| `src/__tests__/recommendations.partners.test.ts` | Two new tests, two updated lists |
| `src/__tests__/recommendations.compareService.test.ts` | One updated list |
| `.env.example`, and your own `.env` | Name Klook in `TRAVELPAYOUTS_PROGRAMS` |

## Before you start

The branch holds finished but uncommitted work (flight deals, Klook activities, the Aviasales search link) in two of the files above. Commit it first, or Task 2's commit will sweep it in:

```bash
cd /c/Users/USER/Documents/GitHub/cheapestgo-api-v2-nearby
git status --short
git add src
git commit -m "feat(recommendations): landing flight deals, Klook activities and an Aviasales search link

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 1: Klook city ids

**Files:**
- Create: `src/lib/recommendations/klookCities.ts`
- Test: `src/__tests__/recommendations.klookCities.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, it, expect } from 'vitest';
import { klookCityId } from '@/lib/recommendations/klookCities';

describe('klookCityId', () => {
    it('finds a listed city however it is written', () => {
        expect(klookCityId({ city: 'Seoul', countryCode: 'KR' })).toBe(13);
        expect(klookCityId({ city: ' kuala lumpur ' })).toBe(49);
        expect(klookCityId({ city: 'Cebu' })).toBe(klookCityId({ city: 'Cebu City' }));
    });

    it('has no id for a city not listed', () => {
        expect(klookCityId({ city: 'Reykjavik', countryCode: 'IS' })).toBeNull();
        expect(klookCityId({ city: '서울', countryCode: 'KR' })).toBeNull();
    });

    it('has no id for a namesake in another country', () => {
        expect(klookCityId({ city: 'Manila', countryCode: 'US' })).toBeNull();
    });
});
```

- [ ] **Step 2: Run it to see it fail**

Run: `npx vitest run src/__tests__/recommendations.klookCities.test.ts`
Expected: FAIL, cannot resolve `@/lib/recommendations/klookCities`.

- [ ] **Step 3: Write `klookCities.ts`**

`placeKey` already exists in `hotelGeos.ts`. It turns "Kuala Lumpur" into `KUALA_LUMPUR`.

```ts
import { placeKey } from '@/lib/recommendations/hotelGeos';
import type { Trip } from '@/lib/recommendations/types';

/**
 * Klook's city ids for its hotel search, by the city's placeKey (hotelGeos.ts).
 *
 * Klook names a place by its own numeric id and does not publish a list. To add a city, search
 * "<city> hotels klook" and take the number from the page's address: klook.com/hotels/city/13-seoul-hotels/
 * and klook.com/destination/c13-seoul/3-hotel/ both say 13. These ids are the same for every visitor
 * and carry no secret, so unlike Traveloka's they live here and not in the env.
 *
 * `country` guards against a namesake: a city of that name in another country gets no id.
 */
const CITIES: ReadonlyMap<string, { id: number; country: string }> = new Map(Object.entries({
    MANILA:          { id: 96,     country: 'PH' },
    MAKATI:          { id: 10908,  country: 'PH' },
    CEBU:            { id: 97,     country: 'PH' },
    CEBU_CITY:       { id: 97,     country: 'PH' },
    BORACAY:         { id: 701053, country: 'PH' },
    DAVAO:           { id: 331,    country: 'PH' },
    DAVAO_CITY:      { id: 331,    country: 'PH' },
    PUERTO_PRINCESA: { id: 88695,  country: 'PH' },
    BAGUIO:          { id: 365498, country: 'PH' },
    SEOUL:           { id: 13,     country: 'KR' },
    BUSAN:           { id: 46,     country: 'KR' },
    JEJU:            { id: 20544,  country: 'KR' },
    TOKYO:           { id: 28,     country: 'JP' },
    OSAKA:           { id: 29,     country: 'JP' },
    BANGKOK:         { id: 4,      country: 'TH' },
    SINGAPORE:       { id: 6,      country: 'SG' },
    HONG_KONG:       { id: 2,      country: 'HK' },
    TAIPEI:          { id: 19,     country: 'TW' },
    KUALA_LUMPUR:    { id: 49,     country: 'MY' },
    BALI:            { id: 8,      country: 'ID' },
    DUBAI:           { id: 78,     country: 'AE' },
}));

/** The destination's Klook city id, or null for a city not listed or its namesake elsewhere. */
export function klookCityId({ city, countryCode }: Trip['destination']): number | null {
    const known = CITIES.get(placeKey(city));
    if (!known || (countryCode && countryCode !== known.country)) return null;
    return known.id;
}
```

- [ ] **Step 4: Run it to see it pass**

Run: `npx vitest run src/__tests__/recommendations.klookCities.test.ts`
Expected: PASS, 3 tests.

- [ ] **Step 5: Commit**

```bash
git add src/lib/recommendations/klookCities.ts src/__tests__/recommendations.klookCities.test.ts
git commit -m "feat(recommendations): Klook city ids for hotel searches

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 2: The Klook hotel link

**Files:**
- Modify: `src/lib/recommendations/partnerCatalogue.ts` (the imports, and above the `key: 'booking'` entry)
- Modify: `src/lib/recommendations/compare.ts:7`
- Test: `src/__tests__/recommendations.partners.test.ts`, `src/__tests__/recommendations.compareService.test.ts`

- [ ] **Step 1: Write the failing tests**

In `recommendations.partners.test.ts`, above `it('builds a Klook search for the city', …)`, add:

```ts
    it('builds a Klook hotel search for the city, dates and adults', () => {
        const url = plain('klook_hotels').buildUrl(stay().trip)!;
        expect(url.startsWith('https://www.klook.com/hotels/searchresult/?')).toBe(true);
        // the child is left out: Klook asks for ages, which a trip does not carry
        expect(params(url)).toEqual({
            city_id: '13', stype: 'city', svalue: '13',
            check_in: '2027-01-10', check_out: '2027-01-17', room_num: '1', adult_num: '2', child_num: '0',
        });
    });

    it("opens Klook's hotel page for a city with no Klook id, or a stay without dates", () => {
        const klook = plain('klook_hotels');
        expect(klook.buildUrl({ ...stay().trip, destination: { city: 'Reykjavik' } })).toBe('https://www.klook.com/hotels/');
        expect(klook.buildUrl({ ...stay().trip, checkIn: undefined, checkOut: undefined })).toBe('https://www.klook.com/hotels/');
    });
```

In the same file, in `keeps catalogue order and skips entries the trip cannot use`, the list becomes:

```ts
            'Traveloka:hotel', 'Traveloka:flight', 'Klook:hotel', 'Booking.com:hotel', 'Klook:activity', 'GetYourGuide:activity',
            'Traveloka:activity', 'Traveloka:esim', 'Traveloka:transfer',
```

In `offers every Travelpayouts program while TRAVELPAYOUTS_PROGRAMS is empty`, Klook appears twice, once for hotels and once for activities:

```ts
            .toEqual(['Klook', 'Booking.com', 'Aviasales', 'Trip.com', 'Klook', 'GetYourGuide']);
```

In `offers only the Travelpayouts programs TRAVELPAYOUTS_PROGRAMS names`, the comment is out of date. Replace it with:

```ts
        // Booking.com and GetYourGuide wait for 5,000 monthly users; Klook is joined but not listed here
```

In `recommendations.compareService.test.ts`, in `compares a hotel search`, replace the last `expect` with:

```ts
        expect(res.compare.map(label)).toEqual(['Traveloka', 'Klook', 'Booking.com']);
        expect(urlOf(res.compare[1])).toBe(converted(
            'https://www.klook.com/hotels/searchresult/?city_id=13&stype=city&svalue=13'
            + '&check_in=2027-01-10&check_out=2027-01-17&room_num=1&adult_num=2&child_num=0',
        ));
```

- [ ] **Step 2: Run them to see them fail**

Run: `npx vitest run src/__tests__/recommendations.partners.test.ts src/__tests__/recommendations.compareService.test.ts`
Expected: 5 failures, the two new tests and the three changed lists.

- [ ] **Step 3: Add the catalogue entry**

In `partnerCatalogue.ts`, below the `hotelGeos` import:

```ts
import { klookCityId } from '@/lib/recommendations/klookCities';
```

Directly above the entry with `key: 'booking'`:

```ts
    {
        // Klook's hotel search names the city by Klook's own id (klookCities.ts). A city without
        // one, and a stay without dates, opens Klook's hotel page instead. No language in the path:
        // Klook sends each visitor to their own country's site. Children are left out, as Klook
        // asks for their ages, which a trip does not carry. Ahead of Booking.com, which waits for
        // 5,000 monthly users: Klook's links convert already (2026-12-11).
        key: 'klook_hotels',
        brand: 'Klook',
        kind: 'hotel',
        network: 'travelpayouts',
        buildUrl: (trip) => {
            const cityId = klookCityId(trip.destination);
            if (!cityId || !trip.checkIn || !trip.checkOut) return 'https://www.klook.com/hotels/';
            const url = new URL('https://www.klook.com/hotels/searchresult/');
            url.searchParams.set('city_id', String(cityId));
            url.searchParams.set('stype', 'city');
            url.searchParams.set('svalue', String(cityId));
            url.searchParams.set('check_in', trip.checkIn);
            url.searchParams.set('check_out', trip.checkOut);
            url.searchParams.set('room_num', '1');
            url.searchParams.set('adult_num', String(trip.adults));
            url.searchParams.set('child_num', '0');
            return url.toString();
        },
    },
```

In `compare.ts`, put Klook second:

```ts
export const BRAND_ORDER: readonly string[] = ['Traveloka', 'Klook', 'Booking.com', 'Trip.com'];
```

- [ ] **Step 4: Run the recommendation tests and the type-check**

Run: `npx vitest run src/__tests__/recommendations` then `npx tsc --noEmit`
Expected: 20 files and 255 tests pass; the type-check prints nothing.

- [ ] **Step 5: Commit**

```bash
git add src/lib/recommendations/partnerCatalogue.ts src/lib/recommendations/compare.ts src/__tests__/recommendations.partners.test.ts src/__tests__/recommendations.compareService.test.ts
git commit -m "feat(recommendations): Klook hotel links in the price comparison

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: Turn it on locally and check it

**Files:**
- Modify: `.env` (not committed), `.env.example`

- [ ] **Step 1: Name Klook as a joined program**

In `.env` and in `.env.example`, change `TRAVELPAYOUTS_PROGRAMS=Aviasales` to:

```
TRAVELPAYOUTS_PROGRAMS=Aviasales,Klook
```

This one setting covers the whole brand, so it also turns on the Klook activities card in "Picked for your trip".

- [ ] **Step 2: Restart the API, then ask it for a comparison**

Restart matters: `.env` is read once, at boot. In Git Bash:

```bash
curl -s http://localhost:4000/api/v2/recommendations/compare \
  -H 'content-type: application/json' \
  -d '{"surface":"hotel_search","trip":{"destination":{"city":"Manila","countryCode":"PH"},"checkIn":"2027-01-20","checkOut":"2027-01-22","adults":2,"currency":"PHP","locale":"en"}}'
```

Expected: `compare` lists Traveloka, then Klook with a `https://klook.tpo.li/…` URL.

If Klook is missing, look in the API log for `partner link not converted` and its `code`.

- [ ] **Step 3: Check it on the page**

Search hotels in Manila at `http://localhost:3002`, the app's dev server. The local catalogue is Philippines only. Under "Also check prices on", expect "Check Traveloka" and then "Check Klook".

- [ ] **Step 4: Click "Check Klook" in a normal browser, for each of these**

| Search | Klook must show |
|---|---|
| Manila, 2 nights, 2 adults | Manila hotels, the same dates, 1 room, 2 adults |
| Cebu City, 2 adults and 1 child | Cebu hotels, 2 adults |
| Boracay | Boracay hotels |
| Lapu-Lapu City (no Klook id) | Klook's hotel page |

A city that opens somewhere else has a wrong id in `klookCities.ts`. Correct it there.

- [ ] **Step 5: Confirm the clicks are tracked**

In the Travelpayouts dashboard, the Klook clicks appear under sub id `grok_hotel_search`. Allow a few hours.

While there, read Klook's hotel commission and cookie length. Travelpayouts' public page says 5% for everything except special activities and names no hotel rate. Third-party sites say hotel clicks count for only 7 days.

- [ ] **Step 6: Commit**

```bash
git add .env.example
git commit -m "chore(recommendations): list Klook among the joined Travelpayouts programs

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4: Turn it on for the deployed sites

Do this when `feat/price-comparison` ships; the app and API branches go together. The deployed sites have no Travelpayouts settings yet, so partner links that need Travelpayouts are off there.

- [ ] **Step 1: Set four values in the GitHub environments of `cheapestgo-api-v2`** (not the app repo), for each site that should show Klook:

| Name | Value |
|---|---|
| `TRAVELPAYOUTS_API_TOKEN` (secret) | as in the local `.env` |
| `TRAVELPAYOUTS_MARKER` | as in the local `.env` |
| `TRAVELPAYOUTS_TRS` | as in the local `.env` |
| `TRAVELPAYOUTS_PROGRAMS` | `Aviasales,Klook` |

`deploy-dev.yml` already passes all four to the API, so the workflow needs no change.

Leave `production-airanggo` out for now. The Travelpayouts project is registered for cheapestgo.com, as the Drive script is. Clicks from the second site would be traffic the project never declared.

- [ ] **Step 2: Deploy, then repeat Task 3 steps 3 and 4 on the site.** There, search Seoul and Tokyo too: the deployed catalogue is not limited to the Philippines.

**Turning it off:** take `Klook` out of `TRAVELPAYOUTS_PROGRAMS` and redeploy.

---

## Not in this plan

- **Klook prices.** Klook's hotel prices are not available to affiliates through Travelpayouts.
- **A link to one particular hotel on Klook.** That needs Klook's own hotel ids, matched hotel by hotel.
- **Joining Klook's own affiliate program directly.** Travelpayouts already pays for these links.
