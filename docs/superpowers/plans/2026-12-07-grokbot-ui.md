# Grokbot UI, Partner Banners and Travelpayouts Drive — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Show Grokbot's picks (`POST /api/v2/recommendations`) on the hotel search, flight search and property pages. Add config-driven partner banners. Load the Travelpayouts Drive script on the landing page so Travelpayouts can verify the site.

**Architecture:** A new `src/features/recommendations` feature has four parts: an API client, a react-query hook, pure request builders (one per page), and a card plus strip that render the picks. Each page builds its request from data it already holds and renders `<TripRecommendations>`. While the API answers `disabled`, fails or returns no picks, the strip renders nothing, so this can ship before the keys exist. Banners and Drive live in `src/features/partners`:
- **Banners** are a typed config, empty until a programme issues a creative. Each banner only goes into a named slot.
- **Drive** is one `next/script` tag. It loads only when its env var is set, it is rendered only on the landing page, and a test keeps it there.

**Tech Stack:** Next 15 App Router, React 18, next-intl 4 (en/ko/ja/zh), @tanstack/react-query 5, Tailwind, lucide-react, Vitest + jsdom + Testing Library.

**Source of truth for the API contract:** api-v2 `src/lib/recommendations/types.ts` on branch `feat/grokbot-recommender`, plus the spec `docs/superpowers/specs/2026-12-04-grokbot-recommender-design.md` (the "Response" section and decision 8).

---

## Before you start

- **Branch:** `git checkout -b feat/grokbot-ui feat/affiliate-referral-link`. That branch is staging plus the Grokbot glossary entry and spec status. If `docs/superpowers/plans/2026-12-04-grokbot-recommender.md` is untracked, leave it alone; it is not part of this work.
- **Run Vitest from an uppercase drive letter.** Run it from `C:\Users\USER\Documents\GitHub\cheapestgo-app-v2-nearby`, not `c:\…`. With a lowercase `c:\` working directory, `vi.mock` silently fails to apply, which gives about 35 false failures. In PowerShell, first run `Set-Location C:\Users\USER\Documents\GitHub\cheapestgo-app-v2-nearby`.
- **This checkout's `.env` breaks some checks.** The `use-auth` test and a local production build fail because of it. If a check fails in a file this plan did not touch, re-run it in a clean worktree before treating it as a regression.
- Package manager: `pnpm`. Scripts: `pnpm test` (vitest run), `pnpm type-check` (tsc --noEmit), `pnpm lint` (next lint).

## Decisions this plan makes

The spec left all UI out of scope ("cards, placement, disclosure copy"), so this plan decides it:

1. **Surfaces: hotel search, flight search and the property page.**
   - Hotel search gets the strip in the **list view only**. The map view is untouched for now.
   - Booking confirmation and chat are not part of this plan.
2. **The page asks only once its own results are in.** For hotels that means `status === 'done'`; for flights, `state.status === 'success'`. It sends the **cheapest ten priced** results, not the order shown on screen, so re-sorting the list sends nothing new (the query is keyed on the request body).
3. **The property page never shows another hotel.** It asks only for `activity`, `esim`, `insurance`, `transfer` and `airport_service`. A Booking.com search sitting under the hotel we are selling would turn "alongside" into "instead" (spec decision 2).
4. **Loading, disabled, error and empty all render nothing.** There is no skeleton and no error message. The strip is an extra and must never hold up or clutter the results.
5. **Own picks and partner picks look different.**
   - Own picks have a filled button, no badge, and go to a CheapestGo page: a hotel link, or the flight page's own select, which re-checks the fare.
   - Partner picks carry a **Sponsored** badge and an outlined button. They open in a new tab with `rel="sponsored noopener"`.
   - When any partner pick is shown, one disclosure line sits under the strip.
   - Only `https:` partner links are rendered.
6. **Partner banners are a typed config with three slots:** `landing`, `hotel_search` and `flight_search`.
   - The config starts **empty**, so nothing shows until a programme issues a creative.
   - Creatives are served exactly as issued, with a plain `<img>`, not `next/image`. The optimiser would re-encode them and stop animated ones, and programmes forbid altering creatives.
   - Script-based Travelpayouts widgets are **not** included.
7. **Travelpayouts Drive goes on the landing page only.**
   - It is gated by `NEXT_PUBLIC_TRAVELPAYOUTS_DRIVE_SRC`, which only accepts an `https://emrldtp.com/` URL.
   - The variable is passed as a Docker build arg, like the other `NEXT_PUBLIC_*` values.
   - A test fails if any other file renders Drive.
   - Its link switching and recommendation blocks are switched off in the Travelpayouts dashboard, which is a manual step.
8. **No click tracking.** A redirect endpoint is out of scope in the spec. Travelpayouts reports clicks by `sub_id = grok_<surface>`.
9. **The ko/ja/zh strings are written by Claude.** They are listed in `src/locales/NEEDS_NATIVE_REVIEW.md` for a native speaker.

## File structure

```
src/features/recommendations/
  api/recommendations.api.ts         types mirroring api-v2 + fetchRecommendations()
  hooks/useRecommendations.ts        react-query wrapper: request | null → picks[]
  lib/build-request.ts               hotelSearchRequest / flightSearchRequest / propertyRequest (pure)
  components/recommendation-card.tsx one pick: icon, badge, title, line, price, action; canShow()
  components/recommendations-strip.tsx  heading + cards + disclosure; renders nothing when empty
  components/trip-recommendations.tsx   hook + strip, what the pages render
  __tests__/fixtures.ts              shared picks and request
  __tests__/useRecommendations.test.tsx
  __tests__/build-request.test.ts
  __tests__/recommendation-card.test.tsx
  __tests__/recommendations-strip.test.tsx
src/features/partners/
  config/banners.ts                  BannerSlot, PartnerBannerEntry, PARTNER_BANNERS (empty), bannerFor()
  components/partner-banner.tsx      one slot's banner, labelled Sponsored
  components/travelpayouts-drive.tsx next/script tag, env-gated
  __tests__/partner-banner.test.tsx
  __tests__/travelpayouts-drive.test.tsx
  __tests__/drive-src.test.ts
  __tests__/drive-placement.test.ts  Drive is rendered by the landing page and nowhere else
src/locales/{en,ko,ja,zh}.json       + `recommendations`, `partners` namespaces
src/locales/__tests__/recommendations-keys.test.ts
src/locales/NEEDS_NATIVE_REVIEW.md   + a section for the new strings
src/shared/lib/env.ts                + NEXT_PUBLIC_TRAVELPAYOUTS_DRIVE_SRC (driveSrcSchema)
src/app/[locale]/search/page.tsx     strip above the list, banner below it
src/app/[locale]/flights/search/flight-search-client.tsx  strip above results, banner below
src/features/hotels/components/property-view.tsx          strip after the FAQ
src/app/[locale]/page.tsx            Drive tag + landing banner
Dockerfile, .github/workflows/deploy-dev.yml, .env.example  the Drive build arg
```

---

### Task 1: API client, hook and shared fixtures

**Files:**
- Create: `src/features/recommendations/api/recommendations.api.ts`
- Create: `src/features/recommendations/hooks/useRecommendations.ts`
- Create: `src/features/recommendations/__tests__/fixtures.ts`
- Test: `src/features/recommendations/__tests__/useRecommendations.test.tsx`

- [ ] **Step 1: Write the API types and client**

`src/features/recommendations/api/recommendations.api.ts`:

```ts
import { http } from '@/shared/lib/http';

/**
 * POST /api/v2/recommendations — Grokbot. These types mirror api-v2
 * `src/lib/recommendations/types.ts` (branch feat/grokbot-recommender); keep the two in step.
 * Spec: docs/superpowers/specs/2026-12-04-grokbot-recommender-design.md.
 */

export type PickKind = 'hotel' | 'flight' | 'activity' | 'esim' | 'insurance' | 'transfer' | 'airport_service';
/** Where the asking page is. api-v2 turns it into the Travelpayouts `sub_id` (`grok_<surface>`). */
export type Surface = 'hotel_search' | 'flight_search' | 'property' | 'confirmation' | 'chat';
export type RecLocale = 'en' | 'ko' | 'ja' | 'zh';

export interface OwnHotel {
    id: string;
    name: string;
    /** In `trip.currency`. */
    nightlyRate: number;
    stars?: number;
    rating?: number;
    refundable?: boolean;
    area?: string;
}

export interface OwnFlight {
    offerId: string;
    carrier: string;
    /** In `trip.currency`. */
    total: number;
    stops: number;
    durationMinutes: number;
    departAt: string;
}

export interface RecommendationsRequest {
    surface: Surface;
    trip: {
        destination: { city: string; countryCode?: string; iata?: string };
        origin?: { city?: string; iata?: string };
        checkIn?: string;
        checkOut?: string;
        departDate?: string;
        returnDate?: string;
        adults: number;
        children?: number;
        /** The Display Currency: every price in the answer is in it, or is left out. */
        currency: string;
        locale: RecLocale;
    };
    ownResults?: { hotels?: OwnHotel[]; flights?: OwnFlight[] };
    want?: PickKind[];
    limit?: number;
}

export type PickTarget =
    | { type: 'hotel'; hotelId: string }
    | { type: 'flight_offer'; offerId: string }
    | { type: 'external'; url: string };

export interface RecommendedPick {
    kind: PickKind;
    source: 'cheapestgo' | 'partner';
    title: string;
    /** Partner brand; null for CheapestGo's own picks. */
    brand: string | null;
    /** Grok's one-liner in the trip's locale; null from the fallback ranker or the own-pick rule. */
    reason: string | null;
    price: { amount: number; currency: string; basis: 'nightly' | 'total' | 'from' } | null;
    target: PickTarget;
    /** True for every partner pick: show the disclosure, mark the link sponsored. */
    sponsored: boolean;
}

export interface RecommendationsResponse {
    requestId: string;
    ranker: 'grok' | 'fallback' | 'disabled';
    picks: RecommendedPick[];
}

export function fetchRecommendations(body: RecommendationsRequest): Promise<RecommendationsResponse> {
    return http.post<RecommendationsResponse>('/recommendations', body);
}
```

- [ ] **Step 2: Write the shared fixtures**

`src/features/recommendations/__tests__/fixtures.ts`:

```ts
import type { RecommendationsRequest, RecommendedPick } from '../api/recommendations.api';

export const PARTNER_URL = 'https://tp.media/r?marker=1&trs=2&p=3&u=https%3A%2F%2Fwww.getyourguide.com%2Fs%2F%3Fq%3DSeoul';

export const partnerPick = (extra: Partial<RecommendedPick> = {}): RecommendedPick => ({
    kind: 'activity',
    source: 'partner',
    title: 'GetYourGuide',
    brand: 'GetYourGuide',
    reason: null,
    price: null,
    target: { type: 'external', url: PARTNER_URL },
    sponsored: true,
    ...extra,
});

export const ownHotelPick: RecommendedPick = {
    kind: 'hotel',
    source: 'cheapestgo',
    title: 'Cheap Hotel',
    brand: null,
    reason: 'Cheapest stay on the list.',
    price: { amount: 60, currency: 'USD', basis: 'nightly' },
    target: { type: 'hotel', hotelId: 'h-cheap' },
    sponsored: false,
};

export const ownFlightPick: RecommendedPick = {
    kind: 'flight',
    source: 'cheapestgo',
    title: 'Cebu Pacific MNL → SEL',
    brand: null,
    reason: null,
    price: { amount: 190, currency: 'USD', basis: 'total' },
    target: { type: 'flight_offer', offerId: 'o11' },
    sponsored: false,
};

export const REQUEST: RecommendationsRequest = {
    surface: 'property',
    trip: { destination: { city: 'Seoul' }, adults: 2, currency: 'USD', locale: 'en' },
    want: ['activity'],
    limit: 3,
};
```

