# LoungePair Live Airport Lounges Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Show LoungePair's real airport lounges, instead of made-up ones, under CheapestGo's flight results, within LoungePair's API terms.

**Architecture:** api-v2 gains a `LoungePairProvider` behind the existing `LoungeProvider` interface: it swaps client credentials for an hourly token, asks for one airport in USD, and maps LoungePair's entries onto our `Lounge`, keeping only lounges a departing traveller can use. The lounges service keeps an answer ten minutes instead of six hours, asks only about airports on our own list, and leaves out lounges for the other kind of flight (domestic or international). app-v2 sends the trip's two ends, asks again every four minutes, and gets the build flag it was missing in its Dockerfile and deploy workflow.

**Tech Stack:** Express 4, zod, Redis (ioredis), Node's `fetch`, vitest (api-v2); Next.js 15, @tanstack/react-query 5, vitest + Testing Library (app-v2); GitHub Actions.

**Spec:** `docs/superpowers/specs/2026-12-21-loungepair-live-provider-design.md` (app-v2). It holds LoungePair's API contract and terms, and the reason for each rule below.

---

## Before you start

Two repositories, both on the branch `feat/airport-lounges`:

- **api** — `cheapestgo-api-v2` (on this machine: `c:\Users\USER\Documents\GitHub\cheapestgo-api-v2-nearby`)
- **app** — `cheapestgo-app-v2` (on this machine: `c:\Users\USER\Documents\GitHub\cheapestgo-app-v2-nearby`)

Run each task's commands from the root of the repository it names. Tests: `npx vitest run <path>`; types: `npm run type-check`; lint: `npm run lint`.

**How to read the code blocks.** A new file is given in full. A change to an existing file is a `diff`: lines starting with `-` go, lines starting with `+` come, the rest is there to find the place. Every block was applied and run in this order on 2026-12-21, and the expected results are what was seen.

**Rules:**

- **The client secret never leaves api's `.env`.** Do not print it, log it, put it in a test, or commit it. LoungePair's terms also rule out email, chat and shared repositories.
- **Do not save a real LoungePair answer in the repository**, as a fixture or otherwise. An answer may be kept 15 minutes. The tests use made-up entries in the same shape.
- **Do not click through to loungepair.com with our `ref` tag while testing.** It counts as a click in their live tracker.
- Commit only the files a task lists (`git add <those files>`), never `git add -A`: other work is in progress in both checkouts (a deleted `profile-landing.png` in api; `src/features/flights/components/flight-search.ts` and `src/shared/hooks/useFlightSearch.ts` in app).

Known before you begin: in api, `src/__tests__/supportEscalations.postgres.test.ts` fails on this machine without any of these changes (it needs environment variables the test run does not load).

## File map

**api**
- Create `src/lib/lounges/loungepair.ts`: LoungePair's API, and its entries as our lounges.
- Modify `src/lib/lounges/types.ts`: `route` in the request, `FlightKind`, `serves` on a lounge.
- Modify `src/lib/lounges/normalize.ts`, `src/lib/lounges/mock.ts`: carry `serves`.
- Modify `src/lib/lounges/provider.ts`, `src/config.ts`, `.env.example`: `LOUNGE_PROVIDER=loungepair` and its credentials.
- Modify `src/services/lounges.service.ts`: ten minutes, listed airports only, domestic or international.
- Modify `src/routes/referrals.route.ts`: the comment that documents the body.
- Modify `.github/workflows/deploy-dev.yml`: the three variables. Production deploys through this same file.
- Tests: create `src/__tests__/lounges.loungepair.test.ts`; modify `src/__tests__/lounges.{normalize,provider,service}.test.ts`, `src/__tests__/referrals.route.test.ts`.

**app**
- Modify `src/features/referrals/api/lounges.api.ts`, `src/features/referrals/hooks/useLounges.ts`, `src/features/referrals/components/airport-lounges.tsx`: send the trip's two ends, keep an answer four minutes.
- Modify `Dockerfile`, `.github/workflows/deploy-dev.yml`, `.env.example`, `src/shared/lib/features.ts`: `NEXT_PUBLIC_SHOW_LOUNGES` reaches the build.
- Delete `src/app/[locale]/flights/search/lounges-prototype.tsx`, `src/shared/components/prototype-switcher.tsx`.
- Tests: modify `src/features/referrals/__tests__/{useLounges,airport-lounges}.test.tsx`.

---

### Task 1: api — the trip's two ends, and whose flights a lounge serves

**Repo:** api

**Files:**
- Modify: `src/lib/lounges/types.ts`, `src/lib/lounges/normalize.ts`, `src/lib/lounges/mock.ts`
- Test: `src/__tests__/lounges.normalize.test.ts`, `src/__tests__/lounges.service.test.ts`

- [ ] **Step 1: Write the failing tests**

`src/__tests__/lounges.normalize.test.ts`:

```diff
@@ -14,6 +14,7 @@ const lounge = (over: Partial<Lounge> = {}): Lounge => ({
     location: 'Airside, level 4',
     image: 'https://images.loungepair.com/l1.jpg',
     price: { amount: 30, currency: 'USD' },
+    serves: null,
     url: 'https://www.loungepair.com/at/MNL/garden-lounge/',
     ...over,
 });
@@ -28,9 +29,15 @@ describe('LoungeSearch', () => {
         ['five airports', { airports: ['MNL', 'ICN', 'NRT', 'KIX', 'SIN'] }],
         ['a city name', { airports: ['Manila'] }],
         ['no list', {}],
+        ['a trip with one end', { airports: ['MNL'], route: { origin: 'MNL' } }],
     ])('refuses %s', (_label, body) => {
         expect(LoungeSearch.safeParse(body).success).toBe(false);
     });
+
+    it("takes the trip's two ends, upper-cased, when they are given", () => {
+        expect(LoungeSearch.parse({ airports: ['MNL'], route: { origin: 'mnl', destination: 'icn' } }))
+            .toEqual({ airports: ['MNL'], route: { origin: 'MNL', destination: 'ICN' } });
+    });
 });
 
 describe('loungePairAirportUrl', () => {
@@ -92,6 +99,12 @@ describe('safeLounges', () => {
         expect(out).toMatchObject({ name: 'Garden Lounge', terminal: null, location: 'Airside' });
     });
 
+    it('keeps whose flights a lounge serves, and takes anything else for not known', () => {
+        expect(safeLounges([lounge({ serves: 'domestic' })])[0].serves).toBe('domestic');
+        expect(safeLounges([lounge({ serves: 'everyone' as never })])[0].serves).toBeNull();
+        expect(safeLounges([lounge({ serves: undefined as never })])[0].serves).toBeNull();
+    });
+
     it('keeps one of a repeated lounge', () => {
         expect(safeLounges([lounge(), lounge({ name: 'Garden Lounge (again)' })]).map(l => l.name)).toEqual(['Garden Lounge']);
     });
```

`src/__tests__/lounges.service.test.ts` (only its made-up lounge gains the new field):

```diff
@@ -20,6 +20,7 @@ const lounge = (airport: string, id: string, amount: number | null): Lounge => (
     location: null,
     image: null,
     price: amount === null ? null : { amount, currency: 'USD' },
+    serves: null,
     url: `https://www.loungepair.com/at/${airport}/lounge-${id}/`,
 });
 
```

- [ ] **Step 2: Run them to see them fail**

Run: `npx vitest run src/__tests__/lounges.normalize.test.ts src/__tests__/lounges.service.test.ts`
Expected: FAIL, 5 tests, among them `takes the trip's two ends, upper-cased, when they are given` and `keeps whose flights a lounge serves, and takes anything else for not known`.

- [ ] **Step 3: Add the fields**

`src/lib/lounges/types.ts`:

```diff
@@ -11,9 +11,14 @@ import { z } from 'zod';
 
 const iata = z.string().trim().toUpperCase().pipe(z.string().regex(/^[A-Z]{3}$/, 'expected a three-letter IATA code'));
 
-/** POST /api/v2/referrals/lounges: the airports a trip leaves from, in the order it leaves them. */
+/**
+ * POST /api/v2/referrals/lounges: the airports a trip leaves from, in the order it leaves them, and
+ * the trip's two ends (`route`), which say whether it is a domestic or an international flight.
+ * Without `route` no lounge is left out on that account.
+ */
 export const LoungeSearch = z.object({
     airports: z.array(iata).min(1).max(4).transform(codes => [...new Set(codes)]),
+    route: z.object({ origin: iata, destination: iata }).optional(),
 });
 export type LoungeSearch = z.infer<typeof LoungeSearch>;
 
@@ -22,6 +27,9 @@ export type LoungePartner = 'loungepair';
 /** `live`: the partner's own data; `mock`: made up, for local development. */
 export type LoungeMode = 'live' | 'mock';
 
+/** The kind of flight a trip is, and the kind a lounge's part of the airport is for. */
+export type FlightKind = 'international' | 'domestic';
+
 export interface LoungePrice {
     amount: number;
     /** ISO 4217, upper case. */
@@ -40,6 +48,8 @@ export interface Lounge {
     image: string | null;
     /** The headline ("from") price of a pass. */
     price: LoungePrice | null;
+    /** The only kind of flight whose travellers can reach the lounge; null: either, or not known. */
+    serves: FlightKind | null;
     /** The lounge's page on the partner's site, without our tag. */
     url: string;
 }
@@ -62,7 +72,10 @@ export interface LoungesAnswer {
     mode: LoungeMode | null;
 }
 
-/** A source of airport lounges: one airport at a time. */
+/**
+ * A source of airport lounges: one airport at a time, every price in one currency (they are sorted
+ * by amount), and only lounges a departing traveller can use.
+ */
 export interface LoungeProvider {
     readonly partner: LoungePartner;
     readonly mode: LoungeMode;
```