- [ ] **Step 3: Write the failing hook test**

`src/features/recommendations/__tests__/useRecommendations.test.tsx`:

```tsx
import React from 'react';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, it, expect, vi, beforeEach } from 'vitest';

const post = vi.hoisted(() => vi.fn());
vi.mock('@/shared/lib/http', () => ({ http: { post } }));

import { useRecommendations } from '../hooks/useRecommendations';
import type { RecommendationsRequest } from '../api/recommendations.api';
import { REQUEST, partnerPick } from './fixtures';

/** One client per render: a wrapper that built its own would lose the cache on every re-render. */
function renderRecs(request: RecommendationsRequest | null) {
    const client = new QueryClient();
    return renderHook(() => useRecommendations(request), {
        wrapper: ({ children }: { children: React.ReactNode }) => (
            <QueryClientProvider client={client}>{children}</QueryClientProvider>
        ),
    });
}

beforeEach(() => { post.mockReset(); });

describe('useRecommendations', () => {
    it('returns the picks the API answers with', async () => {
        post.mockResolvedValue({ requestId: 'r1', ranker: 'grok', picks: [partnerPick()] });
        const { result } = renderRecs(REQUEST);
        await waitFor(() => expect(result.current).toHaveLength(1));
        expect(post).toHaveBeenCalledWith('/recommendations', REQUEST);
    });

    it('asks nothing while the page has no request', () => {
        const { result } = renderRecs(null);
        expect(result.current).toEqual([]);
        expect(post).not.toHaveBeenCalled();
    });

    it('shows nothing when the recommender is off', async () => {
        post.mockResolvedValue({ requestId: 'r2', ranker: 'disabled', picks: [] });
        const { result } = renderRecs(REQUEST);
        await waitFor(() => expect(post).toHaveBeenCalledTimes(1));
        expect(result.current).toEqual([]);
    });

    it('shows nothing when the API fails', async () => {
        post.mockRejectedValue(Object.assign(new Error('Too many requests'), { status: 429 }));
        const { result } = renderRecs(REQUEST);
        await waitFor(() => expect(post).toHaveBeenCalledTimes(1));
        expect(result.current).toEqual([]);
    });
});
```

- [ ] **Step 4: Run it to make sure it fails**

Run: `pnpm vitest run src/features/recommendations/__tests__/useRecommendations.test.tsx`
Expected: FAIL. Vitest cannot resolve `../hooks/useRecommendations`.

- [ ] **Step 5: Write the hook**

`src/features/recommendations/hooks/useRecommendations.ts`:

```ts
'use client';

import { useQuery } from '@tanstack/react-query';
import { fetchRecommendations, type RecommendationsRequest, type RecommendedPick } from '../api/recommendations.api';

/** api-v2 caches a Grok answer for ten minutes; asking again sooner would get the same picks. */
const STALE_MS = 10 * 60 * 1000;

/**
 * Grokbot's picks for a page's request: an empty list until they arrive, and for good if the
 * recommender is off (`ranker: 'disabled'`) or the call fails. The picks are an extra beside
 * the page's own results, so nothing here shows an error or retries; a 429 from the
 * endpoint's rate limit stays quiet. `null` asks nothing; pages pass it until their own
 * results are in.
 *
 * Keyed on the request body itself, so two renders that build an equal body share one call.
 */
export function useRecommendations(request: RecommendationsRequest | null): RecommendedPick[] {
    const { data } = useQuery({
        queryKey: ['recommendations', request],
        queryFn: () => fetchRecommendations(request as RecommendationsRequest),
        enabled: request !== null,
        staleTime: STALE_MS,
        retry: false,
    });
    return data?.picks ?? [];
}
```

- [ ] **Step 6: Run it to make sure it passes**

Run: `pnpm vitest run src/features/recommendations/__tests__/useRecommendations.test.tsx`
Expected: PASS, 4 tests.

- [ ] **Step 7: Commit**

```bash
git add src/features/recommendations/api src/features/recommendations/hooks src/features/recommendations/__tests__/fixtures.ts src/features/recommendations/__tests__/useRecommendations.test.tsx
git commit -m "feat(recommendations): API client and hook for Grokbot picks"
```

---

### Task 2: Request builders

**Files:**
- Create: `src/features/recommendations/lib/build-request.ts`
- Test: `src/features/recommendations/__tests__/build-request.test.ts`

- [ ] **Step 1: Write the failing test**

`src/features/recommendations/__tests__/build-request.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import type { FlightOffer } from '@/shared/types';
import {
    flightSearchRequest, hotelSearchRequest, propertyRequest, type ListedHotel,
} from '../lib/build-request';

const party = { adults: 2, children: 0, currency: 'USD', locale: 'en' };

const hotel = (id: string, price: number, extra: Partial<ListedHotel> = {}): ListedHotel =>
    ({ id, name: `Hotel ${id}`, price, currency: 'USD', ...extra });

const offer = (id: string, total: number, extra: Partial<FlightOffer> = {}): FlightOffer => ({
    offerId: id,
    totalDuration: 250,
    totalStops: 0,
    price: { total, base: total, taxes: 0, currency: 'USD', pricePerAdult: total },
    segments: [{
        segmentIndex: 0, airline: '5J', airlineName: 'Cebu Pacific', origin: 'MNL', destination: 'ICN',
        departure: { airport: 'MNL', time: '2027-01-10T08:00:00' },
        arrival: { airport: 'ICN', time: '2027-01-10T13:10:00' },
        duration: 250, stops: 0,
    }],
    ...extra,
} as FlightOffer);

type HotelInput = Parameters<typeof hotelSearchRequest>[0];
type FlightInput = Parameters<typeof flightSearchRequest>[0];

describe('hotelSearchRequest', () => {
    const ask = (hotels: ListedHotel[], extra: Partial<HotelInput> = {}) => hotelSearchRequest({
        ...party, destination: 'Seoul', countryCode: 'kr', checkIn: '2027-01-10', checkOut: '2027-01-17',
        hotels, ...extra,
    });

    it('describes the trip the page is showing', () => {
        expect(ask([])).toEqual({
            surface: 'hotel_search',
            trip: {
                destination: { city: 'Seoul', countryCode: 'KR' },
                checkIn: '2027-01-10', checkOut: '2027-01-17',
                adults: 2, children: 0, currency: 'USD', locale: 'en',
            },
            limit: 4,
        });
    });

    it('sends the ten cheapest priced hotels, whatever order the list is in', () => {
        const hotels = Array.from({ length: 12 }, (_, i) => hotel(`h${i}`, 200 - i * 10));
        const sent = ask(hotels)!.ownResults!.hotels!;
        expect(sent.map(h => h.nightlyRate)).toEqual([90, 100, 110, 120, 130, 140, 150, 160, 170, 180]);
        expect(ask([...hotels].reverse())).toEqual(ask(hotels));
    });

    it('leaves out hotels with no price yet, or a price in another currency', () => {
        const sent = ask([
            hotel('a', 0), hotel('b', 80, { priceLoading: true }), hotel('c', 90, { currency: 'KRW' }), hotel('d', 100),
        ])!;
        expect(sent.ownResults!.hotels!.map(h => h.id)).toEqual(['d']);
    });

    it('maps what the API ranks on', () => {
        const [h] = ask([hotel('a', 60, {
            starRating: 4, reviewScore: 8.6, refundableTag: 'RFN', location: 'Myeongdong',
        })])!.ownResults!.hotels!;
        expect(h).toEqual({
            id: 'a', name: 'Hotel a', nightlyRate: 60, stars: 4, rating: 8.6, refundable: true, area: 'Myeongdong',
        });
    });

    it('cuts a long destination to the API limit, and asks nothing without one', () => {
        expect(ask([], { destination: 'x'.repeat(80) })!.trip.destination.city).toHaveLength(60);
        expect(ask([], { destination: '  ' })).toBeNull();
    });

    it('drops dates the API would refuse; an unknown locale reads as English', () => {
        const r = ask([], { checkIn: '2027-01-17', checkOut: '2027-01-10', locale: 'fr' })!;
        expect(r.trip).not.toHaveProperty('checkIn');
        expect(r.trip).not.toHaveProperty('checkOut');
        expect(r.trip.locale).toBe('en');
    });

    it('omits own results when no hotel can be sent', () => {
        expect(ask([hotel('a', 0)])).not.toHaveProperty('ownResults');
    });
});

describe('flightSearchRequest', () => {
    const ask = (offers: FlightOffer[], extra: Partial<FlightInput> = {}) => flightSearchRequest({
        ...party, destinationCity: 'Seoul', destinationIata: 'SEL', originIata: 'mnl',
        departDate: '2027-01-10', returnDate: '2027-01-17', offers,
        priceOf: o => o.price.total, ...extra,
    });

    it('describes the route, and a round trip as a stay too', () => {
        expect(ask([])!.trip).toEqual({
            destination: { city: 'Seoul', iata: 'SEL' }, origin: { iata: 'MNL' },
            departDate: '2027-01-10', returnDate: '2027-01-17', checkIn: '2027-01-10', checkOut: '2027-01-17',
            adults: 2, children: 0, currency: 'USD', locale: 'en',
        });
    });

    it('sends a one-way trip without return or stay dates', () => {
        const trip = ask([], { returnDate: undefined })!.trip;
        expect(trip).not.toHaveProperty('returnDate');
        expect(trip).not.toHaveProperty('checkIn');
    });

    it("sends the ten cheapest fares the page can price, in the API's shape", () => {
        const offers = Array.from({ length: 12 }, (_, i) => offer(`o${i}`, 300 - i * 10));
        const sent = ask(offers)!.ownResults!.flights!;
        expect(sent).toHaveLength(10);
        expect(sent[0]).toEqual({
            offerId: 'o11', carrier: 'Cebu Pacific', total: 190, stops: 0, durationMinutes: 250,
            departAt: '2027-01-10T08:00:00',
        });
    });

    it('leaves out a fare it cannot show in the display currency', () => {
        const r = ask([offer('a', 100), offer('b', 120)], { priceOf: o => (o.offerId === 'a' ? null : 120) })!;
        expect(r.ownResults!.flights!.map(f => f.offerId)).toEqual(['b']);
    });

    it('omits codes that are not IATA codes', () => {
        const trip = ask([], { originIata: null, destinationIata: 'Seoul' })!.trip;
        expect(trip).not.toHaveProperty('origin');
        expect(trip.destination).toEqual({ city: 'Seoul' });
    });
});

describe('propertyRequest', () => {
    it('asks for what else the trip needs, never another hotel', () => {
        expect(propertyRequest({ ...party, city: 'Seoul', checkIn: '2027-01-10', checkOut: '2027-01-17' })).toEqual({
            surface: 'property',
            trip: {
                destination: { city: 'Seoul' }, checkIn: '2027-01-10', checkOut: '2027-01-17',
                adults: 2, children: 0, currency: 'USD', locale: 'en',
            },
            want: ['activity', 'esim', 'insurance', 'transfer', 'airport_service'],
            limit: 3,
        });
    });

    it("asks nothing until the hotel's city is known", () => {
        expect(propertyRequest({ ...party, city: null, checkIn: '2027-01-10', checkOut: '2027-01-17' })).toBeNull();
    });
});
```

- [ ] **Step 2: Run it to make sure it fails**

Run: `pnpm vitest run src/features/recommendations/__tests__/build-request.test.ts`
Expected: FAIL. Vitest cannot resolve `../lib/build-request`.

- [ ] **Step 3: Write the builders**

`src/features/recommendations/lib/build-request.ts`:

```ts
import type { FlightOffer } from '@/shared/types';
import type {
    OwnFlight, OwnHotel, PickKind, RecLocale, RecommendationsRequest,
} from '../api/recommendations.api';

/**
 * The bodies the pages send to POST /api/v2/recommendations.
 *
 * api-v2 checks every field (`src/lib/recommendations/types.ts`) and answers 422 to the whole
 * request if one is off, so these keep to its limits instead of hoping: names cut to 60
 * characters, at most ten own results, only well-formed dates and codes. A field that cannot be
 * made valid is left out. A page that cannot name a destination gets `null`, and asks nothing.
 */

const DAY      = /^\d{4}-\d{2}-\d{2}$/;
const IATA     = /^[A-Z]{3}$/;
const COUNTRY  = /^[A-Z]{2}$/;
const CURRENCY = /^[A-Z]{3}$/;
const LOCALES: readonly RecLocale[] = ['en', 'ko', 'ja', 'zh'];
const MAX_OWN  = 10;

/** On a hotel's own page: what else the trip needs. Never another hotel (spec decision 2). */
const PROPERTY_WANTS: PickKind[] = ['activity', 'esim', 'insurance', 'transfer', 'airport_service'];

const short = (s: string | null | undefined): string | undefined => {
    const v = (s ?? '').trim().slice(0, 60).trim();
    return v || undefined;
};
const day = (s: string | null | undefined) => (s && DAY.test(s) ? s : undefined);
const code = (s: string | null | undefined, re: RegExp) => {
    const v = (s ?? '').trim().toUpperCase();
    return re.test(v) ? v : undefined;
};
const int = (n: number, min: number, max: number) =>
    Math.min(max, Math.max(min, Number.isFinite(n) ? Math.round(n) : min));
const toLocale = (l: string): RecLocale =>
    (LOCALES as readonly string[]).includes(l) ? (l as RecLocale) : 'en';

/** A stay's dates, only as a pair the API accepts: both valid, check-out after check-in. */
function stay(checkIn?: string | null, checkOut?: string | null) {
    const a = day(checkIn);
    const b = day(checkOut);
    return a && b && b > a ? { checkIn: a, checkOut: b } : {};
}

interface Party {
    adults: number;
    children: number;
    /** The Display Currency. Every own price sent must already be in it. */
    currency: string;
    locale: string;
}

function party(p: Party) {
    const currency = code(p.currency, CURRENCY);
    if (!currency) return null;
    return {
        adults:   int(p.adults, 1, 9),
        children: int(p.children, 0, 8),
        currency,
        locale:   toLocale(p.locale),
    };
}

// ── Hotel search ─────────────────────────────────────────────────────────────

/** A hotel as the search page lists it, its price already converted to the display currency. */
export interface ListedHotel {
    id: string;
    name: string;
    price: number;
    currency: string;
    starRating?: number;
    reviewScore?: number;
    refundableTag?: string;
    location?: string;
    priceLoading?: boolean;
}

function ownHotel(h: ListedHotel): OwnHotel {
    const area = short(h.location);
    return {
        id: h.id,
        name: h.name.trim().slice(0, 120),
        nightlyRate: h.price,
        ...(h.starRating !== undefined && h.starRating >= 0 && h.starRating <= 5 ? { stars: h.starRating } : {}),
        ...(h.reviewScore !== undefined && h.reviewScore >= 0 && h.reviewScore <= 10 ? { rating: h.reviewScore } : {}),
        ...(h.refundableTag ? { refundable: h.refundableTag === 'RFN' } : {}),
        ...(area ? { area } : {}),
    };
}

/**
 * The cheapest ten priced hotels, by price then id. Not the order on screen: re-sorting the list
 * then builds an equal body, and the query (keyed on it) asks nothing new.
 */
export function hotelSearchRequest(input: Party & {
    destination: string;
    countryCode?: string | null;
    checkIn: string;
    checkOut: string;
    hotels: ListedHotel[];
}): RecommendationsRequest | null {
    const city = short(input.destination);
    const who = party(input);
    if (!city || !who) return null;
    const countryCode = code(input.countryCode, COUNTRY);

    const hotels = input.hotels
        .filter(h => h.price > 0 && !h.priceLoading && h.currency.toUpperCase() === who.currency
            && short(h.id) === h.id && h.name.trim() !== '')
        .sort((a, b) => a.price - b.price || a.id.localeCompare(b.id))
        .slice(0, MAX_OWN)
        .map(ownHotel);

    return {
        surface: 'hotel_search',
        trip: {
            destination: { city, ...(countryCode ? { countryCode } : {}) },
            ...stay(input.checkIn, input.checkOut),
            ...who,
        },
        ...(hotels.length ? { ownResults: { hotels } } : {}),
        limit: 4,
    };
}

// ── Flight search ────────────────────────────────────────────────────────────

/**
 * The cheapest ten fares the page can price in the display currency. `priceOf` answers a fare's
 * total in that currency, or null while the page cannot show it in that currency.
 */
export function flightSearchRequest(input: Party & {
    destinationCity: string;
    destinationIata: string | null;
    originIata: string | null;
    departDate: string;
    returnDate?: string;
    offers: FlightOffer[];
    priceOf: (offer: FlightOffer) => number | null;
}): RecommendationsRequest | null {
    const city = short(input.destinationCity);
    const who = party(input);
    if (!city || !who) return null;

    const destinationIata = code(input.destinationIata, IATA);
    const originIata = code(input.originIata, IATA);
    const departDate = day(input.departDate);
    const asked = day(input.returnDate);
    const returnDate = departDate && asked && asked >= departDate ? asked : undefined;

    const flights = input.offers
        .map(o => ({ o, total: input.priceOf(o) }))
        .filter((x): x is { o: FlightOffer; total: number } =>
            x.total !== null && x.total > 0 && short(x.o.offerId) === x.o.offerId
            && x.o.totalDuration > 0 && x.o.segments.length > 0)
        .sort((a, b) => a.total - b.total || a.o.offerId.localeCompare(b.o.offerId))
        .slice(0, MAX_OWN)
        .flatMap(({ o, total }): OwnFlight[] => {
            const first = o.segments[0];
            const carrier = short(first.airlineName) ?? short(first.airline);
            const departAt = short(first.departure.time);
            if (!carrier || !departAt) return [];
            return [{
                offerId: o.offerId,
                carrier,
                total,
                stops: int(o.totalStops, 0, 5),
                durationMinutes: Math.max(1, Math.round(o.totalDuration)),
                departAt,
            }];
        });

    return {
        surface: 'flight_search',
        trip: {
            destination: { city, ...(destinationIata ? { iata: destinationIata } : {}) },
            ...(originIata ? { origin: { iata: originIata } } : {}),
            ...(departDate ? { departDate } : {}),
            ...(returnDate ? { returnDate } : {}),
            // A round trip is also a stay: its dates let a partner hotel search open on them.
            ...(returnDate ? stay(departDate, returnDate) : {}),
            ...who,
        },
        ...(flights.length ? { ownResults: { flights } } : {}),
        limit: 4,
    };
}

// ── Property ─────────────────────────────────────────────────────────────────

export function propertyRequest(input: Party & {
    city: string | null | undefined;
    checkIn: string;
    checkOut: string;
}): RecommendationsRequest | null {
    const city = short(input.city);
    const who = party(input);
    if (!city || !who) return null;
    return {
        surface: 'property',
        trip: { destination: { city }, ...stay(input.checkIn, input.checkOut), ...who },
        want: PROPERTY_WANTS,
        limit: 3,
    };
}
```

- [ ] **Step 4: Run it to make sure it passes**

Run: `pnpm vitest run src/features/recommendations/__tests__/build-request.test.ts`
Expected: PASS, 14 tests.

- [ ] **Step 5: Type-check the test's casts**

Run: `pnpm type-check`
Expected: no errors in `src/features/recommendations/**`. If `as FlightOffer` in the test is refused, change it to `as unknown as FlightOffer`.

- [ ] **Step 6: Commit**

```bash
git add src/features/recommendations/lib src/features/recommendations/__tests__/build-request.test.ts
git commit -m "feat(recommendations): build each page's request within the API's limits"
```

---

### Task 3: Messages in all four languages

**Files:**
- Modify: `src/locales/en.json`, `src/locales/ko.json`, `src/locales/ja.json`, `src/locales/zh.json` (append two top-level namespaces)
- Modify: `src/locales/NEEDS_NATIVE_REVIEW.md`
- Test: `src/locales/__tests__/recommendations-keys.test.ts`

- [ ] **Step 1: Write the failing key test**

`src/locales/__tests__/recommendations-keys.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import en from '../en.json';
import ko from '../ko.json';
import ja from '../ja.json';
import zh from '../zh.json';

/**
 * Grokbot's picks and the partner banners, in every language the storefront serves.
 *
 * Every placeholder must survive translation: a Korean line that dropped `{brand}` would name
 * no partner at all, and the disclosure a sponsored pick depends on would read as ours.
 */

type Messages = Record<string, unknown>;
const LANGS: Array<[string, Messages]> = [['ko', ko], ['ja', ja], ['zh', zh]];

const read = (messages: Messages, path: string): unknown =>
    path.split('.').reduce<unknown>(
        (node, key) => (node && typeof node === 'object' ? (node as Record<string, unknown>)[key] : undefined),
        messages,
    );

const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort();

const KINDS = ['hotel', 'flight', 'activity', 'esim', 'insurance', 'transfer', 'airport_service'];

const USED = [
    'recommendations.title',
    'recommendations.disclosure',
    'recommendations.sponsored',
    'recommendations.price.nightly',
    'recommendations.price.total',
    'recommendations.price.from',
    'recommendations.fromHint',
    'recommendations.cta.hotel',
    'recommendations.cta.flight',
    'recommendations.cta.partner',
    'recommendations.opensNewTab',
    ...KINDS.map(k => `recommendations.partnerLine.${k}`),
    'partners.bannerLabel',
    'partners.bannerRegion',
];

describe('Grokbot and partner banner messages', () => {
    it.each(USED)('%s is in English', key => {
        expect(typeof read(en, key)).toBe('string');
    });

    for (const [lang, messages] of LANGS) {
        it.each(USED)(`%s is in ${lang}, with the same placeholders`, key => {
            const value = read(messages, key);
            expect(typeof value).toBe('string');
            expect((value as string).trim()).not.toBe('');
            expect(placeholders(value as string)).toEqual(placeholders(read(en, key) as string));
        });
    }
});
```

- [ ] **Step 2: Run it to make sure it fails**

Run: `pnpm vitest run src/locales/__tests__/recommendations-keys.test.ts`
Expected: FAIL. Every key reports `expected 'undefined' to be 'string'`.

- [ ] **Step 3: Append the namespaces**

The locale files use CRLF line endings, 4-space indentation and many `\uXXXX` escapes. Re-serialising them whole would rewrite every escape, so this script only appends the two new namespaces before the final `}`. Save it **outside the repo** (for example `%TEMP%\add-recs-keys.mjs`) and run it from the repo root with `node %TEMP%\add-recs-keys.mjs`:

```js
import { readFileSync, writeFileSync } from 'node:fs';

const KEYS = {
    en: {
        recommendations: {
            title: 'Picked for your trip',
            disclosure: 'Picks marked Sponsored are from our partners. We may earn a commission if you book with them, at no extra cost to you.',
            sponsored: 'Sponsored',
            price: { nightly: '{price} / night', total: '{price} total', from: 'from {price}' },
            fromHint: 'Seen in the last 2 days. Check the live price.',
            cta: { hotel: 'View stay', flight: 'Select flight', partner: 'Open {brand}' },
            partnerLine: {
                hotel: 'Compare more stays on {brand}',
                flight: 'Compare fares on {brand}',
                activity: 'Tours and things to do on {brand}',
                esim: 'Mobile data for your trip from {brand}',
                insurance: 'Travel insurance from {brand}',
                transfer: 'Airport transfers from {brand}',
                airport_service: 'Fast track and lounges with {brand}',
            },
            opensNewTab: '(opens in a new tab)',
        },
        partners: { bannerLabel: 'Sponsored', bannerRegion: 'Partner offer' },
    },
    ko: {
        recommendations: {
            title: '여행 맞춤 추천',
            disclosure: '‘스폰서’ 표시가 있는 항목은 제휴사 상품입니다. 제휴사에서 예약하시면 저희가 수수료를 받을 수 있으며, 고객님께 추가 비용은 없습니다.',
            sponsored: '스폰서',
            price: { nightly: '1박 {price}', total: '총 {price}', from: '{price}부터' },
            fromHint: '최근 2일 내 확인된 요금입니다. 실시간 요금을 확인하세요.',
            cta: { hotel: '숙소 보기', flight: '항공편 선택', partner: '{brand}에서 보기' },
            partnerLine: {
                hotel: '{brand}에서 더 많은 숙소 비교',
                flight: '{brand}에서 항공권 요금 비교',
                activity: '{brand}의 투어 및 즐길 거리',
                esim: '{brand}의 여행용 모바일 데이터',
                insurance: '{brand}의 여행자 보험',
                transfer: '{brand}의 공항 픽업·샌딩',
                airport_service: '{brand}의 패스트트랙 및 라운지',
            },
            opensNewTab: '(새 탭에서 열림)',
        },
        partners: { bannerLabel: '스폰서', bannerRegion: '제휴 혜택' },
    },
    ja: {
        recommendations: {
            title: 'あなたの旅へのおすすめ',
            disclosure: '「スポンサー」と表示された項目は提携先の商品です。提携先で予約されると当社が手数料を受け取る場合がありますが、お客様の負担は増えません。',
            sponsored: 'スポンサー',
            price: { nightly: '1泊 {price}', total: '合計 {price}', from: '{price}〜' },
            fromHint: '過去2日間に見つかった料金です。最新の料金をご確認ください。',
            cta: { hotel: '宿泊施設を見る', flight: 'このフライトを選択', partner: '{brand}で見る' },
            partnerLine: {
                hotel: '{brand}でほかの宿泊施設を比較',
                flight: '{brand}で航空券を比較',
                activity: '{brand}のツアー・アクティビティ',
                esim: '{brand}の旅行用モバイルデータ',
                insurance: '{brand}の旅行保険',
                transfer: '{brand}の空港送迎',
                airport_service: '{brand}のファストトラック・ラウンジ',
            },
            opensNewTab: '（新しいタブで開きます）',
        },
        partners: { bannerLabel: 'スポンサー', bannerRegion: '提携先のご案内' },
    },
    zh: {
        recommendations: {
            title: '为您的旅程精选',
            disclosure: '标有“赞助”的推荐来自我们的合作伙伴。若您通过其预订，我们可能获得佣金，您无需额外付费。',
            sponsored: '赞助',
            price: { nightly: '{price} / 晚', total: '共 {price}', from: '{price} 起' },
            fromHint: '近 2 天内查到的价格，请以实时价格为准。',
            cta: { hotel: '查看住宿', flight: '选择航班', partner: '前往 {brand}' },
            partnerLine: {
                hotel: '在 {brand} 比较更多住宿',
                flight: '在 {brand} 比较机票价格',
                activity: '{brand} 上的旅游团和活动',
                esim: '{brand} 的旅行流量',
                insurance: '{brand} 的旅行保险',
                transfer: '{brand} 的机场接送',
                airport_service: '{brand} 的快速通道和贵宾室',
            },
            opensNewTab: '（在新标签页中打开）',
        },
        partners: { bannerLabel: '赞助', bannerRegion: '合作伙伴优惠' },
    },
};

for (const [lang, blocks] of Object.entries(KEYS)) {
    const path = `src/locales/${lang}.json`;
    const raw = readFileSync(path, 'utf8');
    const parsed = JSON.parse(raw);
    for (const key of Object.keys(blocks)) {
        if (key in parsed) throw new Error(`${lang}: "${key}" already exists`);
    }
    const eol = raw.includes('\r\n') ? '\r\n' : '\n';
    const body = Object.entries(blocks)
        .map(([key, value]) => `    ${JSON.stringify(key)}: ${JSON.stringify(value, null, 4).split('\n').join(`${eol}    `)}`)
        .join(`,${eol}`);
    const before = raw.slice(0, raw.lastIndexOf('}')).replace(/\s+$/, '');
    writeFileSync(path, `${before},${eol}${body}${eol}}${eol}`);
    JSON.parse(readFileSync(path, 'utf8'));
    console.log(`${lang}: added ${Object.keys(blocks).join(', ')}`);
}
```

Expected output: four lines, `en: added recommendations, partners` and the same for ko, ja and zh. Then run `git diff --stat src/locales`. Expected: four files, insertions only.

- [ ] **Step 4: Run the key test to make sure it passes**

Run: `pnpm vitest run src/locales/__tests__`
Expected: PASS. All the existing key tests still pass too.

- [ ] **Step 5: List the strings for native review**

Append to `src/locales/NEEDS_NATIVE_REVIEW.md`:

```markdown

## Grokbot picks and partner banners

The strip of picks on the hotel search, flight search and property pages, and the label on partner
banners. The disclosure is the line a reader relies on to tell our picks from paid ones. Review it
first. Written by Claude (2026-12-07).

| Key | English | 한국어 | 日本語 | 中文 |
|-----|---------|--------|--------|------|
| `recommendations.title` | Picked for your trip | 여행 맞춤 추천 | あなたの旅へのおすすめ | 为您的旅程精选 |
| `recommendations.disclosure` | Picks marked Sponsored are from our partners. We may earn a commission if you book with them, at no extra cost to you. | ‘스폰서’ 표시가 있는 항목은 제휴사 상품입니다. 제휴사에서 예약하시면 저희가 수수료를 받을 수 있으며, 고객님께 추가 비용은 없습니다. | 「スポンサー」と表示された項目は提携先の商品です。提携先で予約されると当社が手数料を受け取る場合がありますが、お客様の負担は増えません。 | 标有“赞助”的推荐来自我们的合作伙伴。若您通过其预订，我们可能获得佣金，您无需额外付费。 |
| `recommendations.sponsored` | Sponsored | 스폰서 | スポンサー | 赞助 |
| `recommendations.price.nightly` | {price} / night | 1박 {price} | 1泊 {price} | {price} / 晚 |
| `recommendations.price.total` | {price} total | 총 {price} | 合計 {price} | 共 {price} |
| `recommendations.price.from` | from {price} | {price}부터 | {price}〜 | {price} 起 |
| `recommendations.fromHint` | Seen in the last 2 days. Check the live price. | 최근 2일 내 확인된 요금입니다. 실시간 요금을 확인하세요. | 過去2日間に見つかった料金です。最新の料金をご確認ください。 | 近 2 天内查到的价格，请以实时价格为准。 |
| `recommendations.cta.hotel` | View stay | 숙소 보기 | 宿泊施設を見る | 查看住宿 |
| `recommendations.cta.flight` | Select flight | 항공편 선택 | このフライトを選択 | 选择航班 |
| `recommendations.cta.partner` | Open {brand} | {brand}에서 보기 | {brand}で見る | 前往 {brand} |
| `recommendations.partnerLine.hotel` | Compare more stays on {brand} | {brand}에서 더 많은 숙소 비교 | {brand}でほかの宿泊施設を比較 | 在 {brand} 比较更多住宿 |
| `recommendations.partnerLine.flight` | Compare fares on {brand} | {brand}에서 항공권 요금 비교 | {brand}で航空券を比較 | 在 {brand} 比较机票价格 |
| `recommendations.partnerLine.activity` | Tours and things to do on {brand} | {brand}의 투어 및 즐길 거리 | {brand}のツアー・アクティビティ | {brand} 上的旅游团和活动 |
| `recommendations.partnerLine.esim` | Mobile data for your trip from {brand} | {brand}의 여행용 모바일 데이터 | {brand}の旅行用モバイルデータ | {brand} 的旅行流量 |
| `recommendations.partnerLine.insurance` | Travel insurance from {brand} | {brand}의 여행자 보험 | {brand}の旅行保険 | {brand} 的旅行保险 |
| `recommendations.partnerLine.transfer` | Airport transfers from {brand} | {brand}의 공항 픽업·샌딩 | {brand}の空港送迎 | {brand} 的机场接送 |
| `recommendations.partnerLine.airport_service` | Fast track and lounges with {brand} | {brand}의 패스트트랙 및 라운지 | {brand}のファストトラック・ラウンジ | {brand} 的快速通道和贵宾室 |
| `recommendations.opensNewTab` | (opens in a new tab) | (새 탭에서 열림) | （新しいタブで開きます） | （在新标签页中打开） |
| `partners.bannerLabel` | Sponsored | 스폰서 | スポンサー | 赞助 |
| `partners.bannerRegion` | Partner offer | 제휴 혜택 | 提携先のご案内 | 合作伙伴优惠 |
```

- [ ] **Step 6: Commit**

```bash
git add src/locales
git commit -m "feat(recommendations): messages for picks and partner banners in en/ko/ja/zh"
```

---

### Task 4: Recommendation card

**Files:**
- Create: `src/features/recommendations/components/recommendation-card.tsx`
- Test: `src/features/recommendations/__tests__/recommendation-card.test.tsx`

- [ ] **Step 1: Write the failing test**

`src/features/recommendations/__tests__/recommendation-card.test.tsx`:

```tsx
import React from 'react';
import { screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { renderWithIntl } from '@/shared/testing/renderWithIntl';
import ko from '@/locales/ko.json';

vi.mock('@/i18n/navigation', () => ({
    Link: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
        <a href={href} {...rest}>{children}</a>
    ),
}));

import { RecommendationCard } from '../components/recommendation-card';
import { PARTNER_URL, ownFlightPick, ownHotelPick, partnerPick } from './fixtures';

describe('RecommendationCard', () => {
    it('opens a partner pick in a new tab as a sponsored link, labelled Sponsored', () => {
        renderWithIntl(<RecommendationCard pick={partnerPick()} />);
        const link = screen.getByRole('link', { name: /open getyourguide/i });
        expect(link).toHaveAttribute('href', PARTNER_URL);
        expect(link).toHaveAttribute('target', '_blank');
        expect(link).toHaveAttribute('rel', 'sponsored noopener');
        expect(screen.getByText('Sponsored')).toBeInTheDocument();
    });

    it('writes the sentence around a partner brand when Grok gave no reason', () => {
        renderWithIntl(<RecommendationCard pick={partnerPick()} />);
        expect(screen.getByText('Tours and things to do on GetYourGuide')).toBeInTheDocument();
    });

    it("shows Grok's reason when there is one", () => {
        renderWithIntl(<RecommendationCard pick={partnerPick({ reason: 'Day tours from the centre.' })} />);
        expect(screen.getByText('Day tours from the centre.')).toBeInTheDocument();
        expect(screen.queryByText(/Tours and things to do/)).not.toBeInTheDocument();
    });

    it('links an own hotel to its page, unlabelled, with its nightly rate', () => {
        renderWithIntl(<RecommendationCard pick={ownHotelPick} hotelHref={id => `/property/${id}?adults=2`} />);
        expect(screen.getByRole('link', { name: 'View stay' })).toHaveAttribute('href', '/property/h-cheap?adults=2');
        expect(screen.getByText('$60 / night')).toBeInTheDocument();
        expect(screen.queryByText('Sponsored')).not.toBeInTheDocument();
    });

    it("hands an own flight to the page's own select", () => {
        const onFlightPick = vi.fn();
        renderWithIntl(<RecommendationCard pick={ownFlightPick} onFlightPick={onFlightPick} />);
        fireEvent.click(screen.getByRole('button', { name: 'Select flight' }));
        expect(onFlightPick).toHaveBeenCalledWith('o11');
        expect(screen.getByText('$190 total')).toBeInTheDocument();
    });

    it('marks a cached Aviasales fare as a "from" price', () => {
        renderWithIntl(<RecommendationCard pick={partnerPick({
            kind: 'flight', title: '5J MNL → SEL', brand: 'Aviasales',
            price: { amount: 182, currency: 'USD', basis: 'from' },
        })} />);
        expect(screen.getByText('from $182')).toBeInTheDocument();
        expect(screen.getByText(/last 2 days/i)).toBeInTheDocument();
    });

    it('renders nothing for a link that is not https, or a pick the page cannot act on', () => {
        const { container } = renderWithIntl(
            <>
                <RecommendationCard pick={partnerPick({ target: { type: 'external', url: 'javascript:alert(1)' } })} />
                <RecommendationCard pick={ownHotelPick} />
                <RecommendationCard pick={ownFlightPick} />
            </>,
        );
        expect(container).toBeEmptyDOMElement();
    });

    it('speaks the page language', () => {
        renderWithIntl(<RecommendationCard pick={partnerPick()} />, { locale: 'ko', messages: ko as never });
        expect(screen.getByText('스폰서')).toBeInTheDocument();
        expect(screen.getByText('GetYourGuide의 투어 및 즐길 거리')).toBeInTheDocument();
    });
});
```