`src/lib/lounges/normalize.ts`:

```diff
@@ -46,7 +46,7 @@ function price(raw: LoungePrice | null | undefined): LoungePrice | null {
         : null;
 }
 
-/** One airport's lounges share a currency, so their amounts compare as they are. */
+/** A provider answers in one currency (LoungeProvider), so the amounts compare as they are. */
 function cheapestFirst(a: Lounge, b: Lounge): number {
     if (a.price && b.price) return a.price.amount - b.price.amount;
     if (a.price) return -1;
@@ -74,6 +74,7 @@ export function safeLounges(raw: Lounge[]): Lounge[] {
             location: words(lounge.location),
             image: httpsUrl(lounge.image)?.toString() ?? null,
             price: price(lounge.price),
+            serves: lounge.serves === 'international' || lounge.serves === 'domestic' ? lounge.serves : null,
             url,
         });
     }
```

`src/lib/lounges/mock.ts`:

```diff
@@ -3,8 +3,8 @@ import type { Lounge, LoungeProvider } from '@/lib/lounges/types';
 
 /**
  * Made-up lounges for local development (LOUNGE_PROVIDER=mock), so the "Airport lounges" section
- * can be built and looked at before LoungePair's Airport Discovery API is open to us. Never calls
- * anyone; the same airport always gets the same lounges.
+ * can be worked on without LoungePair's credentials. Never calls anyone; the same airport always
+ * gets the same lounges.
  *
  * Manila has five (more than the section's three rows, so "See all" shows), one of them
  * unpriced; Seoul Incheon two; Tokyo Narita one; anywhere else none. No photos: the section's
@@ -42,6 +42,7 @@ export class MockLoungeProvider implements LoungeProvider {
             location,
             image: null,
             price: usd === null ? null : { amount: usd, currency: 'USD' },
+            serves: null,
             url: loungePairAirportUrl(airport),
         }));
     }
```

- [ ] **Step 4: Run the tests to see them pass**

Run: `npx vitest run src/__tests__/lounges.normalize.test.ts src/__tests__/lounges.provider.test.ts src/__tests__/lounges.service.test.ts` and `npm run type-check`
Expected: PASS, 43 tests; no type errors.

- [ ] **Step 5: Commit**

```bash
git add src/lib/lounges/types.ts src/lib/lounges/normalize.ts src/lib/lounges/mock.ts src/__tests__/lounges.normalize.test.ts src/__tests__/lounges.service.test.ts
git commit -m "feat(lounges): the trip's two ends, and whose flights a lounge serves" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 2: api — LoungePair's Airport Discovery API

**Repo:** api

**Files:**
- Create: `src/lib/lounges/loungepair.ts`
- Test: `src/__tests__/lounges.loungepair.test.ts`

- [ ] **Step 1: Write the failing test**

Create `src/__tests__/lounges.loungepair.test.ts`:

```ts
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const log = vi.hoisted(() => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn() }));
vi.mock('@/lib/logger', () => ({ logger: log }));

import { LOUNGEPAIR_API, LoungePairProvider, PAUSE_MS } from '@/lib/lounges/loungepair';
import { safeLounges } from '@/lib/lounges/normalize';

/**
 * LoungePair's Airport Discovery API, mapped onto our lounges. The entries below are made up in the
 * shape it answers: its terms allow keeping a real answer for 15 minutes, so none is saved here.
 */

const experience = (over: Record<string, unknown> = {}) => ({
    slug: 'example-airport-terminal-1-garden-lounge',
    name: 'Garden Lounge',
    type: 'LOUNGE',
    location: 'Terminal 1 · Airside (after security) · International Departures',
    side: 'airside',
    image: 'https://is.loungepair.com/images-prod/images/garden/1920x1080 Garden 2.jpg?v=1',
    fromPrice: [{ amount: 28, audience: 'ALL', currency: 'USD', durationMinutes: 180 }],
    url: 'https://www.loungepair.com/at/MNL/example-airport-terminal-1-garden-lounge/',
    ...over,
});

const json = (body: unknown, init: ResponseInit = {}) => new Response(JSON.stringify(body), init);
const tokenAnswer = (value = 'token-1') => json({ access_token: value, refresh_token: 'r', token_type: 'Bearer', expires_in: 3600 });
const airportAnswer = (...lounges: unknown[]) =>
    json({ iata: 'MNL', name: 'Example Airport', city: 'Manila', country: 'Philippines', lounges });

const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>();
const calls = (path: string) => fetchMock.mock.calls.filter(([url]) => url.startsWith(`${LOUNGEPAIR_API}${path}`));
const signal = new AbortController().signal;

let provider: LoungePairProvider;
beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
    log.warn.mockReset();
    provider = new LoungePairProvider({ clientId: 'id-1', clientSecret: 'secret-1' });
});
afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
});

/** Answers the token call, and each airport call with the next of `answers`. */
function answerAirports(...answers: Response[]) {
    fetchMock.mockImplementation(async url => (url.endsWith('/auth/token') ? tokenAnswer() : answers.shift() ?? airportAnswer()));
}

describe('asking LoungePair', () => {
    it('swaps the credentials for a token, then asks for the airport in USD with it', async () => {
        answerAirports(airportAnswer(experience()));
        await provider.airportLounges('MNL', signal);

        const [tokenUrl, tokenInit] = fetchMock.mock.calls[0];
        expect(tokenUrl).toBe('https://www.loungepair.com/api/v1/auth/token');
        expect(tokenInit?.method).toBe('POST');
        expect(JSON.parse(String(tokenInit?.body))).toEqual({
            client_id: 'id-1', client_secret: 'secret-1', grant_type: 'client_credentials', scope: 'airports:read',
        });

        const [airportUrl, airportInit] = fetchMock.mock.calls[1];
        expect(airportUrl).toBe('https://www.loungepair.com/api/v1/at/MNL?currency=USD');
        expect(airportInit?.headers).toMatchObject({ Authorization: 'Bearer token-1' });
        expect(airportInit?.signal).toBe(signal);
    });

    it('asks for one token for two airports asked at once, and keeps it for the next', async () => {
        answerAirports();
        await Promise.all([provider.airportLounges('MNL', signal), provider.airportLounges('ICN', signal)]);
        await provider.airportLounges('NRT', signal);
        expect(calls('/auth/token')).toHaveLength(1);
        expect(calls('/at/')).toHaveLength(3);
    });

    it('asks for a new token shortly before the old one runs out', async () => {
        vi.useFakeTimers();
        answerAirports();
        await provider.airportLounges('MNL', signal);
        vi.advanceTimersByTime(59 * 60_000 + 1);
        await provider.airportLounges('MNL', signal);
        expect(calls('/auth/token')).toHaveLength(2);
    });

    it('tries once more with a new token when the old one is refused', async () => {
        answerAirports(new Response(null, { status: 401 }), airportAnswer(experience()));
        expect(await provider.airportLounges('MNL', signal)).toHaveLength(1);
        expect(calls('/auth/token')).toHaveLength(2);
    });
});

describe('when LoungePair says no', () => {
    it('asks nothing for as long as a spent rate limit says, then asks again', async () => {
        vi.useFakeTimers();
        answerAirports(new Response(null, { status: 429, headers: { 'Retry-After': '30' } }), airportAnswer(experience()));
        await expect(provider.airportLounges('MNL', signal)).rejects.toThrow('/at/MNL answered 429');
        const asked = fetchMock.mock.calls.length;

        await expect(provider.airportLounges('ICN', signal)).rejects.toThrow('not asking yet');
        expect(fetchMock).toHaveBeenCalledTimes(asked);

        vi.advanceTimersByTime(30_000);
        expect(await provider.airportLounges('MNL', signal)).toHaveLength(1);
    });

    it('waits a minute after refused credentials, and never repeats them in the error', async () => {
        vi.useFakeTimers();
        fetchMock.mockImplementation(async () => json({ error: 'invalid_client' }, { status: 401 }));
        const err = await provider.airportLounges('MNL', signal).catch((e: Error) => e);
        expect(String(err)).toContain('/auth/token answered 401');
        expect(String(err)).not.toContain('secret-1');

        await expect(provider.airportLounges('MNL', signal)).rejects.toThrow('not asking yet');
        expect(fetchMock).toHaveBeenCalledTimes(1);
        vi.advanceTimersByTime(PAUSE_MS);
        await expect(provider.airportLounges('MNL', signal)).rejects.toThrow('/auth/token answered 401');
    });

    it('fails, without a pause, when LoungePair is broken', async () => {
        answerAirports(new Response(null, { status: 503 }), airportAnswer(experience()));
        await expect(provider.airportLounges('MNL', signal)).rejects.toThrow('/at/MNL answered 503');
        expect(await provider.airportLounges('MNL', signal)).toHaveLength(1);
    });
});

describe('what LoungePair answers, as our lounges', () => {
    const answered = async (...entries: unknown[]) => {
        answerAirports(airportAnswer(...entries));
        return provider.airportLounges('MNL', signal);
    };

    it('maps a lounge, its terminal taken off the front of its location', async () => {
        expect(await answered(experience())).toEqual([{
            id: 'example-airport-terminal-1-garden-lounge',
            name: 'Garden Lounge',
            terminal: 'Terminal 1',
            location: 'Airside (after security) · International Departures',
            image: 'https://is.loungepair.com/images-prod/images/garden/1920x1080 Garden 2.jpg?v=1',
            price: { amount: 28, currency: 'USD' },
            serves: 'international',
            url: 'https://www.loungepair.com/at/MNL/example-airport-terminal-1-garden-lounge/',
        }]);
    });

    it('makes lounges the cleaning keeps, the spaces in a photo address encoded', async () => {
        const [lounge] = safeLounges(await answered(experience()));
        expect(lounge.image).toBe('https://is.loungepair.com/images-prod/images/garden/1920x1080%20Garden%202.jpg?v=1');
        expect(lounge.serves).toBe('international');
    });

    it('is no lounges at an airport where it sells none', async () => {
        expect(await answered()).toEqual([]);
    });

    it.each(['DINING', 'SPA', 'SLEEP', 'ACTIVITY'])('leaves out a %s: the section says lounges', async type => {
        expect(await answered(experience({ type }))).toEqual([]);
    });

    it.each([
        ['Terminal 1 · Arrivals hall (landside), after exiting baggage claim · International Arrivals', 0],
        ['Terminal 3 · Arrivals hall (landside), after exiting baggage claim · Arrivals', 0],
        ['Terminal 2 · Landside (before security) · Departures & Arrivals', 1],
    ])('keeps only what a departing traveller can use: %s', async (location, kept) => {
        expect(await answered(experience({ location }))).toHaveLength(kept);
    });

    it.each([
        ['Terminal 1 · Airside (after security) · International Departures', 'international'],
        ['Domestic - Concourse A · Airside (after security) · Domestic Departures', 'domestic'],
        ['Terminal 5 · After the security checkpoint · Departures', null],
        ['Terminal 2 · Airside · Domestic & International Departures', null],
        [null, null],
    ])('says whose flights a lounge serves: %s', async (location, serves) => {
        expect((await answered(experience({ location })))[0].serves).toBe(serves);
    });

    it('keeps a location that names no terminal whole, and copes with none', async () => {
        const [whole, none] = await answered(experience({ location: 'Main building' }), experience({ slug: 'b', location: null }));
        expect(whole).toMatchObject({ terminal: null, location: 'Main building' });
        expect(none).toMatchObject({ terminal: null, location: null });
    });

    it("takes the cheapest adult price, never a child's, and none in another currency", async () => {
        const price = (amount: number, audience: string, currency = 'USD') => ({ amount, audience, currency, durationMinutes: 180 });
        const [adult, foreign, unpriced] = await answered(
            experience({ slug: 'a', fromPrice: [price(15, 'CHILD'), price(45, 'ADULT'), price(40, 'ADULT')] }),
            experience({ slug: 'b', fromPrice: [price(41, 'ALL', 'SGD')] }),
            experience({ slug: 'c', fromPrice: [] }),
        );
        expect(adult.price).toEqual({ amount: 40, currency: 'USD' });
        expect(foreign.price).toBeNull();
        expect(unpriced.price).toBeNull();
    });

    it('drops an entry it cannot read, says which fields, and keeps the others', async () => {
        const kept = await answered(experience({ url: undefined }), experience({ slug: 'b' }));
        expect(kept.map(l => l.id)).toEqual(['b']);
        expect(log.warn).toHaveBeenCalledWith('[lounges] LoungePair sent an entry we cannot read', { airport: 'MNL', fields: ['url'] });
    });

    it('fails on an answer that is no list of lounges, so the service keeps nothing', async () => {
        answerAirports(json({ message: 'maintenance' }));
        await expect(provider.airportLounges('MNL', signal)).rejects.toThrow();
    });
});
```

- [ ] **Step 2: Run it to see it fail**

Run: `npx vitest run src/__tests__/lounges.loungepair.test.ts`
Expected: FAIL with `Cannot find package '@/lib/lounges/loungepair'`.

- [ ] **Step 3: Write the provider**

Create `src/lib/lounges/loungepair.ts`:

```ts
import { z } from 'zod';
import { logger } from '@/lib/logger';
import type { FlightKind, Lounge, LoungeProvider } from '@/lib/lounges/types';

/**
 * LoungePair's Airport Discovery API (LOUNGE_PROVIDER=loungepair): what it sells at one airport,
 * mapped onto our `Lounge`. Server to server only: the client secret never leaves this process,
 * and neither it nor a token is ever logged.
 *
 *   POST /auth/token   client credentials for a one-hour bearer token
 *   GET  /at/{IATA}    { iata, name, city, country, lounges: Experience[] }; [] when it sells none
 *
 * Asked in USD: left to itself it prices each lounge in the lounge's own currency, and one airport
 * then mixes several (Singapore: SGD and USD), which cannot be sorted. app-v2 converts for display.
 *
 * Its terms (loungepair.com/api-terms) shape the rest: an answer may be kept 15 minutes
 * (lounges.service.ts), limits are not worked around (PAUSE_MS), and codes are not guessed at (the
 * service only asks for airports on our own list).
 */
export const LOUNGEPAIR_API = 'https://www.loungepair.com/api/v1';
const SCOPE = 'airports:read';
const CURRENCY = 'USD';
const TOKEN_TIMEOUT_MS = 4_000;
/** A token is replaced this long before it runs out, so none expires on its way there. */
const TOKEN_MARGIN_MS = 60_000;
/** How long nothing is asked after a refusal (401, 403 or 429) that does not say how long. */
export const PAUSE_MS = 60_000;

const Token = z.object({ access_token: z.string().min(1), expires_in: z.number().positive() });

const Airport = z.object({ lounges: z.array(z.unknown()) });

/** One thing LoungePair sells at an airport. Only what we use; the rest is ignored. */
const Experience = z.object({
    slug: z.string(),
    name: z.string(),
    /** LOUNGE, DINING, SPA, SLEEP, ACTIVITY. */
    type: z.string(),
    /** "Terminal 1 · Airside (after security) · International Departures": place, access, traffic. */
    location: z.string().nullish(),
    image: z.string().nullish(),
    /** One entry per audience: ALL, or ADULT with children priced apart. */
    fromPrice: z.array(z.object({ amount: z.number(), currency: z.string(), audience: z.string() })).nullish(),
    url: z.string(),
});
type Experience = z.infer<typeof Experience>;

export class LoungePairProvider implements LoungeProvider {
    readonly partner = 'loungepair' as const;
    readonly mode = 'live' as const;

    private token: { value: string; expiresAt: number } | null = null;
    private tokenOnItsWay: Promise<string> | null = null;
    private pausedUntil = 0;

    constructor(private readonly credentials: { clientId: string; clientSecret: string }) {}

    async airportLounges(airport: string, signal: AbortSignal): Promise<Lounge[]> {
        if (Date.now() < this.pausedUntil) throw new Error('LoungePair refused us a moment ago; not asking yet');

        let token = await this.accessToken();
        let res = await this.ask(airport, token, signal);
        if (res.status === 401) {
            // The token was withdrawn before its hour was up: one more try, with a new one.
            if (this.token?.value === token) this.token = null;
            token = await this.accessToken();
            res = await this.ask(airport, token, signal);
        }
        if (!res.ok) this.refused(`/at/${airport}`, res);

        const { lounges } = Airport.parse(await res.json());
        return lounges.flatMap(raw => {
            const parsed = Experience.safeParse(raw);
            if (!parsed.success) {
                logger.warn('[lounges] LoungePair sent an entry we cannot read', {
                    airport, fields: parsed.error.issues.map(i => i.path.join('.')),
                });
                return [];
            }
            const lounge = toLounge(parsed.data);
            return lounge ? [lounge] : [];
        });
    }

    private ask(airport: string, token: string, signal: AbortSignal): Promise<Response> {
        return fetch(`${LOUNGEPAIR_API}/at/${airport}?currency=${CURRENCY}`, {
            headers: { Accept: 'application/json', Authorization: `Bearer ${token}` },
            signal,
        });
    }

    /** The bearer token, kept until just before it runs out; airports asked at once share one call. */
    private accessToken(): Promise<string> {
        if (this.token && Date.now() < this.token.expiresAt - TOKEN_MARGIN_MS) return Promise.resolve(this.token.value);
        this.tokenOnItsWay ??= this.newToken().finally(() => { this.tokenOnItsWay = null; });
        return this.tokenOnItsWay;
    }