- [ ] **Step 2: Run it to make sure it fails**

Run: `pnpm vitest run src/features/recommendations/__tests__/recommendation-card.test.tsx`
Expected: FAIL. Vitest cannot resolve `../components/recommendation-card`.

- [ ] **Step 3: Write the card**

`src/features/recommendations/components/recommendation-card.tsx`:

```tsx
'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import {
    Armchair, ArrowUpRight, BedDouble, Car, Plane, ShieldCheck, Smartphone, Ticket, type LucideIcon,
} from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { cn } from '@/shared/lib/cn';
import { formatCurrency } from '@/shared/lib/format';
import type { PickKind, RecommendedPick } from '../api/recommendations.api';

const KIND_ICON: Record<PickKind, LucideIcon> = {
    hotel: BedDouble,
    flight: Plane,
    activity: Ticket,
    esim: Smartphone,
    insurance: ShieldCheck,
    transfer: Car,
    airport_service: Armchair,
};

export interface PickActions {
    /** Where an own hotel pick leads: its property page, carrying the search the page is on. */
    hotelHref?: (hotelId: string) => string;
    /** What picking an own flight does: the page's own select, which re-checks the fare first. */
    onFlightPick?: (offerId: string) => void;
}

/**
 * Whether this page can act on a pick. An own hotel needs somewhere to link to, an own flight
 * needs the page's select, and a partner link must be https. Anything else from the API is
 * dropped rather than rendered.
 */
export function canShow(pick: RecommendedPick, { hotelHref, onFlightPick }: PickActions): boolean {
    const { target } = pick;
    if (target.type === 'hotel') return hotelHref !== undefined;
    if (target.type === 'flight_offer') return onFlightPick !== undefined;
    return /^https:\/\//i.test(target.url);
}

const ACTION = 'inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors';
/** Our own picks: the filled button. */
const OWN_ACTION = cn(ACTION, 'bg-slate-900 text-white hover:bg-slate-700 dark:bg-white dark:text-slate-900 dark:hover:bg-white/85');
/** Partner picks: outlined, so they never read as the main way to book. */
const PARTNER_ACTION = cn(ACTION, 'border border-slate-300 text-slate-800 hover:bg-slate-50 dark:border-white/20 dark:text-white dark:hover:bg-white/5');

/**
 * One of Grokbot's picks.
 *
 * Own and partner picks are told apart three ways: partner picks carry the Sponsored badge,
 * an outlined button, and a link that leaves the site in a new tab marked
 * `rel="sponsored noopener"` (spec: `sponsored: true` is the cue). The strip around the cards
 * carries the disclosure sentence.
 */
export function RecommendationCard({ pick, className, ...actions }: PickActions & {
    pick: RecommendedPick;
    className?: string;
}) {
    const t = useTranslations('recommendations');
    if (!canShow(pick, actions)) return null;

    const { target } = pick;
    const Icon = KIND_ICON[pick.kind];
    const brand = pick.brand ?? pick.title;
    const line = pick.reason
        ?? (pick.source === 'partner' ? t(`partnerLine.${pick.kind}`, { brand }) : null);
    const price = pick.price
        ? t(`price.${pick.price.basis}`, { price: formatCurrency(pick.price.amount, pick.price.currency) })
        : null;

    // canShow() has already checked that the handler this pick needs is there.
    const { hotelHref, onFlightPick } = actions;
    let action: React.ReactNode = null;
    if (target.type === 'hotel' && hotelHref) {
        action = <Link href={hotelHref(target.hotelId)} className={OWN_ACTION}>{t('cta.hotel')}</Link>;
    } else if (target.type === 'flight_offer' && onFlightPick) {
        action = (
            <button type="button" onClick={() => onFlightPick(target.offerId)} className={OWN_ACTION}>
                {t('cta.flight')}
            </button>
        );
    } else if (target.type === 'external') {
        action = (
            <a
                href={target.url}
                target="_blank"
                rel={pick.sponsored ? 'sponsored noopener' : 'noopener'}
                className={PARTNER_ACTION}
            >
                {t('cta.partner', { brand })}
                <ArrowUpRight aria-hidden className="h-3.5 w-3.5" />
                <span className="sr-only"> {t('opensNewTab')}</span>
            </a>
        );
    }

    return (
        <article
            className={cn(
                'flex min-h-[176px] flex-col rounded-2xl border border-slate-200 bg-white p-4',
                'dark:border-white/10 dark:bg-slate-900',
                className,
            )}
        >
            <div className="flex items-center justify-between gap-2">
                <span className="grid h-8 w-8 place-items-center rounded-full bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-white/80">
                    <Icon aria-hidden className="h-4 w-4" />
                </span>
                {pick.sponsored && (
                    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-800 dark:bg-amber-400/15 dark:text-amber-300">
                        {t('sponsored')}
                    </span>
                )}
            </div>
            <h3 className="mt-3 line-clamp-2 text-sm font-semibold text-slate-900 dark:text-white">{pick.title}</h3>
            {line && <p className="mt-1 line-clamp-3 text-xs text-slate-600 dark:text-white/65">{line}</p>}
            {price && <p className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">{price}</p>}
            {pick.price?.basis === 'from' && (
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-white/45">{t('fromHint')}</p>
            )}
            <div className="mt-auto pt-3">{action}</div>
        </article>
    );
}
```

- [ ] **Step 4: Run it to make sure it passes**

Run: `pnpm vitest run src/features/recommendations/__tests__/recommendation-card.test.tsx`
Expected: PASS, 8 tests.

- [ ] **Step 5: Type-check the dynamic message keys**

Run: `pnpm type-check`
Expected: no errors in `recommendation-card.tsx`. The app has no typed-messages declaration (no `IntlMessages` or `AppConfig`), so template-literal keys type-check as strings. If one has been added since, cast the key, for example ``t(`partnerLine.${pick.kind}` as 'partnerLine.hotel', …)``, and say why in a comment.

- [ ] **Step 6: Commit**

```bash
git add src/features/recommendations/components/recommendation-card.tsx src/features/recommendations/__tests__/recommendation-card.test.tsx
git commit -m "feat(recommendations): card for one pick, partner links marked sponsored"
```

---

### Task 5: Strip and the component pages render

**Files:**
- Create: `src/features/recommendations/components/recommendations-strip.tsx`
- Create: `src/features/recommendations/components/trip-recommendations.tsx`
- Test: `src/features/recommendations/__tests__/recommendations-strip.test.tsx`

- [ ] **Step 1: Write the failing test**

`src/features/recommendations/__tests__/recommendations-strip.test.tsx`:

```tsx
import React from 'react';
import { screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, it, expect, vi } from 'vitest';
import { renderWithIntl } from '@/shared/testing/renderWithIntl';

vi.mock('@/i18n/navigation', () => ({
    Link: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
        <a href={href} {...rest}>{children}</a>
    ),
}));
const post = vi.hoisted(() => vi.fn());
vi.mock('@/shared/lib/http', () => ({ http: { post } }));

import { RecommendationsStrip } from '../components/recommendations-strip';
import { TripRecommendations } from '../components/trip-recommendations';
import { REQUEST, ownHotelPick, partnerPick } from './fixtures';

const hotelHref = (id: string) => `/property/${id}`;

describe('RecommendationsStrip', () => {
    it('renders nothing without picks', () => {
        const { container } = renderWithIntl(<RecommendationsStrip picks={[]} />);
        expect(container).toBeEmptyDOMElement();
    });

    it('titles the picks and discloses the partner ones', () => {
        renderWithIntl(<RecommendationsStrip picks={[ownHotelPick, partnerPick()]} hotelHref={hotelHref} />);
        expect(screen.getByRole('heading', { name: 'Picked for your trip' })).toBeInTheDocument();
        expect(screen.getAllByRole('article')).toHaveLength(2);
        expect(screen.getByText(/may earn a commission/i)).toBeInTheDocument();
    });

    it('has no disclosure when every pick is our own', () => {
        renderWithIntl(<RecommendationsStrip picks={[ownHotelPick]} hotelHref={hotelHref} />);
        expect(screen.queryByText(/commission/i)).not.toBeInTheDocument();
    });

    it('drops picks the page cannot act on, and renders nothing when none are left', () => {
        const { container } = renderWithIntl(<RecommendationsStrip picks={[ownHotelPick]} />);
        expect(container).toBeEmptyDOMElement();
    });
});

describe('TripRecommendations', () => {
    it("shows the API's picks for the page's request", async () => {
        post.mockResolvedValue({ requestId: 'r', ranker: 'grok', picks: [partnerPick()] });
        renderWithIntl(
            <QueryClientProvider client={new QueryClient()}>
                <TripRecommendations request={REQUEST} />
            </QueryClientProvider>,
        );
        expect(await screen.findByRole('link', { name: /open getyourguide/i })).toBeInTheDocument();
        expect(post).toHaveBeenCalledWith('/recommendations', REQUEST);
    });
});
```

- [ ] **Step 2: Run it to make sure it fails**

Run: `pnpm vitest run src/features/recommendations/__tests__/recommendations-strip.test.tsx`
Expected: FAIL. Vitest cannot resolve `../components/recommendations-strip`.

- [ ] **Step 3: Write the strip**

`src/features/recommendations/components/recommendations-strip.tsx`:

```tsx
'use client';

import React, { useId } from 'react';
import { useTranslations } from 'next-intl';
import { Sparkles } from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import type { RecommendedPick } from '../api/recommendations.api';
import { RecommendationCard, canShow, type PickActions } from './recommendation-card';

/**
 * Grokbot's picks under one heading: a row that scrolls sideways on a phone, and a grid from
 * `sm` up. When any partner pick is shown, the disclosure sits under the cards.
 *
 * Renders nothing, not an empty box, when there is nothing this page can show: no picks yet,
 * the recommender off, the call failed, or only picks the page cannot act on.
 */
export function RecommendationsStrip({ picks, className, ...actions }: PickActions & {
    picks: RecommendedPick[];
    className?: string;
}) {
    const t = useTranslations('recommendations');
    const headingId = useId();
    const shown = picks.filter(p => canShow(p, actions));
    if (shown.length === 0) return null;

    return (
        <section aria-labelledby={headingId} className={cn('w-full', className)}>
            <div className="mb-3 flex items-center gap-2">
                <Sparkles aria-hidden className="h-4 w-4 text-amber-500" />
                <h2 id={headingId} className="text-sm font-bold text-slate-900 dark:text-white">{t('title')}</h2>
            </div>
            <div className="-mx-1 flex snap-x snap-mandatory gap-3 overflow-x-auto px-1 pb-1 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 lg:grid-cols-4">
                {shown.map((pick, i) => (
                    <RecommendationCard
                        key={`${pick.kind}-${pick.title}-${i}`}
                        pick={pick}
                        {...actions}
                        className="w-[78%] shrink-0 snap-start sm:w-auto"
                    />
                ))}
            </div>
            {shown.some(p => p.sponsored) && (
                <p className="mt-2 text-[11px] leading-snug text-slate-500 dark:text-white/45">{t('disclosure')}</p>
            )}
        </section>
    );
}
```

- [ ] **Step 4: Write the component pages render**

`src/features/recommendations/components/trip-recommendations.tsx`:

```tsx
'use client';

import React from 'react';
import type { RecommendationsRequest } from '../api/recommendations.api';
import { useRecommendations } from '../hooks/useRecommendations';
import { RecommendationsStrip } from './recommendations-strip';
import type { PickActions } from './recommendation-card';

/**
 * What a page renders: its request in, the strip out. Pages build the request with
 * `lib/build-request.ts` and pass `null` until their own results are in.
 */
export function TripRecommendations({ request, ...rest }: PickActions & {
    request: RecommendationsRequest | null;
    className?: string;
}) {
    const picks = useRecommendations(request);
    return <RecommendationsStrip picks={picks} {...rest} />;
}
```

- [ ] **Step 5: Run the feature's tests**

Run: `pnpm vitest run src/features/recommendations`
Expected: PASS. All four test files pass: useRecommendations 4, build-request 14, card 8, strip 5.

- [ ] **Step 6: Commit**

```bash
git add src/features/recommendations/components src/features/recommendations/__tests__/recommendations-strip.test.tsx
git commit -m "feat(recommendations): strip of picks with the affiliate disclosure"
```

---

### Task 6: Hotel search page (list view)

**Files:**
- Modify: `src/app/[locale]/search/page.tsx`

This page is about 2,000 lines and has no unit test. The check is the type-check, lint, and the browser pass in Task 13.

- [ ] **Step 1: Imports**

Change line 5:

```ts
import { useTranslations } from 'next-intl';
```

to:

```ts
import { useLocale, useTranslations } from 'next-intl';
```

Below `import { HotelResults } from '@/features/hotels/components/hotel-results';` add:

```ts
import { TripRecommendations } from '@/features/recommendations/components/trip-recommendations';
import { hotelSearchRequest } from '@/features/recommendations/lib/build-request';
```

- [ ] **Step 2: Build the request once the stream is done**

In `HotelSearchContent`, below `const currency   = useUserCurrency();` (around line 673), add:

```ts
    const locale     = useLocale();
```

Then, directly below the `listHotels` memo (the block that starts `const listHotels = useMemo(() =>` and ends `[sorted, currency]);`, around line 909–915), add:

```ts
    /**
     * Grokbot's request, once the stream has finished: while it runs, the list (and so the
     * request) changes with every batch. The builder sends the cheapest ten priced stays, not
     * the order on screen, so re-sorting builds an equal body and asks nothing new.
     */
    const recsRequest = useMemo(() => (status !== 'done' ? null : hotelSearchRequest({
        destination,
        countryCode,
        checkIn,
        checkOut,
        adults:   Number(adults),
        children: Number(children),
        currency,
        locale,
        hotels:   listHotels,
    })), [status, destination, countryCode, checkIn, checkOut, adults, children, currency, locale, listHotels]);
```

- [ ] **Step 3: Render the strip above the list**

Find (around line 1526):

```tsx
                <div className={cn('py-6', SHELL_GUTTER)}>
                    <div className={cn('w-full', SHELL_CAP)}>
                        <HotelResults
```

and change it to:

```tsx
                <div className={cn('py-6', SHELL_GUTTER)}>
                    <div className={cn('w-full', SHELL_CAP)}>
                        <TripRecommendations
                            request={recsRequest}
                            hotelHref={(id) => `/property/${id}${searchQs ? `?${searchQs}` : ''}`}
                            className="mb-6"
                        />
                        <HotelResults
```

`hotelHref` builds the same link `hotel-card.tsx` does (`/property/${hotel.id}?${searchQs}`), so an own pick opens the property page with the same stay.

- [ ] **Step 4: Type-check and lint**

Run: `pnpm type-check` then `pnpm lint`
Expected: both clean. `react-hooks/exhaustive-deps` must not warn on the new memo.

- [ ] **Step 5: Commit**

```bash
git add "src/app/[locale]/search/page.tsx"
git commit -m "feat(recommendations): picks above the hotel search list"
```

---

### Task 7: Flight search page

**Files:**
- Modify: `src/app/[locale]/flights/search/flight-search-client.tsx`

- [ ] **Step 1: Imports**

Change line 3:

```ts
import { useTranslations } from 'next-intl';
```

to:

```ts
import { useLocale, useTranslations } from 'next-intl';
```

Below `import { FlightResults } from '@/features/flights/components/flight-results';` add:

```ts
import { TripRecommendations } from '@/features/recommendations/components/trip-recommendations';
import { flightSearchRequest } from '@/features/recommendations/lib/build-request';
```

- [ ] **Step 2: Build the request and the select hand-off**

Directly below:

```ts
    const destinationCity = params.destination.replace(/\s*\([A-Z]{3}\)\s*$/, '') || params.destination;
```

(around line 512) add the code below. Nothing between the earlier hooks and this line returns early, so these hooks run on every render. Confirm that is still true before pasting.

```ts
    const locale = useLocale();
    /**
     * Grokbot's request, once the fares are in. Prices go in the currency the cards print
     * (`shownCurrency`); a fare the page cannot show in it yet is left out.
     */
    const recsRequest = useMemo(() => (state.status !== 'success' ? null : flightSearchRequest({
        destinationCity,
        destinationIata: resolveIATA(params.destination),
        originIata:      resolveIATA(params.origin),
        departDate:      params.departure,
        returnDate:      params.tripType === 'round-trip' ? params.returnDate : undefined,
        adults:          params.adults,
        children:        params.children,
        currency:        shownCurrency,
        locale,
        offers:          allOffers,
        priceOf: (offer) => {
            const shown = convertForDisplay(offer.price.total, offer.price.currency, userCurrency);
            return shown.currency === shownCurrency ? shown.amount : null;
        },
    })), [
        state.status, destinationCity, params.destination, params.origin, params.departure,
        params.tripType, params.returnDate, params.adults, params.children,
        shownCurrency, userCurrency, locale, allOffers,
    ]);

    /** An own flight picked from the strip goes through its card's select: the fare is re-checked first. */
    const pickFlight = useCallback((offerId: string) => {
        const offer = allOffers.find((o) => o.offerId === offerId);
        if (offer) void handleSelect(offer);
    }, [allOffers, handleSelect]);
```

- [ ] **Step 3: Render the strip above the results**

Find:

```tsx
                                {state.status === 'success' && filteredOffers.length === 0 && allOffers.length > 0 ? (
```

and insert this line directly above it:

```tsx
                                <TripRecommendations request={recsRequest} onFlightPick={pickFlight} className="mb-4" />
```

- [ ] **Step 4: Type-check and lint**

Run: `pnpm type-check` then `pnpm lint`
Expected: both clean.

- [ ] **Step 5: Run the flights tests**

Run: `pnpm vitest run src/features/flights "src/app/[locale]/flights"`
Expected: PASS, the same count as before this task.

- [ ] **Step 6: Commit**

```bash
git add "src/app/[locale]/flights/search/flight-search-client.tsx"
git commit -m "feat(recommendations): picks above the flight results"
```

---

### Task 8: Property page

**Files:**
- Modify: `src/features/hotels/components/property-view.tsx`

- [ ] **Step 1: Imports**

Change:

```ts
import { useTranslations } from 'next-intl';
```

to:

```ts
import { useLocale, useTranslations } from 'next-intl';
```

and add, with the other `@/features` imports:

```ts
import { TripRecommendations } from '@/features/recommendations/components/trip-recommendations';
import { propertyRequest } from '@/features/recommendations/lib/build-request';
```

- [ ] **Step 2: Build the request before the early returns**

In `PropertyContent`, directly below:

```ts
    const reviewCount  = Number(data?.reviews?.reviews_count ?? 0);
```

(around line 249, above `if (loading) {` at around line 372) add:

```ts
    const locale = useLocale();
    /** What else the trip needs in this hotel's city. Never another hotel (build-request.ts). */
    const recsRequest = useMemo(() => propertyRequest({
        city: content?.city, checkIn, checkOut, adults, children, currency, locale,
    }), [content?.city, checkIn, checkOut, adults, children, currency, locale]);
```

It must sit above `if (loading)` and `if (error || !content)`. Hooks after those returns would change the hook count between renders.

- [ ] **Step 3: Render the strip after the FAQ**

Find:

```tsx
                        importantInfo={content.additionalInfo}
                    />
                </Reveal>
```

and change it to:

```tsx
                        importantInfo={content.additionalInfo}
                    />
                </Reveal>

                {/* ── Grokbot ─────────────────────────────────────────────────
                    Things to do, mobile data, transfers for this city. Partner
                    offers only, and never a hotel: this page sells one. Renders
                    nothing until there are picks. */}
                <TripRecommendations request={recsRequest} className="mt-14 sm:mt-16" />
```

- [ ] **Step 4: Type-check, lint, and the hotels tests**

Run: `pnpm type-check`, `pnpm lint`, then `pnpm vitest run src/features/hotels`
Expected: clean, clean, PASS, the same count as before.

- [ ] **Step 5: Commit**

```bash
git add src/features/hotels/components/property-view.tsx
git commit -m "feat(recommendations): partner extras on the property page"
```

---

### Task 9: Partner banner config and component

**Files:**
- Create: `src/features/partners/config/banners.ts`
- Create: `src/features/partners/components/partner-banner.tsx`
- Create: `public/images/partners/.gitkeep`
- Test: `src/features/partners/__tests__/partner-banner.test.tsx`

- [ ] **Step 1: Write the failing test**

`src/features/partners/__tests__/partner-banner.test.tsx`:

```tsx
import React from 'react';
import { screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { renderWithIntl } from '@/shared/testing/renderWithIntl';
import { PartnerBanner } from '../components/partner-banner';
import { PARTNER_BANNERS, type PartnerBannerEntry } from '../config/banners';

const banner = (extra: Partial<PartnerBannerEntry> = {}): PartnerBannerEntry => ({
    id: 'tripcom-flights-728',
    brand: 'Trip.com',
    href: 'https://www.trip.com/?Allianceid=1&SID=2',
    image: { src: '/images/partners/tripcom-flights-728x90.png', width: 728, height: 90, alt: 'Trip.com flight deals' },
    slots: ['flight_search'],
    ...extra,
});

describe('PartnerBanner', () => {
    it('ships with no banners, so no slot shows anything yet', () => {
        expect(PARTNER_BANNERS).toEqual([]);
        const { container } = renderWithIntl(<PartnerBanner slot="landing" />);
        expect(container).toBeEmptyDOMElement();
    });

    it("shows a slot's banner as issued, labelled Sponsored, opening in a new tab", () => {
        renderWithIntl(<PartnerBanner slot="flight_search" banners={[banner()]} />);
        expect(screen.getByRole('complementary', { name: 'Partner offer' })).toBeInTheDocument();
        expect(screen.getByText('Sponsored')).toBeInTheDocument();
        const link = screen.getByRole('link', { name: 'Trip.com flight deals' });
        expect(link).toHaveAttribute('href', 'https://www.trip.com/?Allianceid=1&SID=2');
        expect(link).toHaveAttribute('target', '_blank');
        expect(link).toHaveAttribute('rel', 'sponsored noopener');
        const img = screen.getByRole('img', { name: 'Trip.com flight deals' });
        expect(img).toHaveAttribute('src', '/images/partners/tripcom-flights-728x90.png');
        expect(img).toHaveAttribute('width', '728');
        expect(img).toHaveAttribute('height', '90');
    });

    it('shows nothing in a slot no banner names', () => {
        const { container } = renderWithIntl(<PartnerBanner slot="hotel_search" banners={[banner()]} />);
        expect(container).toBeEmptyDOMElement();
    });

    it('takes the first banner that names the slot', () => {
        renderWithIntl(<PartnerBanner slot="flight_search" banners={[
            banner({ id: 'first', image: { ...banner().image, alt: 'First' } }),
            banner({ id: 'second', image: { ...banner().image, alt: 'Second' } }),
        ]} />);
        expect(screen.getByRole('img', { name: 'First' })).toBeInTheDocument();
        expect(screen.queryByRole('img', { name: 'Second' })).not.toBeInTheDocument();
    });

    it('skips a banner whose link is not https or whose image is not one of ours', () => {
        const { container } = renderWithIntl(<PartnerBanner slot="flight_search" banners={[
            banner({ href: 'http://www.trip.com/' }),
            banner({ image: { ...banner().image, src: 'https://cdn.example/banner.png' } }),
        ]} />);
        expect(container).toBeEmptyDOMElement();
    });
});
```

- [ ] **Step 2: Run it to make sure it fails**

Run: `pnpm vitest run src/features/partners/__tests__/partner-banner.test.tsx`
Expected: FAIL. Vitest cannot resolve `../components/partner-banner`.

- [ ] **Step 3: Write the config**

`src/features/partners/config/banners.ts`:

```ts
/**
 * Partner banners: a creative an affiliate programme issued, and the tracked link it came with
 * (Travelpayouts, or a programme's own such as Trip.com's).
 *
 * Empty until a programme issues one. To add a banner:
 *   1. Put the image in `public/images/partners/` exactly as issued. Do not resize, crop or
 *      re-encode it: programmes forbid altering their creatives.
 *   2. Add an entry with the link from the programme's dashboard, unchanged, and the image's
 *      own width and height (they reserve its space, so the page does not jump when it loads).
 *
 * A slot shows the first entry that names it. The slots are the only pages a banner can go on:
 * none is offered on checkout, payment, booking, account or /admin pages, and adding one there
 * means adding it to `BANNER_SLOTS` on purpose.
 */
export const BANNER_SLOTS = ['landing', 'hotel_search', 'flight_search'] as const;
export type BannerSlot = (typeof BANNER_SLOTS)[number];

export interface PartnerBannerEntry {
    /** Ours, for finding the entry: e.g. `tripcom-flights-728x90`. */
    id: string;
    brand: string;
    /** The tracked link, as the programme issued it. */
    href: string;
    image: { src: string; width: number; height: number; alt: string };
    slots: BannerSlot[];
}

export const PARTNER_BANNERS: PartnerBannerEntry[] = [];

const PARTNER_IMAGES = '/images/partners/';

/** The banner a slot shows, or null. Skips an entry with a non-https link or an image from elsewhere. */
export function bannerFor(
    slot: BannerSlot,
    banners: readonly PartnerBannerEntry[] = PARTNER_BANNERS,
): PartnerBannerEntry | null {
    return banners.find(b =>
        b.slots.includes(slot)
        && /^https:\/\//i.test(b.href)
        && b.image.src.startsWith(PARTNER_IMAGES),
    ) ?? null;
}
```

- [ ] **Step 4: Write the component**

`src/features/partners/components/partner-banner.tsx`:

```tsx
import React from 'react';
import { useTranslations } from 'next-intl';
import { cn } from '@/shared/lib/cn';
import { bannerFor, type BannerSlot, type PartnerBannerEntry } from '../config/banners';

/**
 * A partner's banner in one slot, labelled Sponsored, opening in a new tab as a sponsored link.
 * Renders nothing when no banner names the slot, which is every slot until one is configured.
 *
 * No `'use client'`: it works in the landing page's server render and inside the client search
 * pages alike. `banners` is for tests; pages leave it out and get `PARTNER_BANNERS`.
 */
export function PartnerBanner({ slot, banners, className }: {
    slot: BannerSlot;
    banners?: readonly PartnerBannerEntry[];
    className?: string;
}) {
    const t = useTranslations('partners');
    const banner = bannerFor(slot, banners);
    if (!banner) return null;

    return (
        <aside aria-label={t('bannerRegion')} className={cn('flex w-full flex-col items-center gap-1', className)}>
            <span className="text-[10px] font-medium uppercase tracking-wide opacity-60">{t('bannerLabel')}</span>
            <a href={banner.href} target="_blank" rel="sponsored noopener" className="block max-w-full">
                {/* eslint-disable-next-line @next/next/no-img-element -- a partner creative is shown as issued: the optimiser would re-encode it, and an animated one would stop */}
                <img
                    src={banner.image.src}
                    width={banner.image.width}
                    height={banner.image.height}
                    alt={banner.image.alt}
                    loading="lazy"
                    className="h-auto max-w-full"
                />
            </a>
        </aside>
    );
}
```

Create the folder the creatives go in: `public/images/partners/.gitkeep`, an empty file. `next.config.ts` already allows `/images/**`.

- [ ] **Step 5: Run it to make sure it passes**

Run: `pnpm vitest run src/features/partners/__tests__/partner-banner.test.tsx`
Expected: PASS, 5 tests.

- [ ] **Step 6: Commit**

```bash
git add src/features/partners public/images/partners/.gitkeep
git commit -m "feat(partners): config-driven partner banners, empty until a creative is issued"
```

---

### Task 10: Put the banner slots on the pages

**Files:**
- Modify: `src/app/[locale]/search/page.tsx`
- Modify: `src/app/[locale]/flights/search/flight-search-client.tsx`
- Modify: `src/app/[locale]/page.tsx`

- [ ] **Step 1: Hotel search, below the list**

Add the import beside the Task 6 imports:

```ts
import { PartnerBanner } from '@/features/partners/components/partner-banner';
```

Directly after the `<HotelResults … />` element in the list view (the one that ends `onFiltersReset={() => setListFilters(EMPTY_FILTERS)}` then `/>`), add:

```tsx
                        <PartnerBanner slot="hotel_search" className="mt-8 text-slate-500 dark:text-white/60" />
```

- [ ] **Step 2: Flight search, below the results**

Add the same import beside the Task 7 imports. Then find:

```tsx
                                        skeletonCount={8}
                                    />
                                )}
```

and change it to:

```tsx
                                        skeletonCount={8}
                                    />
                                )}
                                <PartnerBanner slot="flight_search" className="mt-6 text-slate-500 dark:text-white/60" />
```

- [ ] **Step 3: Landing, above the footer**

In `src/app/[locale]/page.tsx` add:

```ts
import { PartnerBanner } from '@/features/partners/components/partner-banner';
```

and change:

```tsx
            <div className="relative z-[1] mt-auto">
                <LandingFooter />
            </div>
```

to:

```tsx
            <div className="relative z-[1] mt-auto">
                <PartnerBanner slot="landing" className="mx-auto max-w-5xl px-4 pb-8" />
                <LandingFooter />
            </div>
```

- [ ] **Step 4: Type-check, lint, tests**

Run: `pnpm type-check`, `pnpm lint`, then `pnpm vitest run src/features/partners src/features/landing`
Expected: clean, clean, PASS. `PARTNER_BANNERS` is empty, so nothing changes on screen.

- [ ] **Step 5: Commit**

```bash
git add "src/app/[locale]/search/page.tsx" "src/app/[locale]/flights/search/flight-search-client.tsx" "src/app/[locale]/page.tsx"
git commit -m "feat(partners): banner slots on landing, hotel search and flight search"
```

---

### Task 11: Travelpayouts Drive: env var and component

**Files:**
- Modify: `src/shared/lib/env.ts`
- Create: `src/features/partners/components/travelpayouts-drive.tsx`
- Test: `src/features/partners/__tests__/drive-src.test.ts`
- Test: `src/features/partners/__tests__/travelpayouts-drive.test.tsx`

- [ ] **Step 1: Write the failing tests**

`src/features/partners/__tests__/drive-src.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { driveSrcSchema } from '@/shared/lib/env';

const SRC = 'https://emrldtp.com/NjExMjAy.js?t=611202';

describe('NEXT_PUBLIC_TRAVELPAYOUTS_DRIVE_SRC', () => {
    it("accepts the script URL Travelpayouts' dashboard gives", () => {
        expect(driveSrcSchema.parse(SRC)).toBe(SRC);
    });

    it('reads unset and empty as off', () => {
        expect(driveSrcSchema.parse(undefined)).toBeUndefined();
        expect(driveSrcSchema.parse('')).toBeUndefined();
    });

    it('refuses any other host, since whatever it names runs on the landing page', () => {
        expect(() => driveSrcSchema.parse('https://example.com/drive.js')).toThrow(/emrldtp\.com/);
        expect(() => driveSrcSchema.parse('http://emrldtp.com/NjExMjAy.js?t=611202')).toThrow(/emrldtp\.com/);
    });
});
```

`src/features/partners/__tests__/travelpayouts-drive.test.tsx`:

```tsx
import React from 'react';
import { render } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';

vi.mock('@/shared/lib/env', () => ({ env: { NEXT_PUBLIC_TRAVELPAYOUTS_DRIVE_SRC: undefined } }));
vi.mock('next/script', () => ({
    default: (props: Record<string, unknown>) => <script {...props} />,
}));

import { TravelpayoutsDrive } from '../components/travelpayouts-drive';

const SRC = 'https://emrldtp.com/NjExMjAy.js?t=611202';

describe('TravelpayoutsDrive', () => {
    it('loads the Drive script once the page is interactive', () => {
        const { container } = render(<TravelpayoutsDrive src={SRC} />);
        const script = container.querySelector('script');
        expect(script).toHaveAttribute('src', SRC);
        expect(script).toHaveAttribute('id', 'travelpayouts-drive');
        expect(script).toHaveAttribute('strategy', 'afterInteractive');
        expect(script).toHaveAttribute('data-cmp-ab', '2');
    });

    it('is off while its env var is unset', () => {
        const { container } = render(<TravelpayoutsDrive />);
        expect(container).toBeEmptyDOMElement();
    });
});
```

- [ ] **Step 2: Run them to make sure they fail**

Run: `pnpm vitest run src/features/partners/__tests__/drive-src.test.ts src/features/partners/__tests__/travelpayouts-drive.test.tsx`
Expected: FAIL. `driveSrcSchema` is not exported, and `../components/travelpayouts-drive` cannot be resolved.

- [ ] **Step 3: Add the env var**

In `src/shared/lib/env.ts`, below `publishableKeySchema`, add:

```ts
/**
 * Travelpayouts Drive's script URL, as its dashboard gives it: `https://emrldtp.com/<id>.js?t=<project>`.
 * Only that host is accepted, because whatever this names runs on the landing page. Empty means
 * unset: an unset GitHub variable arrives as an empty build arg, not an absent one.
 */