    private async newToken(): Promise<string> {
        const res = await fetch(`${LOUNGEPAIR_API}/auth/token`, {
            method: 'POST',
            headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
            body: JSON.stringify({
                client_id: this.credentials.clientId,
                client_secret: this.credentials.clientSecret,
                grant_type: 'client_credentials',
                scope: SCOPE,
            }),
            // Its own deadline, not the caller's: several airports may be waiting for this one.
            signal: AbortSignal.timeout(TOKEN_TIMEOUT_MS),
        });
        if (!res.ok) this.refused('/auth/token', res);
        const { access_token, expires_in } = Token.parse(await res.json());
        this.token = { value: access_token, expiresAt: Date.now() + expires_in * 1000 };
        return access_token;
    }

    /** Refused credentials or a spent rate limit: ask nothing for a while, then fail as any error does. */
    private refused(what: string, res: Response): never {
        if ([401, 403, 429].includes(res.status)) {
            const seconds = Number(res.headers.get('retry-after'));
            this.pausedUntil = Date.now() + (seconds > 0 ? seconds * 1000 : PAUSE_MS);
        }
        throw new Error(`LoungePair ${what} answered ${res.status}`);
    }
}

/** A lounge a departing traveller can use, as ours; null for anything else LoungePair sells there. */
function toLounge(raw: Experience): Lounge | null {
    if (raw.type !== 'LOUNGE') return null;
    const parts = (raw.location ?? '').split(' · ').map(p => p.trim()).filter(Boolean);
    const traffic = parts[parts.length - 1] ?? '';
    // Past baggage claim: nobody flying out of the airport can get to it.
    if (/\barrivals?\b/i.test(traffic) && !/\bdepartures?\b/i.test(traffic)) return null;
    return {
        id: raw.slug,
        name: raw.name,
        terminal: parts.length > 1 ? parts[0] : null,
        location: (parts.length > 1 ? parts.slice(1) : parts).join(' · ') || null,
        image: raw.image ?? null,
        price: adultPrice(raw),
        serves: servesOnly(traffic),
        url: raw.url,
    };
}

/** "International Departures" and "Domestic Departures" are one kind only; "Departures" is either. */
function servesOnly(traffic: string): FlightKind | null {
    const international = /\binternational\b/i.test(traffic);
    const domestic = /\bdomestic\b/i.test(traffic);
    if (international === domestic) return null;
    return international ? 'international' : 'domestic';
}

/** The cheapest pass an adult can buy, in the currency asked for. */
function adultPrice(raw: Experience): Lounge['price'] {
    const amounts = (raw.fromPrice ?? [])
        .filter(p => (p.audience === 'ALL' || p.audience === 'ADULT') && p.currency === CURRENCY)
        .map(p => p.amount);
    return amounts.length > 0 ? { amount: Math.min(...amounts), currency: CURRENCY } : null;
}
```

- [ ] **Step 4: Run the test to see it pass**

Run: `npx vitest run src/__tests__/lounges.loungepair.test.ts` and `npm run type-check`
Expected: PASS, 26 tests; no type errors.

- [ ] **Step 5: Commit**

```bash
git add src/lib/lounges/loungepair.ts src/__tests__/lounges.loungepair.test.ts
git commit -m "feat(lounges): LoungePair's Airport Discovery API as a lounge provider" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: api — `LOUNGE_PROVIDER=loungepair`

**Repo:** api

**Files:**
- Modify: `src/config.ts`, `.env.example`, `src/lib/lounges/provider.ts`
- Test: `src/__tests__/lounges.provider.test.ts`

- [ ] **Step 1: Write the failing test**

`src/__tests__/lounges.provider.test.ts`:

```diff
@@ -2,20 +2,25 @@ import { describe, it, expect, vi, beforeEach } from 'vitest';
 
 const cfg = vi.hoisted(() => ({
     NODE_ENV: 'development' as string,
-    LOUNGE_PROVIDER: 'off' as 'off' | 'mock',
+    LOUNGE_PROVIDER: 'off' as 'off' | 'loungepair' | 'mock',
+    LOUNGEPAIR_CLIENT_ID: undefined as string | undefined,
+    LOUNGEPAIR_CLIENT_SECRET: undefined as string | undefined,
 }));
 vi.mock('@/config', () => ({ config: cfg }));
 const log = vi.hoisted(() => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn() }));
 vi.mock('@/lib/logger', () => ({ logger: log }));
 
-import { loungeProvider, resetLoungeProviderWarnings } from '@/lib/lounges/provider';
+import { loungeProvider, resetLoungeProvider } from '@/lib/lounges/provider';
+import { LoungePairProvider } from '@/lib/lounges/loungepair';
 import { MockLoungeProvider } from '@/lib/lounges/mock';
 import { safeLounges } from '@/lib/lounges/normalize';
 
 beforeEach(() => {
-    Object.assign(cfg, { NODE_ENV: 'development', LOUNGE_PROVIDER: 'off' });
+    Object.assign(cfg, {
+        NODE_ENV: 'development', LOUNGE_PROVIDER: 'off', LOUNGEPAIR_CLIENT_ID: undefined, LOUNGEPAIR_CLIENT_SECRET: undefined,
+    });
     log.warn.mockReset();
-    resetLoungeProviderWarnings();
+    resetLoungeProvider();
 });
 
 describe('loungeProvider', () => {
@@ -40,6 +45,28 @@ describe('loungeProvider', () => {
     });
 });
 
+describe("LoungePair's provider", () => {
+    it('is the same one every time, so its token is kept between searches', () => {
+        Object.assign(cfg, { LOUNGE_PROVIDER: 'loungepair', LOUNGEPAIR_CLIENT_ID: 'id', LOUNGEPAIR_CLIENT_SECRET: 'secret' });
+        const provider = loungeProvider();
+        expect(provider).toBeInstanceOf(LoungePairProvider);
+        expect(provider).toMatchObject({ partner: 'loungepair', mode: 'live' });
+        expect(loungeProvider()).toBe(provider);
+        expect(log.warn).not.toHaveBeenCalled();
+    });
+
+    it.each([
+        ['client ID', { LOUNGEPAIR_CLIENT_SECRET: 'secret' }],
+        ['client secret', { LOUNGEPAIR_CLIENT_ID: 'id' }],
+    ])('is none without the %s, and says so once', (_label, credentials) => {
+        Object.assign(cfg, { LOUNGE_PROVIDER: 'loungepair', ...credentials });
+        expect(loungeProvider()).toBeNull();
+        expect(loungeProvider()).toBeNull();
+        expect(log.warn).toHaveBeenCalledTimes(1);
+        expect(log.warn).toHaveBeenCalledWith(expect.stringContaining('LOUNGEPAIR_CLIENT_ID and LOUNGEPAIR_CLIENT_SECRET'));
+    });
+});
+
 describe('the made-up lounges', () => {
     const mock = new MockLoungeProvider();
     const signal = new AbortController().signal;
```

- [ ] **Step 2: Run it to see it fail**

Run: `npx vitest run src/__tests__/lounges.provider.test.ts`
Expected: FAIL, all 10 tests, with `resetLoungeProvider is not a function`.

- [ ] **Step 3: Add the choice and its credentials**

`src/config.ts`:

```diff
@@ -56,10 +56,14 @@ const schema = z.object({
     // not built yet (lib/referrals/aviasales.ts).
     AVIASALES_MODE: z.enum(['data', 'search']).default('data'),
     // Where the "Airport lounges" under the flight results come from (/api/v2/referrals/lounges,
-    // lib/lounges): `off`, none (the app then shows no section), or `mock`, made up
-    // (lib/lounges/mock.ts). `loungepair` is added once LoungePair's Airport Discovery API is
-    // documented. `off` rather than empty: an empty value is not one of the choices.
-    LOUNGE_PROVIDER: z.enum(['off', 'mock']).default('off'),
+    // lib/lounges): `off`, none (the app then shows no section); `loungepair`, LoungePair's Airport
+    // Discovery API (lib/lounges/loungepair.ts); or `mock`, made up (lib/lounges/mock.ts). `off`
+    // rather than empty: an empty value is not one of the choices.
+    LOUNGE_PROVIDER: z.enum(['off', 'loungepair', 'mock']).default('off'),
+    // For LOUNGE_PROVIDER=loungepair, from loungepair.com → account menu → API Access. The secret is a
+    // credential: servers only, never in app code. With either unset there are no lounges.
+    LOUNGEPAIR_CLIENT_ID: z.string().optional(),
+    LOUNGEPAIR_CLIENT_SECRET: z.string().optional(),
     GOOGLE_PLACES_API_KEY: z.string().optional(),
     GOOGLE_CLIENT_ID: z.string().optional(),
     GOOGLE_CLIENT_SECRET: z.string().optional(),
```

`.env.example`:

```diff
@@ -84,9 +84,14 @@ TRAVELPAYOUTS_MARKER=
 TRAVELPAYOUTS_TRS=
 
 # ── Airport lounges (LoungePair, under the flight results) ───────────
-# off | mock. `mock` serves made-up lounges (lib/lounges/mock.ts) and calls no one. `off`: none,
-# and the app shows no section. `loungepair` comes with LoungePair's Airport Discovery API.
+# off | loungepair | mock. `loungepair` asks LoungePair's Airport Discovery API with the credentials
+# below. `mock` serves made-up lounges (lib/lounges/mock.ts) and calls no one. `off`: none, and the
+# app shows no section.
 LOUNGE_PROVIDER=off
+# From loungepair.com → account menu → API Access. The secret is shown to servers only: never put it
+# in app code, a commit, an email or a chat. If it leaks, tell support@loungepair.com at once.
+LOUNGEPAIR_CLIENT_ID=
+LOUNGEPAIR_CLIENT_SECRET=
 
 # ── External APIs ────────────────────────────────────────────────────
 GOOGLE_PLACES_API_KEY=
```

Replace the whole of `src/lib/lounges/provider.ts` with:

```ts
import { config } from '@/config';
import { logger } from '@/lib/logger';
import { LoungePairProvider } from '@/lib/lounges/loungepair';
import { MockLoungeProvider } from '@/lib/lounges/mock';
import type { LoungeProvider } from '@/lib/lounges/types';

/** One for the life of the process: it holds LoungePair's token between searches. */
let loungePair: LoungePairProvider | null = null;
let warned = false;

function warnOnce(message: string): void {
    if (warned) return;
    warned = true;
    logger.warn(message);
}

/**
 * The provider LOUNGE_PROVIDER names, or null: `off` (the default), and `loungepair` without both
 * of its credentials, answer every airport with no lounges, and the app shows no section.
 */
export function loungeProvider(): LoungeProvider | null {
    if (config.LOUNGE_PROVIDER === 'mock') {
        if (config.NODE_ENV === 'production') {
            warnOnce('[lounges] LOUNGE_PROVIDER=mock in production: the airport lounges are made up');
        }
        return new MockLoungeProvider();
    }
    if (config.LOUNGE_PROVIDER === 'loungepair') {
        const { LOUNGEPAIR_CLIENT_ID: clientId, LOUNGEPAIR_CLIENT_SECRET: clientSecret } = config;
        if (!clientId || !clientSecret) {
            warnOnce('[lounges] LOUNGE_PROVIDER=loungepair without LOUNGEPAIR_CLIENT_ID and LOUNGEPAIR_CLIENT_SECRET: no lounges are shown');
            return null;
        }
        loungePair ??= new LoungePairProvider({ clientId, clientSecret });
        return loungePair;
    }
    return null;
}

/** For tests. */
export function resetLoungeProvider(): void {
    loungePair = null;
    warned = false;
}
```

- [ ] **Step 4: Run the tests to see them pass**

Run: `npx vitest run src/__tests__/lounges.provider.test.ts src/__tests__/config.hotelProvider.test.ts` and `npm run type-check`
Expected: PASS, 19 tests; no type errors.

- [ ] **Step 5: Commit**

```bash
git add src/config.ts .env.example src/lib/lounges/provider.ts src/__tests__/lounges.provider.test.ts
git commit -m "feat(lounges): LOUNGE_PROVIDER=loungepair, with its credentials" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4: api — ten minutes, listed airports only, and lounges the trip can reach

**Repo:** api

**Files:**
- Modify: `src/services/lounges.service.ts`, `src/routes/referrals.route.ts`
- Test: `src/__tests__/lounges.service.test.ts`, `src/__tests__/referrals.route.test.ts`

- [ ] **Step 1: Write the failing tests**

`src/__tests__/lounges.service.test.ts`:

```diff
@@ -63,9 +63,36 @@ describe('airportLounges', () => {
         });
     });
 