export const driveSrcSchema = z.preprocess(
    (v) => (v === '' ? undefined : v),
    z.string().url()
        .refine((u) => u.startsWith('https://emrldtp.com/'), {
            message: 'NEXT_PUBLIC_TRAVELPAYOUTS_DRIVE_SRC must be the https://emrldtp.com/ script URL from the Travelpayouts dashboard.',
        })
        .optional(),
);
```

In `schema`, after `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION: z.string().optional(),` add:

```ts
    NEXT_PUBLIC_TRAVELPAYOUTS_DRIVE_SRC:    driveSrcSchema,
```

In the `schema.parse({ … })` call, after the `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION` line, add:

```ts
    NEXT_PUBLIC_TRAVELPAYOUTS_DRIVE_SRC:    process.env.NEXT_PUBLIC_TRAVELPAYOUTS_DRIVE_SRC,
```

The `process.env.NEXT_PUBLIC_…` reference must stay literal. Next inlines only literal references at build time.

- [ ] **Step 4: Write the component**

`src/features/partners/components/travelpayouts-drive.tsx`:

```tsx
import React from 'react';
import Script from 'next/script';
import { env } from '@/shared/lib/env';

/**
 * Travelpayouts Drive, loaded so Travelpayouts can verify that we own the site.
 *
 * Rendered by the landing page and nowhere else, and `drive-placement.test.ts` keeps it that
 * way. Drive can rewrite a page's links and add blocks to it, which must never happen on
 * checkout, payment, booking, account or /admin pages (Grokbot spec, decision 8). Its link
 * switching and recommendation blocks are switched off in the Travelpayouts dashboard; this
 * tag only loads the script.
 *
 * The dashboard's snippet is an inline loader that appends this same script with `async` and
 * `data-cmp-ab="2"`. Its other attributes (`nowprocket`, `data-noptimize`, …) only tell
 * WordPress optimisers to leave it alone, and mean nothing here.
 *
 * Off unless NEXT_PUBLIC_TRAVELPAYOUTS_DRIVE_SRC is set (a build arg, like every NEXT_PUBLIC_*).
 */
export function TravelpayoutsDrive({ src = env.NEXT_PUBLIC_TRAVELPAYOUTS_DRIVE_SRC }: { src?: string }) {
    if (!src) return null;
    return <Script id="travelpayouts-drive" src={src} strategy="afterInteractive" data-cmp-ab="2" />;
}
```

- [ ] **Step 5: Run them to make sure they pass**

Run: `pnpm vitest run src/features/partners`
Expected: PASS. drive-src 3, travelpayouts-drive 2, partner-banner 5.

- [ ] **Step 6: Commit**

```bash
git add src/shared/lib/env.ts src/features/partners/components/travelpayouts-drive.tsx src/features/partners/__tests__/drive-src.test.ts src/features/partners/__tests__/travelpayouts-drive.test.tsx
git commit -m "feat(partners): Travelpayouts Drive script tag, off until its URL is configured"
```

---

### Task 12: Drive on the landing page only, plus the build arg

**Files:**
- Modify: `src/app/[locale]/page.tsx`
- Modify: `Dockerfile`
- Modify: `.github/workflows/deploy-dev.yml` (production reuses it: `deploy-prod.yml` line 34)
- Modify: `.env.example`
- Test: `src/features/partners/__tests__/drive-placement.test.ts`

- [ ] **Step 1: Write the failing placement test**

`src/features/partners/__tests__/drive-placement.test.ts`:

```ts
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { describe, it, expect } from 'vitest';

/**
 * Travelpayouts Drive can rewrite links and add blocks to any page it runs on. It is there only
 * so Travelpayouts can verify the site, so it is rendered by the landing page and nowhere else:
 * never on checkout, payment, booking, account or /admin pages (Grokbot spec, decision 8).
 * Putting it anywhere else should be a decision someone makes, not an import that slips in.
 */

const ROOT = process.cwd();

function sourceFiles(dir: string): string[] {
    return readdirSync(dir).flatMap((name) => {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) return sourceFiles(path);
        return /\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
    });
}

describe('Travelpayouts Drive placement', () => {
    it('is rendered by the landing page and nowhere else', () => {
        const users = sourceFiles(join(ROOT, 'src'))
            .filter((f) => !f.endsWith(`${sep}travelpayouts-drive.tsx`))
            .filter((f) => readFileSync(f, 'utf8').includes('TravelpayoutsDrive'))
            .map((f) => relative(ROOT, f).split(sep).join('/'));
        expect(users).toEqual(['src/app/[locale]/page.tsx']);
    });
});
```

- [ ] **Step 2: Run it to make sure it fails**

Run: `pnpm vitest run src/features/partners/__tests__/drive-placement.test.ts`
Expected: FAIL with `expected [] to deeply equal [ 'src/app/[locale]/page.tsx' ]`.

- [ ] **Step 3: Render Drive on the landing page**

In `src/app/[locale]/page.tsx` add:

```ts
import { TravelpayoutsDrive } from '@/features/partners/components/travelpayouts-drive';
```

and directly after the `organization-jsonld` `<Script … />` element, add:

```tsx
            {/* Site verification for Travelpayouts. Here only: see travelpayouts-drive.tsx. */}
            <TravelpayoutsDrive />
```

- [ ] **Step 4: Run it to make sure it passes**

Run: `pnpm vitest run src/features/partners`
Expected: PASS, all four partner test files.

- [ ] **Step 5: Pass the variable through the build**

`Dockerfile`: directly below `ARG NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION` add:

```dockerfile
# Travelpayouts Drive's script URL, for site verification on the landing page only. Empty is off.
ARG NEXT_PUBLIC_TRAVELPAYOUTS_DRIVE_SRC
```

`.github/workflows/deploy-dev.yml`: directly below:

```yaml
            NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION=${{ vars.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION }}
```

add:

```yaml
            NEXT_PUBLIC_TRAVELPAYOUTS_DRIVE_SRC=${{ vars.NEXT_PUBLIC_TRAVELPAYOUTS_DRIVE_SRC }}
```

`.env.example`: directly below `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION=` add:

```
# Travelpayouts Drive: site verification only, landing page only. The script URL from the
# Travelpayouts dashboard (https://emrldtp.com/<id>.js?t=<project>); empty keeps it off.
NEXT_PUBLIC_TRAVELPAYOUTS_DRIVE_SRC=
```

- [ ] **Step 6: Commit**

```bash
git add "src/app/[locale]/page.tsx" src/features/partners/__tests__/drive-placement.test.ts Dockerfile .github/workflows/deploy-dev.yml .env.example
git commit -m "feat(partners): load Drive on the landing page only, as a build arg"
```

---

### Task 13: Verify everything, look at it, hand over

**Files:**
- Modify: `docs/superpowers/specs/2026-12-04-grokbot-recommender-design.md` (status line only)

- [ ] **Step 1: Full checks**

From `C:\Users\USER\Documents\GitHub\cheapestgo-app-v2-nearby` (uppercase `C:`):

```
pnpm type-check
pnpm lint
pnpm test
```

Expected: type-check and lint clean. All tests pass, except failures that also happen on a clean worktree of `feat/affiliate-referral-link` (the `.env`-driven `use-auth` failure in this checkout). For any other failure, find the cause before going on.

- [ ] **Step 2: Look at the strip in a browser, with a canned API answer**

The recommender answers `disabled` until its five keys are set, and must not be run with live keys. So intercept the call instead of turning it on.

1. Make sure api-v2 is running on `:4000`. Locally, `HOTEL_PROVIDER=mock` has Philippine hotels only, so search Manila.
2. Start an isolated dev server: `pnpm next dev --port 3210`. Port 3001/3002 may serve stale SSR after edits.
3. With the Playwright MCP, run this through `browser_run_code_unsafe`:

```js
async (page) => {
    const picks = [
        { kind: 'hotel', source: 'cheapestgo', title: 'Cheap Hotel', brand: null, reason: 'Cheapest stay on the list.',
          price: { amount: 60, currency: 'USD', basis: 'nightly' }, target: { type: 'hotel', hotelId: 'h-check' }, sponsored: false },
        { kind: 'hotel', source: 'partner', title: 'Booking.com', brand: 'Booking.com', reason: null, price: null,
          target: { type: 'external', url: 'https://www.booking.com/searchresults.html?ss=Manila' }, sponsored: true },
        { kind: 'activity', source: 'partner', title: 'GetYourGuide', brand: 'GetYourGuide', reason: 'Day tours from the centre.',
          price: null, target: { type: 'external', url: 'https://www.getyourguide.com/s/?q=Manila' }, sponsored: true },
    ];
    await page.route('**/api/v2/recommendations', (route) =>
        route.fulfill({ json: { requestId: 'check', ranker: 'grok', picks } }));
    await page.goto('http://localhost:3210/en/search?destination=Manila&adults=2');
}
```

4. Switch to the list view and wait for the stream to finish.
5. Screenshot the strip in light and dark mode, at desktop width and at 390 px wide.
6. Repeat on `/ko/search?destination=Manila&adults=2`.
7. Open one property page from the results with the same route set. Expect the two partner cards. The own hotel pick is dropped because the property page passes no `hotelHref`. The canned answer still carries Booking.com, but the real API never sends a hotel to this page, since the request's `want` leaves hotels out.

What to check:
- The heading, three cards, a Sponsored badge on exactly two of them, and the disclosure line.
- The own pick has a filled "View stay" button that links to `/en/property/h-check?…`.
- The partner buttons are outlined and open new tabs.
- No layout jump in the results below.
- On the phone width, the cards scroll sideways.

Delete any screenshots this step wrote into `.playwright-mcp/`, by file name. That folder holds committed files, so never delete the folder itself.

- [ ] **Step 3: Check where the Drive tag appears**

Set `NEXT_PUBLIC_TRAVELPAYOUTS_DRIVE_SRC=https://emrldtp.com/NjExMjAy.js?t=611202` in the shell (not `.env`) and restart the 3210 dev server.
- `/en` has `<script id="travelpayouts-drive" src="https://emrldtp.com/NjExMjAy.js?t=611202">`.
- `/en/search?destination=Manila` and `/en/checkout` do not have it.

Stop the server and unset the variable.

- [ ] **Step 4: Mark the spec**

In `docs/superpowers/specs/2026-12-04-grokbot-recommender-design.md`, change the status line's `UI pending` to:

```
UI on app-v2 `feat/grokbot-ui` (hotel search list view, flight search, property; plan `docs/superpowers/plans/2026-12-07-grokbot-ui.md`)
```

```bash
git add docs/superpowers/specs/2026-12-04-grokbot-recommender-design.md
git commit -m "docs: Grokbot UI status"
```

- [ ] **Step 5: Hand over the manual steps**

Tell the user these need them, not code:
1. **Travelpayouts dashboard → Drive.** Turn off everything that changes a page: link switching, recommendation blocks, pop-ups. Leave only verification.
2. **GitHub variable** `NEXT_PUBLIC_TRAVELPAYOUTS_DRIVE_SRC` = `https://emrldtp.com/NjExMjAy.js?t=611202`. Set it for dev first, and in the production environment when ready. Deploy, then press verify in Travelpayouts.
3. **Banners:** when Trip.com or Travelpayouts issues a creative, add the image to `public/images/partners/` and one entry to `PARTNER_BANNERS`, with the link unchanged.
4. **Native review:** the new ko/ja/zh strings are listed in `src/locales/NEEDS_NATIVE_REVIEW.md`.
5. **Picks appear only after api-v2's five recommender keys are set** (`XAI_API_KEY`, `XAI_MODEL`, `TRAVELPAYOUTS_API_TOKEN`, `TRAVELPAYOUTS_MARKER`, `TRAVELPAYOUTS_TRS`), and after `npm run recommendations-smoke` passes with them.