-    it('names no city for an airport not on our list', async () => {
-        providerMock.current = provider();
-        expect((await airportLounges(search(['ZZZ']))).airports[0].city).toBeNull();
+    it('never asks about an airport not on our list: codes are not guessed at with our token', async () => {
+        const p = provider();
+        providerMock.current = p;
+        expect((await airportLounges(search(['ZZZ', 'MNL']))).airports.map(a => [a.airport, a.city, a.lounges.length]))
+            .toEqual([['ZZZ', null, 0], ['MNL', 'Manila', 2]]);
+        expect(p.airportLounges).toHaveBeenCalledTimes(1);
+        expect(p.airportLounges).toHaveBeenCalledWith('MNL', expect.any(AbortSignal));
+    });
+
+    it.each([
+        ['an international trip', { origin: 'MNL', destination: 'ICN' }, ['either', 'abroad']],
+        ['a domestic trip', { origin: 'MNL', destination: 'CEB' }, ['either', 'home']],
+        ['a trip to an airport not on our list', { origin: 'MNL', destination: 'ZZZ' }, ['either', 'home', 'abroad']],
+        ['a trip not said', undefined, ['either', 'home', 'abroad']],
+    ])('leaves out the lounges %s cannot reach', async (_label, route, kept) => {
+        providerMock.current = provider({
+            airportLounges: vi.fn(async () => [
+                lounge('MNL', 'either', 10),
+                { ...lounge('MNL', 'home', 20), serves: 'domestic' as const },
+                { ...lounge('MNL', 'abroad', 30), serves: 'international' as const },
+            ]),
+        });
+        const answer = await airportLounges(LoungeSearch.parse({ airports: ['MNL'], route }));
+        expect(answer.airports[0].lounges.map(l => l.id)).toEqual(kept);
+        // Kept whole: the next traveller's trip may be the other kind.
+        expect(cache.store.get('lounges:v1:loungepair:live:MNL')).toHaveLength(3);
+    });
+
+    it("keeps an answer ten minutes: with the browser's four, inside the 15 LoungePair allows", () => {
+        expect(CACHE_TTL_SECONDS).toBe(600);
     });
 
     it("cleans the provider's lounges: one that opens elsewhere never reaches the page", async () => {
```

`src/__tests__/referrals.route.test.ts` (these two pass already: Task 1 gave the body its `route`, and they hold it there):

```diff
@@ -127,11 +127,19 @@ describe('POST /referrals/lounges', () => {
         expect(airportLounges).toHaveBeenCalledWith({ airports: ['MNL', 'ICN'] });
     });
 
+    it("passes on the trip's two ends", async () => {
+        airportLounges.mockResolvedValue({ airports: [], partner: 'loungepair', mode: 'live' });
+        const res = await postLounges({ airports: ['MNL'], route: { origin: 'mnl', destination: 'icn' } });
+        expect(res.status).toBe(200);
+        expect(airportLounges).toHaveBeenCalledWith({ airports: ['MNL'], route: { origin: 'MNL', destination: 'ICN' } });
+    });
+
     it.each([
         ['no airports', { airports: [] }],
         ['five airports', { airports: ['MNL', 'ICN', 'NRT', 'KIX', 'SIN'] }],
         ['a city name', { airports: ['Manila'] }],
         ['no body to speak of', {}],
+        ['a trip with one end', { airports: ['MNL'], route: { origin: 'MNL' } }],
     ])('refuses %s with 422 and asks no provider', async (_label, body) => {
         const res = await postLounges(body);
         expect(res.status).toBe(422);
```

- [ ] **Step 2: Run them to see the service's fail**

Run: `npx vitest run src/__tests__/lounges.service.test.ts src/__tests__/referrals.route.test.ts`
Expected: FAIL, 4 tests, all in `lounges.service.test.ts`: ten minutes, the domestic trip, the international trip, and the airport not on our list.

- [ ] **Step 3: Change the service, and document the body**

`src/services/lounges.service.ts`:

```diff
@@ -2,12 +2,17 @@ import { getAirportByCode } from '@/lib/airports';
 import { logger } from '@/lib/logger';
 import { loungePairAirportUrl, safeLounges } from '@/lib/lounges/normalize';
 import { loungeProvider } from '@/lib/lounges/provider';
-import type { AirportLounges, Lounge, LoungeProvider, LoungeSearch, LoungesAnswer } from '@/lib/lounges/types';
+import type { AirportLounges, FlightKind, Lounge, LoungeProvider, LoungeSearch, LoungesAnswer } from '@/lib/lounges/types';
 import { cacheGetJson, cacheSetJson } from '@/lib/referrals/cache';
 
 /**
  * The "Airport lounges" under the flight results (POST /api/v2/referrals/lounges): for each
- * airport the trip leaves from, the provider's lounges, cleaned (safeLounges), cheapest first.
+ * airport the trip leaves from, the provider's lounges, cleaned (safeLounges), cheapest first, and
+ * without those only the other kind of flight can reach: a lounge past domestic security is no use
+ * on the way abroad, and LoungePair pays only for a pass that gets used.
+ *
+ * Only airports on our own list (lib/airports.ts) are asked about. This route is public, and
+ * LoungePair's terms forbid finding airports by guessing codes, whoever does it with our token.
  *
  * One airport at a time, each kept CACHE_TTL_SECONDS (an empty answer too: an airport with no
  * lounges is not asked about again for a while), and the same airport asked twice at once makes
@@ -15,8 +20,11 @@ import { cacheGetJson, cacheSetJson } from '@/lib/referrals/cache';
  * (logged, not kept); the other airports still answer, and the page never waits on it.
  */
 export const TIMEOUT_MS = 5_000;
-/** Lounges open and close rarely; their "from" prices move slowly. */
-export const CACHE_TTL_SECONDS = 6 * 60 * 60;
+/**
+ * LoungePair lets an answer be kept, and its prices and photos shown, for 15 minutes in all. Ten
+ * here, and four in the traveller's browser (app-v2, useLounges.ts): change both together.
+ */
+export const CACHE_TTL_SECONDS = 10 * 60;
 
 const NONE: LoungesAnswer = { airports: [], partner: null, mode: null };
 const inFlight = new Map<string, Promise<Lounge[]>>();
@@ -24,15 +32,28 @@ const inFlight = new Map<string, Promise<Lounge[]>>();
 export async function airportLounges(search: LoungeSearch): Promise<LoungesAnswer> {
     const provider = loungeProvider();
     if (!provider) return NONE;
-    const airports = await Promise.all(search.airports.map(async (airport): Promise<AirportLounges> => ({
-        airport,
-        city: getAirportByCode(airport)?.city ?? null,
-        airportUrl: loungePairAirportUrl(airport),
-        lounges: await loungesAt(provider, airport),
-    })));
+    const flight = flightKind(search.route);
+    const airports = await Promise.all(search.airports.map(async (airport): Promise<AirportLounges> => {
+        const listed = getAirportByCode(airport);
+        const lounges = listed ? await loungesAt(provider, airport) : [];
+        return {
+            airport,
+            city: listed?.city ?? null,
+            airportUrl: loungePairAirportUrl(airport),
+            lounges: lounges.filter(l => !flight || !l.serves || l.serves === flight),
+        };
+    }));
     return { airports, partner: provider.partner, mode: provider.mode };
 }
 
+/** Domestic or international, by the countries of the trip's two ends; null when either is not known. */
+function flightKind(route: LoungeSearch['route']): FlightKind | null {
+    const from = route && getAirportByCode(route.origin)?.countryCode;
+    const to = route && getAirportByCode(route.destination)?.countryCode;
+    if (!from || !to) return null;
+    return from === to ? 'domestic' : 'international';
+}
+
 async function loungesAt(provider: LoungeProvider, airport: string): Promise<Lounge[]> {
     // Made-up lounges are not worth keeping: a change to the mock should show on the next search.
     const key = provider.mode === 'mock' ? null : `lounges:v1:${provider.partner}:${provider.mode}:${airport}`;
```

`src/routes/referrals.route.ts`:

```diff
@@ -51,10 +51,12 @@ router.post('/link', referralsRateLimit, async (req: Request, res: Response, nex
 
 /**
  * POST /api/v2/referrals/lounges — the "Airport lounges" section under the flight search results.
- * The body is `{ airports }`, the IATA codes the trip leaves from (1 to 4); the answer is
- * `{ airports, partner, mode }`, one entry per airport in the order asked, each with its lounges
- * cheapest first. Links carry no tag: the app adds its brand's as the visitor leaves. A provider
- * that fails or is not configured answers 200 with no lounges: the page hides the section.
+ * The body is `{ airports, route? }`: the IATA codes the trip leaves from (1 to 4), and its two ends,
+ * `{ origin, destination }`, which leave out the lounges the other kind of flight, domestic or
+ * international, is for. The answer is `{ airports, partner, mode }`, one entry per airport in the
+ * order asked, each with its lounges cheapest first. Links carry no tag: the app adds its brand's as
+ * the visitor leaves. A provider that fails or is not configured answers 200 with no lounges: the
+ * page hides the section.
  */
 router.post('/lounges', referralsRateLimit, async (req: Request, res: Response, next: NextFunction) => {
     try {
```

- [ ] **Step 4: Run the tests to see them pass**

Run: `npx vitest run src/__tests__/lounges. src/__tests__/referrals.` and `npm run type-check`
Expected: PASS, 172 tests in 11 files; no type errors.

- [ ] **Step 5: Commit**

```bash
git add src/services/lounges.service.ts src/routes/referrals.route.ts src/__tests__/lounges.service.test.ts src/__tests__/referrals.route.test.ts
git commit -m "feat(lounges): keep an answer ten minutes, and only lounges the trip can reach" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 5: api — the deploy passes the credentials on

**Repo:** api

**Files:**
- Modify: `.github/workflows/deploy-dev.yml` (production deploys through it too: `deploy-prod.yml` calls it with `secrets: inherit`)

A variable a deploy does not list never reaches the server, so without this `LOUNGE_PROVIDER=loungepair` would do nothing there.

- [ ] **Step 1: Add the three values**

```diff
@@ -371,6 +371,12 @@ jobs:
           TRAVELPAYOUTS_TRS: ${{ secrets.TRAVELPAYOUTS_TRS || vars.TRAVELPAYOUTS_TRS }}
           REFERRAL_PROVIDER: ${{ vars.REFERRAL_PROVIDER }}
           AVIASALES_MODE: ${{ vars.AVIASALES_MODE }}
+          # The "Airport lounges" under the flight results (POST /api/v2/referrals/lounges). LOUNGE_PROVIDER
+          # is `loungepair` to show them; unset, it falls back to off. LoungePair's terms keep the client
+          # secret on servers and out of anything shared, so it is read from secrets only, never vars.
+          LOUNGE_PROVIDER: ${{ vars.LOUNGE_PROVIDER }}
+          LOUNGEPAIR_CLIENT_ID: ${{ secrets.LOUNGEPAIR_CLIENT_ID || vars.LOUNGEPAIR_CLIENT_ID }}
+          LOUNGEPAIR_CLIENT_SECRET: ${{ secrets.LOUNGEPAIR_CLIENT_SECRET }}
         run: |
           set -euo pipefail
           umask 077
@@ -485,6 +491,11 @@ jobs:
           add REFERRAL_PROVIDER                "${REFERRAL_PROVIDER:-}"
           add AVIASALES_MODE                   "${AVIASALES_MODE:-}"
 
+          # Airport lounges (see the env block above).
+          add LOUNGE_PROVIDER                  "${LOUNGE_PROVIDER:-}"
+          add LOUNGEPAIR_CLIENT_ID             "${LOUNGEPAIR_CLIENT_ID:-}"
+          add LOUNGEPAIR_CLIENT_SECRET         "${LOUNGEPAIR_CLIENT_SECRET:-}"
+
           aws ssm put-parameter \
             --name "${{ steps.cfg.outputs.env_param }}" \
             --type SecureString --overwrite \
```

- [ ] **Step 2: Check that each is both read and written**

Run: `grep -nE "LOUNGE_PROVIDER|LOUNGEPAIR_CLIENT" .github/workflows/deploy-dev.yml`
Expected: three lines in the `env:` block, three `add` lines, and the comment. `LOUNGEPAIR_CLIENT_SECRET` reads `secrets.` only, with no `|| vars.`.

- [ ] **Step 3: Commit**

```bash
git add .github/workflows/deploy-dev.yml
git commit -m "ci(lounges): pass LoungePair's provider and credentials to the server" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 6: app — send the trip's two ends, and show nothing older than 15 minutes

**Repo:** app

**Files:**
- Modify: `src/features/referrals/api/lounges.api.ts`, `src/features/referrals/hooks/useLounges.ts`, `src/features/referrals/components/airport-lounges.tsx`
- Test: `src/features/referrals/__tests__/useLounges.test.tsx`, `src/features/referrals/__tests__/airport-lounges.test.tsx`

- [ ] **Step 1: Write the failing tests**

`src/features/referrals/__tests__/useLounges.test.tsx`:

```diff
@@ -1,6 +1,6 @@
 import React from 'react';
 import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
-import { renderHook, waitFor } from '@testing-library/react';
+import { act, renderHook, waitFor } from '@testing-library/react';
 import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
 import { airport, answer } from './lounge-fixtures';
 
@@ -14,14 +14,15 @@ vi.mock('@/shared/lib/http', () => ({ http: { get: vi.fn(), post: api.post, dele
 const visible = vi.hoisted(() => ({ value: true }));
 vi.mock('@/shared/lib/features', () => ({ loungesVisible: () => visible.value }));
 
-import { useLounges } from '../hooks/useLounges';
+import { KEEP_MS, useLounges } from '../hooks/useLounges';
 import type { LoungeAirport } from '../lib/loungepair';
 
 const ROUND_TRIP: LoungeAirport[] = [{ code: 'MNL', leg: 'outbound' }, { code: 'ICN', leg: 'return' }];
+const ROUTE = { origin: 'MNL', destination: 'ICN' };
 
 function renderLounges(airports: LoungeAirport[]) {
     const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
-    return renderHook(() => useLounges(airports), {
+    return renderHook(() => useLounges(airports, ROUTE), {
         wrapper: ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
     });
 }
@@ -32,7 +33,10 @@ beforeEach(() => {
     visible.value = true;
     warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
 });
-afterEach(() => warn.mockRestore());
+afterEach(() => {
+    warn.mockRestore();
+    vi.useRealTimers();
+});
 
 describe('useLounges', () => {
     it("asks api-v2 once for the trip's airports, and answers those with lounges, in trip order, with their leg", async () => {
@@ -42,7 +46,9 @@ describe('useLounges', () => {
 
         await waitFor(() => expect(result.current.status).toBe('ready'));
         expect(api.post).toHaveBeenCalledTimes(1);
-        expect(api.post).toHaveBeenCalledWith('/referrals/lounges', { airports: ['MNL', 'ICN'] }, expect.objectContaining({ signal: expect.any(AbortSignal) }));
+        expect(api.post).toHaveBeenCalledWith(
+            '/referrals/lounges', { airports: ['MNL', 'ICN'], route: ROUTE }, expect.objectContaining({ signal: expect.any(AbortSignal) }),
+        );
         expect(result.current).toEqual({ status: 'ready', groups: [{ ...airport('MNL', 'Manila', 2), leg: 'outbound' }] });
     });
 
@@ -59,6 +65,24 @@ describe('useLounges', () => {
         expect(warn).toHaveBeenCalledWith('[lounges] airport lounges unavailable', expect.any(Error));
     });
 
+    it("asks again before a price is older than LoungePair allows, and hides the section when it cannot", async () => {
+        // api-v2 keeps an answer ten minutes; LoungePair allows 15 in all.
+        expect(10 * 60_000 + KEEP_MS).toBeLessThan(15 * 60_000);
+
+        vi.useFakeTimers({ shouldAdvanceTime: true });
+        api.post.mockResolvedValue(answer(airport('MNL', 'Manila', 1), airport('ICN', 'Seoul', 0)));
+        const { result } = renderLounges(ROUND_TRIP);
+        await waitFor(() => expect(result.current.status).toBe('ready'));
+
+        await act(() => vi.advanceTimersByTimeAsync(KEEP_MS));
+        expect(api.post).toHaveBeenCalledTimes(2);
+        expect(result.current.status).toBe('ready');
+
+        api.post.mockRejectedValue(new Error('offline'));
+        await act(() => vi.advanceTimersByTimeAsync(KEEP_MS));
+        await waitFor(() => expect(result.current).toEqual({ status: 'hidden' }));
+    });
+
     it('asks nothing without airports', () => {
         const { result } = renderLounges([]);
         expect(result.current).toEqual({ status: 'hidden' });
```

`src/features/referrals/__tests__/airport-lounges.test.tsx`:

```diff
@@ -43,11 +43,13 @@ beforeEach(() => {
 afterEach(() => warn.mockRestore());
 
 describe('the Airport lounges section', () => {
-    it('asks api-v2 for the airports the trip leaves from', async () => {
+    it('asks api-v2 for the airports the trip leaves from, saying where it goes', async () => {
         api.post.mockResolvedValue(answer(airport('MNL', 'Manila', 2)));
         renderWithIntl(<AirportLounges query={ROUND_TRIP} />);
         await screen.findByRole('region', { name: 'Airport lounges' });
-        expect(api.post).toHaveBeenCalledWith('/referrals/lounges', { airports: ['MNL', 'ICN'] }, expect.anything());
+        expect(api.post).toHaveBeenCalledWith(
+            '/referrals/lounges', { airports: ['MNL', 'ICN'], route: { origin: 'MNL', destination: 'ICN' } }, expect.anything(),
+        );
     });
 
     it('groups the lounges by airport, in trip order, saying which way the traveller is flying', async () => {
```

- [ ] **Step 2: Run them to see them fail**

Run: `npx vitest run src/features/referrals/__tests__/useLounges.test.tsx src/features/referrals/__tests__/airport-lounges.test.tsx`
Expected: FAIL, 3 tests: the two that check the request's body, and `asks again before a price is older than LoungePair allows, and hides the section when it cannot` (`KEEP_MS` does not exist yet).

- [ ] **Step 3: Change the request, the hook and its caller**

`src/features/referrals/api/lounges.api.ts`:

```diff
@@ -31,7 +31,13 @@ export interface LoungesResponse {
     mode: 'live' | 'mock' | null;
 }
 
+/** The trip's two ends: with them api-v2 leaves out lounges only the other kind of flight can reach. */
+export interface LoungeRoute {
+    origin: string;
+    destination: string;
+}
+
 /** The lounges at the airports a trip leaves from. LoungePair's credentials stay on the server. */
-export function fetchLounges(airports: string[], signal?: AbortSignal): Promise<LoungesResponse> {
-    return http.post<LoungesResponse>('/referrals/lounges', { airports }, { signal });
+export function fetchLounges(airports: string[], route: LoungeRoute | null, signal?: AbortSignal): Promise<LoungesResponse> {
+    return http.post<LoungesResponse>('/referrals/lounges', route ? { airports, route } : { airports }, { signal });
 }
```

`src/features/referrals/hooks/useLounges.ts`:

```diff
@@ -2,12 +2,19 @@
 
 import { useQuery } from '@tanstack/react-query';
 import { loungesVisible } from '@/shared/lib/features';
-import { fetchLounges, type AirportLounges } from '../api/lounges.api';
+import { fetchLounges, type AirportLounges, type LoungeRoute } from '../api/lounges.api';
 import type { LoungeAirport, LoungeLeg } from '../lib/loungepair';
 
 /** Past this the section gives up: api-v2 gives LoungePair 5 seconds, and the rest is the trip. */
 export const CLIENT_TIMEOUT_MS = 10_000;
 
+/**
+ * How long an answer is shown before it is asked for again. LoungePair lets its prices and photos be
+ * kept 15 minutes in all, and api-v2 may already have had them for ten (CACHE_TTL_SECONDS,
+ * lounges.service.ts): change both together.
+ */
+export const KEEP_MS = 4 * 60_000;
+
 /** An airport with lounges, and which way the traveller leaves it. */
 export interface LoungeGroup extends AirportLounges {
     leg: LoungeLeg;
@@ -21,20 +28,21 @@ export type LoungesState =
 
 /**
  * The lounges at the airports a trip leaves from (`loungeAirports`), for the "Airport lounges"
- * section. Asked once per set of airports and kept half an hour: lounges do not change between
- * searches. A failure is logged and hides the section; it is not retried, and it is never an error
- * the traveller sees. Where lounges are not shown (`loungesVisible`) nothing is asked.
+ * section, on the trip `route` describes. Asked once per trip and again every KEEP_MS while the page
+ * is looked at (on return, when it was not), so no price on it is older than LoungePair allows. A
+ * failure is logged and hides the section, prices already shown too; it is not retried, and it is
+ * never an error the traveller sees. Where lounges are not shown (`loungesVisible`) nothing is asked.
  */
-export function useLounges(airports: LoungeAirport[]): LoungesState {
+export function useLounges(airports: LoungeAirport[], route: LoungeRoute | null): LoungesState {
     const codes = airports.map(a => a.code);
     const enabled = codes.length > 0 && loungesVisible();
     const answer = useQuery({
-        queryKey: ['lounges', codes],
+        queryKey: ['lounges', codes, route?.origin, route?.destination],
         queryFn: async () => {
             const controller = new AbortController();
             const timer = setTimeout(() => controller.abort(), CLIENT_TIMEOUT_MS);
             try {
-                return await fetchLounges(codes, controller.signal);
+                return await fetchLounges(codes, route, controller.signal);
             } catch (err) {
                 console.warn('[lounges] airport lounges unavailable', err);
                 throw err;
@@ -43,11 +51,12 @@ export function useLounges(airports: LoungeAirport[]): LoungesState {
             }
         },
         enabled,
-        staleTime: 30 * 60_000,
-        gcTime: 60 * 60_000,
-        retry: false,
-        refetchOnWindowFocus: false,
+        staleTime: KEEP_MS,
+        gcTime: KEEP_MS,
+        refetchInterval: KEEP_MS,
+        refetchOnWindowFocus: true,
         refetchOnReconnect: false,
+        retry: false,
     });
 
     if (!enabled || answer.isError) return { status: 'hidden' };
```

`src/features/referrals/components/airport-lounges.tsx`:

```diff
@@ -37,7 +37,7 @@ const PARTNER = 'loungepair' as const;
 export function AirportLounges({ query, className }: { query: ReferralFlightsQuery | null; className?: string }) {
     const t = useTranslations('flights.lounges');
     const headingId = useId();
-    const state = useLounges(loungeAirports(query));
+    const state = useLounges(loungeAirports(query), query && { origin: query.origin, destination: query.destination });
 
     if (state.status !== 'ready') return null;
 
```

- [ ] **Step 4: Run the tests to see them pass**

Run: `npx vitest run src/features/referrals/__tests__/useLounges.test.tsx src/features/referrals/__tests__/airport-lounges.test.tsx` and `npm run type-check`
Expected: PASS, 18 tests; no type errors.

- [ ] **Step 5: Commit**

```bash
git add src/features/referrals/api/lounges.api.ts src/features/referrals/hooks/useLounges.ts src/features/referrals/components/airport-lounges.tsx src/features/referrals/__tests__/useLounges.test.tsx src/features/referrals/__tests__/airport-lounges.test.tsx
git commit -m "feat(lounges): say where the trip goes, and ask again before a price is too old" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 7: app — `NEXT_PUBLIC_SHOW_LOUNGES` reaches the build

**Repo:** app

**Files:**
- Modify: `Dockerfile`, `.github/workflows/deploy-dev.yml`, `.env.example`, `src/shared/lib/features.ts`

`loungesVisible()` already reads the variable and is already tested. Next puts a `NEXT_PUBLIC_*` value into the browser's code at build time, and today neither the image build nor the workflow passes this one on, so setting it on GitHub would change nothing.

- [ ] **Step 1: Pass it on**

`Dockerfile`:

```diff
@@ -45,6 +45,9 @@ ARG NEXT_PUBLIC_STAFF_HOST
 # unset, which is production — hides it. A build arg because `golfVisible()` decides the
 # landing's stage faces and the search bar's tabs at module scope.
 ARG NEXT_PUBLIC_SHOW_GOLF
+# Airport lounges under the flight results: `true` shows them, anything else, including unset, hides
+# them. A build arg because the section runs in the browser (`loungesVisible()`), where Next inlines it.
+ARG NEXT_PUBLIC_SHOW_LOUNGES
 
 ENV NEXT_TELEMETRY_DISABLED=1
 RUN pnpm build
```

`.github/workflows/deploy-dev.yml`:

```diff
@@ -241,6 +241,9 @@ jobs:
             # the landing's stage faces and the search bar's tabs, so a runtime value would
             # arrive after the bundle was built with the default baked in.
             NEXT_PUBLIC_SHOW_GOLF=${{ vars.NEXT_PUBLIC_SHOW_GOLF }}
+            # LoungePair's airport lounges under the flight results. `true` shows them; unset hides
+            # them. api-v2 for the same environment needs LOUNGE_PROVIDER=loungepair, or there are none.
+            NEXT_PUBLIC_SHOW_LOUNGES=${{ vars.NEXT_PUBLIC_SHOW_LOUNGES }}
           tags: ${{ steps.tag.outputs.registry }}/${{ env.ECR_REPOSITORY }}:${{ steps.tag.outputs.tag }}
 
       # This project's own secrets only. Anything unset is omitted rather than
```

- [ ] **Step 2: Bring the two comments up to date** (LoungePair approved the placement on 2026-12-18)

`src/shared/lib/features.ts`:

```diff
@@ -38,9 +38,9 @@ export function golfVisible(): boolean {
 }
 
 /**
- * Airport lounges (LoungePair) under the flight search results: built, and not shown in production
- * until LoungePair has confirmed the placement, which its affiliate terms ask for before anything
- * goes live.
+ * Airport lounges (LoungePair) under the flight search results. LoungePair confirmed the placement on
+ * 2026-12-18; a deployment still says when it shows them, since it also needs an api-v2 with
+ * LOUNGE_PROVIDER=loungepair behind it.
  *
  * Read from `NEXT_PUBLIC_SHOW_LOUNGES`, by golf's rules above: `true` shows, `false` hides, and
  * unset hides on a production build (staging included) and shows in local development and tests.
```

`.env.example`:

```diff
@@ -36,7 +36,6 @@ NEXT_PUBLIC_BRAND_NAME=CheapestGo
 # Vercel: add it to the Preview environment only, never Production.
 BRAND_PREVIEW=
 
-# Airport lounges (LoungePair) under the flight results. Hidden on a production build unless
-# "true": LoungePair confirms each placement before it goes live. Local development shows them.
-# api-v2's LOUNGE_PROVIDER decides whether there are any lounges to show.
+# Airport lounges (LoungePair) under the flight results. Hidden on a production build unless "true";
+# local development shows them. api-v2's LOUNGE_PROVIDER decides whether there are any to show.
 NEXT_PUBLIC_SHOW_LOUNGES=
```

- [ ] **Step 3: Check**

Run: `grep -n "SHOW_LOUNGES" Dockerfile .github/workflows/deploy-dev.yml .env.example` and `npx vitest run src/shared/lib/__tests__/features.test.ts`
Expected: one line in each of the three files; tests PASS.

- [ ] **Step 4: Commit**

```bash
git add Dockerfile .github/workflows/deploy-dev.yml .env.example src/shared/lib/features.ts
git commit -m "ci(lounges): pass NEXT_PUBLIC_SHOW_LOUNGES to the build" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 8: app — remove the layout prototype

**Repo:** app

**Files:**
- Delete: `src/app/[locale]/flights/search/lounges-prototype.tsx`, `src/shared/components/prototype-switcher.tsx`

Both files say at the top that they are throwaway, to be deleted once the section is built. It is, and no page uses them.

- [ ] **Step 1: Make sure nothing uses them**

Run: `grep -rnE "lounges-prototype|prototype-switcher|LoungesPrototype|PrototypeSwitcher" src`
Expected: matches only inside the two files themselves. If anything else matches, stop and ask.

- [ ] **Step 2: Delete them**

```bash
git rm "src/app/[locale]/flights/search/lounges-prototype.tsx" src/shared/components/prototype-switcher.tsx
```

- [ ] **Step 3: Check**

Run: `npm run type-check`
Expected: no type errors.

- [ ] **Step 4: Commit**

```bash
git commit -m "chore(lounges): remove the layout prototype" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 9: Both repos — the whole suite, then real lounges by hand

**Repo:** api, then app

- [ ] **Step 1: Run every check**

In api and in app: `npm run type-check`, `npm run lint`, `npm test`.
Expected: no type errors, no new lint errors, every test passes except api's `supportEscalations.postgres.test.ts` (see "Before you start"). If app's `checkoutWalkthrough.test.tsx` times out under the load of the full run, run it alone; it passes there.

- [ ] **Step 2: Turn real lounges on locally**

In api's `.env`, which already has `LOUNGEPAIR_CLIENT_ID` and `LOUNGEPAIR_CLIENT_SECRET`, add:

```
LOUNGE_PROVIDER=loungepair
```

Start api: `npm run dev`. Then ask it for a trip:

```bash
curl -s -X POST http://localhost:4000/api/v2/referrals/lounges \
  -H 'Content-Type: application/json' \
  -d '{"airports":["MNL","ICN"],"route":{"origin":"MNL","destination":"ICN"}}'
```

Expected: `"mode":"live"`, both airports with lounges, cheapest first, every price in USD, every `url` on `www.loungepair.com/at/`. In the log: two `[lounges] airport answered` lines the first time, none when you run it again (Redis answers).

- [ ] **Step 3: Check the three filters**

Send the same request with these bodies:

| Body | Expected |
|---|---|
| `{"airports":["MNL"],"route":{"origin":"MNL","destination":"CEB"}}` | No Manila lounges: they are all for international departures |
| `{"airports":["DXB"]}` | No spa or sleep pod |
| `{"airports":["ZZZ"]}` | `"lounges":[]`, and no `[lounges]` line in the log: LoungePair was not asked |

- [ ] **Step 4: Look at the page**

Start app in development (`npm run dev`); the section shows there without a flag. Block `loungepair.com` and `www.loungepair.com` in the browser first, so that a stray click is not counted.

1. A round trip Manila → Seoul Incheon: "Flying out of Manila (MNL)" and "Flying home from Seoul (ICN)", each with up to three photo cards, a "From" price and the terminal; Incheon also has "See all … lounges at ICN". The photos load.
2. Compare the prices with <https://www.loungepair.com/at/ICN/> opened directly, without our tag. They should match in USD, give or take ten minutes.
3. A round trip Manila → Sydney: no arrivals lounge and no Terminal 2 (domestic) lounge under "Flying home from Sydney (SYD)".
4. One way Manila → Cebu: no lounge section.
5. A phone width (375 px), dark mode, and `/ko/`: long place names such as "International - Concourse D" (search a round trip to Bangkok) are cut with an ellipsis, not wrapped.
6. Hover a card and read its link: `/go/loungepair?to=https%3A%2F%2Fwww.loungepair.com%2Fat%2F…`. Open it with the block on: the page says "Taking you to LoungePair…", and the address it then tries ends in `?ref=cheapestgo`.
7. Stop api and search again: no section, and no error on the page.

- [ ] **Step 5: Check that the secret is nowhere it should not be**

In both repos: `git grep -nE "LOUNGEPAIR_CLIENT_(ID|SECRET) *[=:] *['\"]?[A-Za-z0-9_-]{16,}"`
Expected: no output.

---

### Task 10: Turn it on

**Repo:** none; GitHub settings and deploys. **A person does this task**: it changes what customers see, and it needs the credentials.

- [ ] **Step 1: Before production, confirm the two open points in the spec**

The placement LoungePair approved is this one, and the rate limit shown at <https://www.loungepair.com/account/api> allows at least 151 calls in ten minutes for each environment.

- [ ] **Step 2: Staging**

Both commands that take a credential ask for its value, so it does not end up in the shell's history. Staging's settings live on the GitHub environment `staging`.

```bash
gh secret   set LOUNGEPAIR_CLIENT_ID     --env staging --repo FORHU/cheapestgo-api-v2
gh secret   set LOUNGEPAIR_CLIENT_SECRET --env staging --repo FORHU/cheapestgo-api-v2
gh variable set LOUNGE_PROVIDER --body loungepair --env staging --repo FORHU/cheapestgo-api-v2
gh variable set NEXT_PUBLIC_SHOW_LOUNGES --body true --env staging --repo FORHU/cheapestgo-app-v2
```

Merge and deploy api first, then app. An app already open keeps working with the new api.

- [ ] **Step 3: Look at staging**

Repeat Task 9, Step 4, points 1 to 5 there. Then make **one** real click through to LoungePair and check that the address carries `?ref=cheapestgo` and that the click appears in the LoungePair affiliate dashboard.

- [ ] **Step 4: CheapestGo production**

The same four commands with `--env production`, then deploy api, then app. Leave `production-airanggo` alone.

- [ ] **Step 5: The next day**

Read api's log for `[lounges] airport failed`. An `answered 429` means the rate limit is too low: ask LoungePair to raise it.

**To switch it off:** set `LOUNGE_PROVIDER` to `off` on api's environment and redeploy api. The section disappears without an app build.
