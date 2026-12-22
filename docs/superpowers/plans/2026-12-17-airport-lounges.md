# Airport Lounges on Flight Search Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Under the flight search results, show the LoungePair lounges at the airports the trip leaves from (compact rows: photo, name, terminal, "from" price), each opening LoungePair with our brand's `ref` tag.

**Architecture:** api-v2 answers `POST /api/v2/referrals/lounges` from a lounge provider behind one interface (`LoungeProvider`), cleans every provider's lounges the same way, and caches each airport in Redis. Only a made-up (mock) provider exists until LoungePair documents its Airport Discovery API; the real one is a later, one-file plan. app-v2 asks for the trip's departure airports, draws an `AirportLounges` section under the "Recommended Referrals", and sends every click through the existing `/go/[partner]` page, which adds `?ref=cheapestgo` or `?ref=airango`. The section stays hidden in production until `NEXT_PUBLIC_SHOW_LOUNGES=true`, set only once LoungePair approves the placement.

**Tech Stack:** Express 4, zod, Redis (ioredis), vitest (api-v2); Next.js 15 App Router, React, next-intl 4, @tanstack/react-query 5, lucide-react, Tailwind, vitest + Testing Library (app-v2).

**Spec:** `docs/superpowers/specs/2026-12-17-airport-lounges-design.md` (app-v2).

---

## Before you start

Two repositories:

- **api** — `cheapestgo-api-v2` (on this machine: `c:\Users\USER\Documents\GitHub\cheapestgo-api-v2-nearby`)
- **app** — `cheapestgo-app-v2` (on this machine: `c:\Users\USER\Documents\GitHub\cheapestgo-app-v2-nearby`)

Both are on `feat/referral-offers`, which has the `/go/[partner]` redirect page and the partner allow-list this plan extends. Start a branch from it in each, so the Klook work can be merged on its own:

```bash
git switch -c feat/airport-lounges feat/referral-offers
```

Run each task's commands from the root of the repository the task names. Tests: `npx vitest run <path>`; whole suite `npm test`; types `npm run type-check`; lint `npm run lint`.

Commit only the files a task lists (`git add <those files>`), never `git add -A`: other work may be in progress in these checkouts. Every commit message ends with:

```
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

Facts the code relies on:

- LoungePair credits a visit by `?ref=cheapestgo` or `?ref=airango` on any loungepair.com link. There is no Travelpayouts step and nothing to ask a server at click time.
- An airport's LoungePair page is `https://www.loungepair.com/at/{IATA}/`; a lounge's page is under it.
- The Airport Discovery API has **no documentation yet**. Nothing here calls it. `Lounge` below is our own shape; the real provider will map LoungePair's answer onto it.
- LoungePair must approve each placement before it goes live: production builds keep the section hidden until `NEXT_PUBLIC_SHOW_LOUNGES=true`.

## File map

**api**
- Create `src/lib/lounges/types.ts`: the request (`LoungeSearch`), `Lounge`, the answer, and the `LoungeProvider` interface.
- Create `src/lib/lounges/normalize.ts`: `safeLounges` (cleans any provider's lounges), `loungePairAirportUrl`.
- Create `src/lib/lounges/mock.ts`: `MockLoungeProvider`.
- Create `src/lib/lounges/provider.ts`: picks the provider from `LOUNGE_PROVIDER`.
- Modify `src/config.ts`, `.env.example`: `LOUNGE_PROVIDER`.
- Create `src/services/lounges.service.ts`: per-airport cache, sharing and timeout.
- Modify `src/routes/referrals.route.ts`: `POST /lounges`.
- Tests: `src/__tests__/lounges.normalize.test.ts`, `src/__tests__/lounges.provider.test.ts`, `src/__tests__/lounges.service.test.ts`; modify `src/__tests__/referrals.route.test.ts`.

**app**
- Modify `src/shared/lib/features.ts`, `.env.example`: `loungesVisible()`, `NEXT_PUBLIC_SHOW_LOUNGES`.
- Create `src/features/referrals/lib/loungepair.ts`: the brand tag, tagging a link, which airports a search leaves from.
- Modify `src/features/referrals/lib/partners.ts`: LoungePair, and how each partner is tracked.
- Modify `src/features/referrals/components/partner-redirect.tsx`: tags LoungePair links instead of asking api-v2.
- Modify `src/locales/{en,ko,ja,zh}.json`, `src/locales/NEEDS_NATIVE_REVIEW.md`: `flights.lounges.*`.
- Create `src/features/referrals/api/lounges.api.ts`, `src/features/referrals/hooks/useLounges.ts`.
- Modify `src/features/referrals/lib/analytics.ts`: `lounge_clicked`.
- Create `src/features/referrals/components/airport-lounges.tsx`: the section.
- Modify `src/app/[locale]/flights/search/flight-search-client.tsx`: renders it.
- Tests: modify `src/shared/lib/__tests__/features.test.ts`, `src/features/referrals/__tests__/{partners.test.ts,partner-redirect.test.tsx,analytics.test.ts}`, `src/__tests__/flight-search-page.test.tsx`; create `src/features/referrals/__tests__/{loungepair.test.ts,lounge-fixtures.ts,useLounges.test.tsx,airport-lounges.test.tsx}`, `src/locales/__tests__/lounges-keys.test.ts`.

---

### Task 1: api — the lounge shape, and the cleaning every provider's lounges go through

**Repo:** api

**Files:**
- Create: `src/lib/lounges/types.ts`
- Create: `src/lib/lounges/normalize.ts`
- Test: `src/__tests__/lounges.normalize.test.ts`

- [ ] **Step 1: Write the failing test**

Create `src/__tests__/lounges.normalize.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { loungePairAirportUrl, safeLounges } from '@/lib/lounges/normalize';
import { LoungeSearch, type Lounge } from '@/lib/lounges/types';

/**
 * Whatever a lounge provider answers, only what is safe to put on our page gets there: a lounge
 * opens a LoungePair page and nothing else, carries no one else's tag, and shows an https image.
 */

const lounge = (over: Partial<Lounge> = {}): Lounge => ({
    id: 'l1',
    name: 'Garden Lounge',
    terminal: 'Terminal 3',
    location: 'Airside, level 4',
    image: 'https://images.loungepair.com/l1.jpg',
    price: { amount: 30, currency: 'USD' },
    url: 'https://www.loungepair.com/at/MNL/garden-lounge/',
    ...over,
});

describe('LoungeSearch', () => {
    it('upper-cases the codes, drops repeats and keeps the order', () => {
        expect(LoungeSearch.parse({ airports: ['mnl', 'ICN', 'MNL'] })).toEqual({ airports: ['MNL', 'ICN'] });
    });

    it.each([
        ['no airports', { airports: [] }],
        ['five airports', { airports: ['MNL', 'ICN', 'NRT', 'KIX', 'SIN'] }],
        ['a city name', { airports: ['Manila'] }],
        ['no list', {}],
    ])('refuses %s', (_label, body) => {
        expect(LoungeSearch.safeParse(body).success).toBe(false);
    });
});

describe('loungePairAirportUrl', () => {
    it("is the airport's LoungePair page, untagged", () => {
        expect(loungePairAirportUrl('ICN')).toBe('https://www.loungepair.com/at/ICN/');
    });
});

describe('safeLounges', () => {
    it('keeps a good lounge as it is', () => {
        expect(safeLounges([lounge()])).toEqual([lounge()]);
    });

    it('puts the cheapest first and the unpriced last', () => {
        const out = safeLounges([
            lounge({ id: 'a', price: null }),
            lounge({ id: 'b', price: { amount: 42, currency: 'USD' } }),
            lounge({ id: 'c', price: { amount: 35, currency: 'USD' } }),
        ]);
        expect(out.map(l => l.id)).toEqual(['c', 'b', 'a']);
    });

    it.each([
        ['no id', { id: '' }],
        ['no name', { name: '  ' }],
        ['plain http', { url: 'http://www.loungepair.com/at/MNL/garden-lounge/' }],
        ['another host', { url: 'https://evil.example/at/MNL/' }],
        ['a host that only ends like it', { url: 'https://notloungepair.com/at/MNL/' }],
        ['a login in the address', { url: 'https://www.loungepair.com@evil.example/at/MNL/' }],
        ['another page of theirs', { url: 'https://www.loungepair.com/account/signup' }],
        ['not a URL', { url: 'garden-lounge' }],
    ])('drops a lounge with %s', (_label, over) => {
        expect(safeLounges([lounge(over)])).toEqual([]);
    });

    it("takes the tag off a link: ours is added when someone leaves for LoungePair", () => {
        const [out] = safeLounges([lounge({ url: 'https://www.loungepair.com/at/MNL/garden-lounge/?ref=someoneelse&x=1' })]);
        expect(out.url).toBe('https://www.loungepair.com/at/MNL/garden-lounge/?x=1');
    });

    it('drops an image that is not https', () => {
        expect(safeLounges([lounge({ image: 'http://images.example/l1.jpg' })])[0].image).toBeNull();
    });

    it.each([
        ['nothing', { amount: 0, currency: 'USD' }],
        ['not a number', { amount: Number.NaN, currency: 'USD' }],
        ['a word for a currency', { amount: 30, currency: 'dollars' }],
    ])('drops a price of %s', (_label, price) => {
        expect(safeLounges([lounge({ price })])[0].price).toBeNull();
    });

    it('upper-cases the currency', () => {
        expect(safeLounges([lounge({ price: { amount: 30, currency: 'usd' } })])[0].price).toEqual({ amount: 30, currency: 'USD' });
    });

    it('trims the words, and empties a blank terminal or location', () => {
        const [out] = safeLounges([lounge({ name: '  Garden Lounge ', terminal: ' ', location: ' Airside ' })]);
        expect(out).toMatchObject({ name: 'Garden Lounge', terminal: null, location: 'Airside' });
    });

    it('keeps one of a repeated lounge', () => {
        expect(safeLounges([lounge(), lounge({ name: 'Garden Lounge (again)' })]).map(l => l.name)).toEqual(['Garden Lounge']);
    });
});
```

- [ ] **Step 2: Run it to see it fail**

Run: `npx vitest run src/__tests__/lounges.normalize.test.ts`
Expected: FAIL — cannot resolve `@/lib/lounges/normalize`.

- [ ] **Step 3: Write the types**

Create `src/lib/lounges/types.ts`:

```ts
import { z } from 'zod';

/**
 * Airport lounges: passes LoungePair sells, shown under the flight search results for the airports
 * the trip leaves from. CheapestGo sells none of them; each opens LoungePair, which credits the
 * pass to the brand whose `ref` tag the visit carried (app-v2 adds the tag as the visitor leaves).
 *
 * `Lounge` is our shape, not LoungePair's: a provider (`LoungeProvider`) maps its partner's answer
 * onto it, and `safeLounges` (normalize.ts) cleans whatever it maps before it reaches a page.
 */

const iata = z.string().trim().toUpperCase().pipe(z.string().regex(/^[A-Z]{3}$/, 'expected a three-letter IATA code'));

/** POST /api/v2/referrals/lounges: the airports a trip leaves from, in the order it leaves them. */
export const LoungeSearch = z.object({
    airports: z.array(iata).min(1).max(4).transform(codes => [...new Set(codes)]),
});
export type LoungeSearch = z.infer<typeof LoungeSearch>;

export type LoungePartner = 'loungepair';

/** `live`: the partner's own data; `mock`: made up, for local development. */
export type LoungeMode = 'live' | 'mock';

export interface LoungePrice {
    amount: number;
    /** ISO 4217, upper case. */
    currency: string;
}

export interface Lounge {
    /** The partner's id for the lounge. */
    id: string;
    name: string;
    /** As the partner writes it: "Terminal 1", "T2". */
    terminal: string | null;
    /** Where in the terminal: "Airside, near gate 25". */
    location: string | null;
    /** One photo, https only. */
    image: string | null;
    /** The headline ("from") price of a pass. */
    price: LoungePrice | null;
    /** The lounge's page on the partner's site, without our tag. */
    url: string;
}

export interface AirportLounges {
    airport: string;
    /** From api-v2's airport list (lib/airports.ts); null for an airport not on it. */
    city: string | null;
    /** The airport's page on LoungePair, without our tag: "See all" opens it. */
    airportUrl: string;
    /** Cheapest first, unpriced last. */
    lounges: Lounge[];
}

export interface LoungesAnswer {
    /** One per airport asked, in the order asked. */
    airports: AirportLounges[];
    /** Null when no provider is configured: every airport is then left out. */
    partner: LoungePartner | null;
    mode: LoungeMode | null;
}

/** A source of airport lounges: one airport at a time. */
export interface LoungeProvider {
    readonly partner: LoungePartner;
    readonly mode: LoungeMode;
    airportLounges(airport: string, signal: AbortSignal): Promise<Lounge[]>;
}
```

- [ ] **Step 4: Write the cleaning**

Create `src/lib/lounges/normalize.ts`:

```ts
import type { Lounge, LoungePrice } from '@/lib/lounges/types';

/**
 * What a lounge must be before it reaches our page, whichever provider found it: every link is an
 * https LoungePair page (so a provider cannot send a traveller anywhere else, and the app's
 * redirect page will open it), with no `ref` of anyone's (app-v2 adds ours as the visitor leaves);
 * an image is https or nothing; a price is a positive amount in a three-letter currency or nothing.
 *
 * LoungePair's hosts and pages are the ones app-v2's redirect page allows for it
 * (features/referrals/lib/partners.ts): change both together.
 */
export const LOUNGEPAIR_HOSTS: readonly string[] = ['www.loungepair.com', 'loungepair.com'];
/** Its home page, or anything under an airport's page (/at/ICN/, /at/ICN/<lounge>/). */
export const LOUNGEPAIR_PATHS = /^\/(?:$|at\/)/;

/** An airport's page on LoungePair, which deep links better than its home page. */
export function loungePairAirportUrl(airport: string): string {
    return `https://www.loungepair.com/at/${airport}/`;
}

const words = (raw: unknown): string | null =>
    typeof raw === 'string' && raw.trim() !== '' ? raw.trim() : null;

function httpsUrl(raw: unknown): URL | null {
    if (typeof raw !== 'string') return null;
    try {
        const url = new URL(raw);
        return url.protocol === 'https:' && !url.username && !url.password ? url : null;
    } catch {
        return null;
    }
}

function loungePairPage(raw: unknown): string | null {
    const url = httpsUrl(raw);
    if (!url || !LOUNGEPAIR_HOSTS.includes(url.hostname) || !LOUNGEPAIR_PATHS.test(url.pathname)) return null;
    url.searchParams.delete('ref');
    return url.toString();
}

function price(raw: LoungePrice | null | undefined): LoungePrice | null {
    if (!raw) return null;
    const currency = typeof raw.currency === 'string' ? raw.currency.trim().toUpperCase() : '';
    return Number.isFinite(raw.amount) && raw.amount > 0 && /^[A-Z]{3}$/.test(currency)
        ? { amount: raw.amount, currency }
        : null;
}

/** One airport's lounges share a currency, so their amounts compare as they are. */
function cheapestFirst(a: Lounge, b: Lounge): number {
    if (a.price && b.price) return a.price.amount - b.price.amount;
    if (a.price) return -1;
    if (b.price) return 1;
    return 0;
}

/**
 * A provider's lounges, cleaned: a lounge without an id, a name or a LoungePair page is dropped,
 * as is a second lounge with the same id; the rest come back cheapest first, unpriced last.
 */
export function safeLounges(raw: Lounge[]): Lounge[] {
    const seen = new Set<string>();
    const kept: Lounge[] = [];
    for (const lounge of raw) {
        const id = words(lounge.id);
        const name = words(lounge.name);
        const url = loungePairPage(lounge.url);
        if (!id || !name || !url || seen.has(id)) continue;
        seen.add(id);
        kept.push({
            id,
            name,
            terminal: words(lounge.terminal),
            location: words(lounge.location),
            image: httpsUrl(lounge.image)?.toString() ?? null,
            price: price(lounge.price),
            url,
        });
    }
    return kept.sort(cheapestFirst);
}
```

- [ ] **Step 5: Run the test to see it pass**

Run: `npx vitest run src/__tests__/lounges.normalize.test.ts`
Expected: PASS, every test.

- [ ] **Step 6: Commit**

```bash
git add src/lib/lounges/types.ts src/lib/lounges/normalize.ts src/__tests__/lounges.normalize.test.ts
git commit -m "feat(lounges): the lounge shape, and the cleaning every provider's lounges go through" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 2: api — made-up lounges, and LOUNGE_PROVIDER to choose them

**Repo:** api

**Files:**
- Create: `src/lib/lounges/mock.ts`
- Create: `src/lib/lounges/provider.ts`
- Modify: `src/config.ts` (after `AVIASALES_MODE`)
- Modify: `.env.example` (after `TRAVELPAYOUTS_TRS=`)
- Test: `src/__tests__/lounges.provider.test.ts`

- [ ] **Step 1: Write the failing test**

Create `src/__tests__/lounges.provider.test.ts`:

```ts
import { describe, it, expect, vi, beforeEach } from 'vitest';

const cfg = vi.hoisted(() => ({
    NODE_ENV: 'development' as string,
    LOUNGE_PROVIDER: 'off' as 'off' | 'mock',
}));
vi.mock('@/config', () => ({ config: cfg }));
const log = vi.hoisted(() => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn() }));
vi.mock('@/lib/logger', () => ({ logger: log }));

import { loungeProvider, resetLoungeProviderWarnings } from '@/lib/lounges/provider';
import { MockLoungeProvider } from '@/lib/lounges/mock';
import { safeLounges } from '@/lib/lounges/normalize';

beforeEach(() => {
    Object.assign(cfg, { NODE_ENV: 'development', LOUNGE_PROVIDER: 'off' });
    log.warn.mockReset();
    resetLoungeProviderWarnings();
});

describe('loungeProvider', () => {
    it('is none when lounges are off, the default', () => {
        expect(loungeProvider()).toBeNull();
    });

    it('is the made-up one when asked for', () => {
        cfg.LOUNGE_PROVIDER = 'mock';
        const provider = loungeProvider();
        expect(provider).toBeInstanceOf(MockLoungeProvider);
        expect(provider).toMatchObject({ partner: 'loungepair', mode: 'mock' });
        expect(log.warn).not.toHaveBeenCalled();
    });

    it('warns once when the made-up one runs in production', () => {
        Object.assign(cfg, { NODE_ENV: 'production', LOUNGE_PROVIDER: 'mock' });
        loungeProvider();
        loungeProvider();
        expect(log.warn).toHaveBeenCalledTimes(1);
        expect(log.warn).toHaveBeenCalledWith(expect.stringContaining('LOUNGE_PROVIDER=mock in production'));
    });
});

describe('the made-up lounges', () => {
    const mock = new MockLoungeProvider();
    const signal = new AbortController().signal;

    it('has more than three at Manila, some at Seoul and Tokyo Narita, and none elsewhere', async () => {
        expect((await mock.airportLounges('MNL', signal)).length).toBeGreaterThan(3);
        expect((await mock.airportLounges('ICN', signal)).length).toBeGreaterThan(0);
        expect((await mock.airportLounges('NRT', signal)).length).toBeGreaterThan(0);
        expect(await mock.airportLounges('LAX', signal)).toEqual([]);
    });

    it('has one lounge with no price, as a real airport may', async () => {
        expect((await mock.airportLounges('MNL', signal)).some(l => l.price === null)).toBe(true);
    });

    it('makes lounges the cleaning keeps, every one', async () => {
        const lounges = await mock.airportLounges('MNL', signal);
        expect(safeLounges(lounges)).toHaveLength(lounges.length);
    });

    it('gives the same lounges every time', async () => {
        expect(await mock.airportLounges('ICN', signal)).toEqual(await mock.airportLounges('ICN', signal));
    });
});
```

- [ ] **Step 2: Run it to see it fail**

Run: `npx vitest run src/__tests__/lounges.provider.test.ts`
Expected: FAIL — cannot resolve `@/lib/lounges/provider`.

- [ ] **Step 3: Write the made-up provider**

Create `src/lib/lounges/mock.ts`:

```ts
import { loungePairAirportUrl } from '@/lib/lounges/normalize';
import type { Lounge, LoungeProvider } from '@/lib/lounges/types';

/**
 * Made-up lounges for local development (LOUNGE_PROVIDER=mock), so the "Airport lounges" section
 * can be built and looked at before LoungePair's Airport Discovery API is open to us. Never calls
 * anyone; the same airport always gets the same lounges.
 *
 * Manila has five (more than the section's three rows, so "See all" shows), one of them
 * unpriced; Seoul Incheon two; Tokyo Narita one; anywhere else none. No photos: the section's
 * sofa stands in. Every link is the airport's real LoungePair page, so a click lands somewhere.
 */
type Made = [name: string, terminal: string | null, location: string | null, usd: number | null];

const MADE_UP: Record<string, Made[]> = {
    MNL: [
        ['Garden Lounge', 'Terminal 3', 'Airside, level 4', 30],
        ['Skyline Lounge', 'Terminal 1', null, 35],
        ['Runway Lounge', 'Terminal 1', 'Near gate 7', null],
        ['Harbour Lounge', 'Terminal 3', 'Airside, near gate 112', 42],
        ['Terrace Lounge', 'Terminal 2', null, 28],
    ],
    ICN: [
        ['Harbour Lounge', 'Terminal 1', 'Airside, near gate 11', 39],
        ['Skyline Lounge', 'Terminal 2', null, 45],
    ],
    NRT: [
        ['Garden Lounge', 'Terminal 1', 'Airside, near gate 21', 28],
    ],
};

export class MockLoungeProvider implements LoungeProvider {
    readonly partner = 'loungepair' as const;
    readonly mode = 'mock' as const;

    async airportLounges(airport: string): Promise<Lounge[]> {
        return (MADE_UP[airport] ?? []).map(([name, terminal, location, usd], i) => ({
            id: `mock-${airport}-${i + 1}`,
            name,
            terminal,
            location,
            image: null,
            price: usd === null ? null : { amount: usd, currency: 'USD' },
            url: loungePairAirportUrl(airport),
        }));
    }
}
```

- [ ] **Step 4: Write the provider choice**

Create `src/lib/lounges/provider.ts`:

```ts
import { config } from '@/config';
import { logger } from '@/lib/logger';
import { MockLoungeProvider } from '@/lib/lounges/mock';
import type { LoungeProvider } from '@/lib/lounges/types';

let warned = false;

/**
 * The provider LOUNGE_PROVIDER names, or null: `off` (the default) answers every airport with no
 * lounges, and the app shows no section. `loungepair`, the real one, joins `mock` once LoungePair
 * has documented its Airport Discovery API.
 */
export function loungeProvider(): LoungeProvider | null {
    if (config.LOUNGE_PROVIDER !== 'mock') return null;
    if (config.NODE_ENV === 'production' && !warned) {
        warned = true;
        logger.warn('[lounges] LOUNGE_PROVIDER=mock in production: the airport lounges are made up');
    }
    return new MockLoungeProvider();
}

/** For tests. */
export function resetLoungeProviderWarnings(): void {
    warned = false;
}
```

- [ ] **Step 5: Add the setting**

In `src/config.ts`, directly after the `AVIASALES_MODE: z.enum(['data', 'search']).default('data'),` line, add:

```ts
    // Where the "Airport lounges" under the flight results come from (/api/v2/referrals/lounges,
    // lib/lounges): `off`, none (the app then shows no section), or `mock`, made up
    // (lib/lounges/mock.ts). `loungepair` is added once LoungePair's Airport Discovery API is
    // documented. `off` rather than empty: an empty value is not one of the choices.
    LOUNGE_PROVIDER: z.enum(['off', 'mock']).default('off'),
```

In `.env.example`, directly after the `TRAVELPAYOUTS_TRS=` line, add:

```
# ── Airport lounges (LoungePair, under the flight results) ───────────
# off | mock. `mock` serves made-up lounges (lib/lounges/mock.ts) and calls no one. `off`: none,
# and the app shows no section. `loungepair` comes with LoungePair's Airport Discovery API.
LOUNGE_PROVIDER=off
```

- [ ] **Step 6: Run the test to see it pass**

Run: `npx vitest run src/__tests__/lounges.provider.test.ts`
Expected: PASS.

Run: `npm run type-check`
Expected: no errors.

- [ ] **Step 7: Commit**

```bash
git add src/lib/lounges/mock.ts src/lib/lounges/provider.ts src/config.ts .env.example src/__tests__/lounges.provider.test.ts
git commit -m "feat(lounges): made-up lounges, chosen with LOUNGE_PROVIDER=mock" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: api — one airport at a time: cached, shared, and never fatal

**Repo:** api

**Files:**
- Create: `src/services/lounges.service.ts`
- Test: `src/__tests__/lounges.service.test.ts`

- [ ] **Step 1: Write the failing test**

Create `src/__tests__/lounges.service.test.ts`:

```ts
import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Lounge, LoungeProvider } from '@/lib/lounges/types';

const cache = vi.hoisted(() => ({ store: new Map<string, unknown>(), get: vi.fn(), set: vi.fn() }));
vi.mock('@/lib/referrals/cache', () => ({ cacheGetJson: cache.get, cacheSetJson: cache.set, sha256: (s: string) => s }));
const providerMock = vi.hoisted(() => ({ current: null as LoungeProvider | null }));
vi.mock('@/lib/lounges/provider', () => ({ loungeProvider: () => providerMock.current }));
const log = vi.hoisted(() => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn() }));
vi.mock('@/lib/logger', () => ({ logger: log }));

import { CACHE_TTL_SECONDS, airportLounges, forgetInFlightLounges } from '@/services/lounges.service';
import { LoungeSearch } from '@/lib/lounges/types';

const search = (airports: string[]) => LoungeSearch.parse({ airports });

const lounge = (airport: string, id: string, amount: number | null): Lounge => ({
    id,
    name: `Lounge ${id}`,
    terminal: 'Terminal 1',
    location: null,
    image: null,
    price: amount === null ? null : { amount, currency: 'USD' },
    url: `https://www.loungepair.com/at/${airport}/lounge-${id}/`,
});

type FakeProvider = LoungeProvider & { airportLounges: ReturnType<typeof vi.fn> };

/** A live provider: Manila has two lounges, dearest first; everywhere else none. */
function provider(over: Partial<LoungeProvider> = {}): FakeProvider {
    return {
        partner: 'loungepair',
        mode: 'live',
        airportLounges: vi.fn(async (airport: string) => (airport === 'MNL' ? [lounge('MNL', 'b', 42), lounge('MNL', 'a', 30)] : [])),
        ...over,
    } as FakeProvider;
}

beforeEach(() => {
    cache.store.clear();
    cache.get.mockReset().mockImplementation(async (k: string) => cache.store.get(k) ?? null);
    cache.set.mockReset().mockImplementation(async (k: string, v: unknown) => { cache.store.set(k, v); });
    log.warn.mockReset();
    forgetInFlightLounges();
});

describe('airportLounges', () => {
    it('answers no airports, and touches nothing, when no provider is configured', async () => {
        providerMock.current = null;
        expect(await airportLounges(search(['MNL']))).toEqual({ airports: [], partner: null, mode: null });
        expect(cache.get).not.toHaveBeenCalled();
    });

    it('answers every airport asked, in order, with its city, its LoungePair page and its lounges cheapest first', async () => {
        providerMock.current = provider();
        expect(await airportLounges(search(['MNL', 'ICN']))).toEqual({
            partner: 'loungepair',
            mode: 'live',
            airports: [
                { airport: 'MNL', city: 'Manila', airportUrl: 'https://www.loungepair.com/at/MNL/', lounges: [lounge('MNL', 'a', 30), lounge('MNL', 'b', 42)] },
                { airport: 'ICN', city: 'Seoul', airportUrl: 'https://www.loungepair.com/at/ICN/', lounges: [] },
            ],
        });
    });

    it('names no city for an airport not on our list', async () => {
        providerMock.current = provider();
        expect((await airportLounges(search(['ZZZ']))).airports[0].city).toBeNull();
    });

    it("cleans the provider's lounges: one that opens elsewhere never reaches the page", async () => {
        providerMock.current = provider({ airportLounges: vi.fn(async () => [{ ...lounge('MNL', 'x', 10), url: 'https://evil.example/' }]) });
        expect((await airportLounges(search(['MNL']))).airports[0].lounges).toEqual([]);
    });

    it('gives the provider a deadline', async () => {
        const p = provider();
        providerMock.current = p;
        await airportLounges(search(['MNL']));
        expect(p.airportLounges).toHaveBeenCalledWith('MNL', expect.any(AbortSignal));
    });

    it('keeps each airport, one with no lounges too, and does not ask again', async () => {
        const p = provider();
        providerMock.current = p;
        await airportLounges(search(['MNL', 'ICN']));
        expect(cache.set).toHaveBeenCalledWith('lounges:v1:loungepair:live:MNL', expect.any(Array), CACHE_TTL_SECONDS);
        expect(cache.set).toHaveBeenCalledWith('lounges:v1:loungepair:live:ICN', [], CACHE_TTL_SECONDS);
        await airportLounges(search(['MNL', 'ICN']));
        expect(p.airportLounges).toHaveBeenCalledTimes(2);
    });

    it('asks once for an airport asked twice at the same time', async () => {
        const p = provider();
        providerMock.current = p;
        await Promise.all([airportLounges(search(['MNL'])), airportLounges(search(['MNL']))]);
        expect(p.airportLounges).toHaveBeenCalledTimes(1);
    });

    it('gives a failing airport no lounges, logs it, keeps nothing, and still answers the others', async () => {
        providerMock.current = provider({
            airportLounges: vi.fn(async (airport: string) => {
                if (airport === 'ICN') throw new Error('boom');
                return [lounge('MNL', 'a', 30)];
            }),
        });
        const answer = await airportLounges(search(['MNL', 'ICN']));
        expect(answer.airports.map(a => [a.airport, a.lounges.length])).toEqual([['MNL', 1], ['ICN', 0]]);
        expect(log.warn).toHaveBeenCalledWith('[lounges] airport failed', expect.objectContaining({ airport: 'ICN' }));
        expect(cache.store.has('lounges:v1:loungepair:live:ICN')).toBe(false);
    });

    it('never keeps made-up lounges: a change to them shows on the next search', async () => {
        providerMock.current = provider({ mode: 'mock' });
        await airportLounges(search(['MNL']));
        expect(cache.get).not.toHaveBeenCalled();
        expect(cache.set).not.toHaveBeenCalled();
    });
});
```

- [ ] **Step 2: Run it to see it fail**

Run: `npx vitest run src/__tests__/lounges.service.test.ts`
Expected: FAIL — cannot resolve `@/services/lounges.service`.

- [ ] **Step 3: Write the service**

Create `src/services/lounges.service.ts`:

```ts
import { getAirportByCode } from '@/lib/airports';
import { logger } from '@/lib/logger';
import { loungePairAirportUrl, safeLounges } from '@/lib/lounges/normalize';
import { loungeProvider } from '@/lib/lounges/provider';
import type { AirportLounges, Lounge, LoungeProvider, LoungeSearch, LoungesAnswer } from '@/lib/lounges/types';
import { cacheGetJson, cacheSetJson } from '@/lib/referrals/cache';

/**
 * The "Airport lounges" under the flight results (POST /api/v2/referrals/lounges): for each
 * airport the trip leaves from, the provider's lounges, cleaned (safeLounges), cheapest first.
 *
 * One airport at a time, each kept CACHE_TTL_SECONDS (an empty answer too: an airport with no
 * lounges is not asked about again for a while), and the same airport asked twice at once makes
 * one call. A provider that fails or takes longer than TIMEOUT_MS gives that airport no lounges
 * (logged, not kept); the other airports still answer, and the page never waits on it.
 */
export const TIMEOUT_MS = 5_000;
/** Lounges open and close rarely; their "from" prices move slowly. */
export const CACHE_TTL_SECONDS = 6 * 60 * 60;

const NONE: LoungesAnswer = { airports: [], partner: null, mode: null };
const inFlight = new Map<string, Promise<Lounge[]>>();

export async function airportLounges(search: LoungeSearch): Promise<LoungesAnswer> {
    const provider = loungeProvider();
    if (!provider) return NONE;
    const airports = await Promise.all(search.airports.map(async (airport): Promise<AirportLounges> => ({
        airport,
        city: getAirportByCode(airport)?.city ?? null,
        airportUrl: loungePairAirportUrl(airport),
        lounges: await loungesAt(provider, airport),
    })));
    return { airports, partner: provider.partner, mode: provider.mode };
}

async function loungesAt(provider: LoungeProvider, airport: string): Promise<Lounge[]> {
    // Made-up lounges are not worth keeping: a change to the mock should show on the next search.
    const key = provider.mode === 'mock' ? null : `lounges:v1:${provider.partner}:${provider.mode}:${airport}`;
    if (key) {
        const cached = await cacheGetJson<Lounge[]>(key);
        if (cached) return cached;
    }

    const shared = key ? inFlight.get(key) : undefined;
    if (shared) return shared;
    const asking = ask(provider, airport, key);
    if (key) {
        inFlight.set(key, asking);
        void asking.finally(() => inFlight.delete(key));
    }
    return asking;
}

async function ask(provider: LoungeProvider, airport: string, key: string | null): Promise<Lounge[]> {
    const started = Date.now();
    try {
        const lounges = safeLounges(await provider.airportLounges(airport, AbortSignal.timeout(TIMEOUT_MS)));
        if (key) await cacheSetJson(key, lounges, CACHE_TTL_SECONDS);
        logger.info('[lounges] airport answered', {
            partner: provider.partner, mode: provider.mode, airport, lounges: lounges.length, ms: Date.now() - started,
        });
        return lounges;
    } catch (err) {
        // Not kept: the next search tries again.
        logger.warn('[lounges] airport failed', {
            partner: provider.partner, mode: provider.mode, airport, ms: Date.now() - started,
            err: err instanceof Error ? `${err.name}: ${err.message}` : String(err),
        });
        return [];
    }
}

/** For tests. */
export function forgetInFlightLounges(): void {
    inFlight.clear();
}
```

- [ ] **Step 4: Run the test to see it pass**

Run: `npx vitest run src/__tests__/lounges.service.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/services/lounges.service.ts src/__tests__/lounges.service.test.ts
git commit -m "feat(lounges): each airport's lounges, cached, shared and never fatal" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4: api — POST /api/v2/referrals/lounges

**Repo:** api

**Files:**
- Modify: `src/routes/referrals.route.ts`
- Test: `src/__tests__/referrals.route.test.ts`

- [ ] **Step 1: Write the failing test**

In `src/__tests__/referrals.route.test.ts`:

(a) Directly after the `vi.mock('@/lib/referrals/links', …)` block (before `import router`), add:

```ts
const airportLounges = vi.hoisted(() => vi.fn());
vi.mock('@/services/lounges.service', () => ({ airportLounges }));
```

(b) Replace the line

```ts
beforeEach(() => { referralFlights.mockReset(); referralLink.mockReset(); });
```

with

```ts
beforeEach(() => { referralFlights.mockReset(); referralLink.mockReset(); airportLounges.mockReset(); });
```

(c) Append at the end of the file:

```ts
describe('POST /referrals/lounges', () => {
    const postLounges = (body: unknown) => fetch(`${base}/referrals/lounges`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });

    it("takes the trip's airports, and answers the service's lounges, never to be cached", async () => {
        airportLounges.mockResolvedValue({ airports: [], partner: 'loungepair', mode: 'mock' });
        const res = await postLounges({ airports: ['mnl', 'ICN', 'MNL'] });
        expect(res.status).toBe(200);
        expect(res.headers.get('cache-control')).toBe('no-store');
        expect(await res.json()).toEqual({ airports: [], partner: 'loungepair', mode: 'mock' });
        expect(airportLounges).toHaveBeenCalledWith({ airports: ['MNL', 'ICN'] });
    });

    it.each([
        ['no airports', { airports: [] }],
        ['five airports', { airports: ['MNL', 'ICN', 'NRT', 'KIX', 'SIN'] }],
        ['a city name', { airports: ['Manila'] }],
        ['no body to speak of', {}],
    ])('refuses %s with 422 and asks no provider', async (_label, body) => {
        const res = await postLounges(body);
        expect(res.status).toBe(422);
        expect(airportLounges).not.toHaveBeenCalled();
    });
});
```

- [ ] **Step 2: Run it to see it fail**

Run: `npx vitest run src/__tests__/referrals.route.test.ts`
Expected: the new tests FAIL with 404 (no such route); the existing ones still pass.

- [ ] **Step 3: Add the route**

In `src/routes/referrals.route.ts`:

(a) Add to the imports:

```ts
import { LoungeSearch } from '@/lib/lounges/types';
import { airportLounges } from '@/services/lounges.service';
```

(b) Directly before `export default router;`, add:

```ts
/**
 * POST /api/v2/referrals/lounges — the "Airport lounges" section under the flight search results.
 * The body is `{ airports }`, the IATA codes the trip leaves from (1 to 4); the answer is
 * `{ airports, partner, mode }`, one entry per airport in the order asked, each with its lounges
 * cheapest first. Links carry no tag: the app adds its brand's as the visitor leaves. A provider
 * that fails or is not configured answers 200 with no lounges: the page hides the section.
 */
router.post('/lounges', referralsRateLimit, async (req: Request, res: Response, next: NextFunction) => {
    try {
        const search = LoungeSearch.parse(req.body);
        res.set('Cache-Control', 'no-store');
        res.json(await airportLounges(search));
    } catch (err) {
        next(err);
    }
});
```

- [ ] **Step 4: Run the tests to see them pass**

Run: `npx vitest run src/__tests__/referrals.route.test.ts`
Expected: PASS, old and new.

Run: `npm run type-check`
Expected: no errors.

- [ ] **Step 5: Commit**

```bash
git add src/routes/referrals.route.ts src/__tests__/referrals.route.test.ts
git commit -m "feat(lounges): POST /referrals/lounges answers the trip's airports' lounges" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 5: app — hidden in production until LoungePair approves

**Repo:** app

**Files:**
- Modify: `src/shared/lib/features.ts` (append)
- Modify: `.env.example` (append)
- Test: `src/shared/lib/__tests__/features.test.ts`

- [ ] **Step 1: Write the failing test**

In `src/shared/lib/__tests__/features.test.ts`:

(a) Change the import line `import { golfVisible } from '../features';` to:

```ts
import { golfVisible, loungesVisible } from '../features';
```

(b) Append at the end of the file:

```ts
/**
 * Whether this deployment shows the airport lounges. LoungePair confirms every placement before it
 * goes live, so a production build that says nothing must not show them.
 */
describe('whether this deployment shows airport lounges', () => {
    const LOUNGES = process.env.NEXT_PUBLIC_SHOW_LOUNGES;
    const lounges = (nodeEnv: string, shown?: string) => {
        (process.env as Record<string, string | undefined>).NODE_ENV = nodeEnv;
        (process.env as Record<string, string | undefined>).NEXT_PUBLIC_SHOW_LOUNGES = shown;
    };
    afterEach(() => {
        (process.env as Record<string, string | undefined>).NEXT_PUBLIC_SHOW_LOUNGES = LOUNGES;
    });

    it('is hidden on a deployed build that says nothing', () => {
        lounges('production', undefined);
        expect(loungesVisible()).toBe(false);
    });

    it('is shown on a deployed build that says so', () => {
        lounges('production', 'true');
        expect(loungesVisible()).toBe(true);
    });

    it('is hidden anywhere that says so', () => {
        lounges('development', 'false');
        expect(loungesVisible()).toBe(false);
    });

    it('is shown in development and in tests without a word', () => {
        lounges('development', undefined);
        expect(loungesVisible()).toBe(true);
        lounges('test', undefined);
        expect(loungesVisible()).toBe(true);
    });
});
```

- [ ] **Step 2: Run it to see it fail**

Run: `npx vitest run src/shared/lib/__tests__/features.test.ts`
Expected: FAIL — `loungesVisible` is not exported.

- [ ] **Step 3: Write the switch**

Append to `src/shared/lib/features.ts`:

```ts
/**
 * Airport lounges (LoungePair) under the flight search results: built, and not shown in production
 * until LoungePair has confirmed the placement, which its affiliate terms ask for before anything
 * goes live.
 *
 * Read from `NEXT_PUBLIC_SHOW_LOUNGES`, by golf's rules above: `true` shows, `false` hides, and
 * unset hides on a production build (staging included) and shows in local development and tests.
 */
export function loungesVisible(): boolean {
    const shown = process.env.NEXT_PUBLIC_SHOW_LOUNGES;
    if (shown === 'true')  return true;
    if (shown === 'false') return false;
    return process.env.NODE_ENV !== 'production';
}
```

Append to `.env.example`:

```
# Airport lounges (LoungePair) under the flight results. Hidden on a production build unless
# "true": LoungePair confirms each placement before it goes live. Local development shows them.
# api-v2's LOUNGE_PROVIDER decides whether there are any lounges to show.
NEXT_PUBLIC_SHOW_LOUNGES=
```

- [ ] **Step 4: Run the test to see it pass**

Run: `npx vitest run src/shared/lib/__tests__/features.test.ts`
Expected: PASS, golf's tests included.

- [ ] **Step 5: Commit**

```bash
git add src/shared/lib/features.ts src/shared/lib/__tests__/features.test.ts .env.example
git commit -m "feat(lounges): NEXT_PUBLIC_SHOW_LOUNGES, hidden in production until LoungePair approves" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 6: app — the brand's tag, and which airports a search leaves from

**Repo:** app

**Files:**
- Create: `src/features/referrals/lib/loungepair.ts`
- Test: `src/features/referrals/__tests__/loungepair.test.ts`

- [ ] **Step 1: Write the failing test**

Create `src/features/referrals/__tests__/loungepair.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { loungeAirports, loungePairRef, withLoungePairRef } from '../lib/loungepair';

/**
 * LoungePair credits a pass to the brand whose tag the visit carried: `airango` for AirangGo,
 * `cheapestgo` for CheapestGo. A link without it earns nothing.
 */

describe('loungePairRef', () => {
    it('is airango on AirangGo, under its old name too', () => {
        expect(loungePairRef('AirangGo')).toBe('airango');
        expect(loungePairRef('GeomeeGo')).toBe('airango');
    });

    it('is cheapestgo on CheapestGo, and on a build that names no brand', () => {
        expect(loungePairRef('CheapestGo')).toBe('cheapestgo');
        expect(loungePairRef(undefined)).toBe('cheapestgo');
    });
});

describe('withLoungePairRef', () => {
    it('adds the brand tag to a LoungePair page', () => {
        expect(withLoungePairRef('https://www.loungepair.com/at/ICN/', 'CheapestGo'))
            .toBe('https://www.loungepair.com/at/ICN/?ref=cheapestgo');
        expect(withLoungePairRef('https://www.loungepair.com/at/ADL/some-lounge/', 'AirangGo'))
            .toBe('https://www.loungepair.com/at/ADL/some-lounge/?ref=airango');
    });

    it("replaces a tag that is not ours, and keeps the page's other parameters", () => {
        expect(withLoungePairRef('https://www.loungepair.com/at/ICN/?date=2027-01-12&ref=other', 'CheapestGo'))
            .toBe('https://www.loungepair.com/at/ICN/?date=2027-01-12&ref=cheapestgo');
    });
});

describe('loungeAirports', () => {
    const ONE_WAY = { origin: 'MNL', destination: 'ICN', returnDate: null };

    it('is the origin on a one-way trip', () => {
        expect(loungeAirports(ONE_WAY)).toEqual([{ code: 'MNL', leg: 'outbound' }]);
    });

    it('adds the destination, which the return leaves from, on a round trip', () => {
        expect(loungeAirports({ ...ONE_WAY, returnDate: '2027-01-20' })).toEqual([
            { code: 'MNL', leg: 'outbound' },
            { code: 'ICN', leg: 'return' },
        ]);
    });

    it('is none without a search', () => {
        expect(loungeAirports(null)).toEqual([]);
    });
});
```

- [ ] **Step 2: Run it to see it fail**

Run: `npx vitest run src/features/referrals/__tests__/loungepair.test.ts`
Expected: FAIL — cannot resolve `../lib/loungepair`.

- [ ] **Step 3: Write it**

Create `src/features/referrals/lib/loungepair.ts`:

```ts
import { canonicalBrandName } from '@/shared/lib/brand';
import type { ReferralFlightsQuery } from '../api/referral-flights.api';

/**
 * LoungePair, the airport lounge partner. It credits a pass to the brand whose `ref` tag the visit
 * carried (a first-party cookie, last click, no time window), so every link to it must leave with
 * the tag. The redirect page (`/go/loungepair`) is the only way out to LoungePair, and it is where
 * the tag is added (partner-redirect.tsx).
 *
 * The tag follows the deployment's brand, as api-v2's bookings do, not the brand preview.
 */
export function loungePairRef(brandName: string | null | undefined): 'cheapestgo' | 'airango' {
    return canonicalBrandName(brandName) === 'AirangGo' ? 'airango' : 'cheapestgo';
}

/** The LoungePair link with the brand's tag, in place of any other. */
export function withLoungePairRef(link: string, brandName: string | null | undefined): string {
    const url = new URL(link);
    url.searchParams.set('ref', loungePairRef(brandName));
    return url.toString();
}

/** Which way the traveller leaves an airport: on the way out, or on the way home. */
export type LoungeLeg = 'outbound' | 'return';

export interface LoungeAirport {
    code: string;
    leg: LoungeLeg;
}

/**
 * The airports the searched trip leaves from, in order: the origin, and on a round trip the
 * destination, which the return leaves from. A connection airport depends on the flight chosen,
 * which the search does not know, so none is included. No search, no airports.
 */
export function loungeAirports(
    query: Pick<ReferralFlightsQuery, 'origin' | 'destination' | 'returnDate'> | null,
): LoungeAirport[] {
    if (!query) return [];
    const airports: LoungeAirport[] = [{ code: query.origin, leg: 'outbound' }];
    if (query.returnDate && query.destination !== query.origin) airports.push({ code: query.destination, leg: 'return' });
    return airports;
}
```

- [ ] **Step 4: Run the test to see it pass**

Run: `npx vitest run src/features/referrals/__tests__/loungepair.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/features/referrals/lib/loungepair.ts src/features/referrals/__tests__/loungepair.test.ts
git commit -m "feat(lounges): LoungePair's tag per brand, and the airports a search leaves from" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 7: app — LoungePair as a partner; the redirect page tags its links

**Repo:** app

**Files:**
- Modify: `src/features/referrals/lib/partners.ts:1-23`
- Modify: `src/features/referrals/components/partner-redirect.tsx`
- Test: `src/features/referrals/__tests__/partners.test.ts`, `src/features/referrals/__tests__/partner-redirect.test.tsx`

- [ ] **Step 1: Write the failing tests**

(a) In `src/features/referrals/__tests__/partners.test.ts`, change the import line to:

```ts
import { REFERRAL_PARTNERS, isReferralPartner, isReferralPlacement, partnerLink, partnerRedirectHref } from '../lib/partners';
```

and append at the end of the file:

```ts
describe('LoungePair links', () => {
    it.each([
        'https://www.loungepair.com/',
        'https://www.loungepair.com/at/ICN/',
        'https://loungepair.com/at/ADL/adelaide-international-airport-domestic-departures-plaza-premium-lounge/',
    ])('takes %s', (link) => {
        expect(partnerLink('loungepair', link)).toBe(link);
    });

    it.each([
        ['plain http', 'http://www.loungepair.com/at/ICN/'],
        ['another host', 'https://evil.example/at/ICN/'],
        ['a host that only ends like it', 'https://notloungepair.com/at/ICN/'],
        ['its sign-up page', 'https://www.loungepair.com/account/signup'],
    ])('refuses %s', (_, link) => {
        expect(partnerLink('loungepair', link)).toBeNull();
    });

    it('is a partner the redirect page knows', () => {
        expect(isReferralPartner('loungepair')).toBe(true);
    });

    it('is credited by its own tag, the others through Travelpayouts', () => {
        expect(REFERRAL_PARTNERS.loungepair.tracking).toBe('ref');
        expect(REFERRAL_PARTNERS.aviasales.tracking).toBe('travelpayouts');
        expect(REFERRAL_PARTNERS.klook.tracking).toBe('travelpayouts');
    });
});
```

(b) In `src/features/referrals/__tests__/partner-redirect.test.tsx`, directly after the `vi.mock('@/features/landing/components/logo-wordmark', …)` line, add:

```ts
// The tag LoungePair credits follows the build's brand; these tests are a CheapestGo build.
vi.mock('@/shared/lib/brand', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/shared/lib/brand')>()),
    DEPLOYMENT_BRAND_NAME: 'CheapestGo',
}));
```

and append at the end of the file:

```ts
describe('the redirect to LoungePair', () => {
    const LOUNGE = 'https://www.loungepair.com/at/ICN/';
    const TAGGED = 'https://www.loungepair.com/at/ICN/?ref=cheapestgo';

    it('asks api-v2 nothing, and goes on the link with our tag once the page has been read', async () => {
        renderWithIntl(<PartnerRedirect partner="loungepair" to={LOUNGE} />);
        expect(screen.getByRole('heading', { name: 'Taking you to LoungePair…' })).toBeInTheDocument();

        await advance(REDIRECT_DELAY_MS - 1);
        expect(replace).not.toHaveBeenCalled();
        await advance(1);
        expect(replace).toHaveBeenCalledWith(TAGGED);
        expect(replace).toHaveBeenCalledTimes(1);
        expect(api.post).not.toHaveBeenCalled();
    });

    it('points "Continue" at the tagged link from the start', () => {
        renderWithIntl(<PartnerRedirect partner="loungepair" to={LOUNGE} />);
        expect(screen.getByRole('link', { name: 'Not moving? Continue to LoungePair' })).toHaveAttribute('href', TAGGED);
    });

    it('opens no LoungePair page it does not sell on', async () => {
        renderWithIntl(<PartnerRedirect partner="loungepair" to="https://www.loungepair.com/account/signup" />);
        expect(screen.getByRole('heading', { name: "This link can't be opened." })).toBeInTheDocument();
        await advance(REDIRECT_DELAY_MS);
        expect(replace).not.toHaveBeenCalled();
    });
});
```

- [ ] **Step 2: Run them to see them fail**

Run: `npx vitest run src/features/referrals/__tests__/partners.test.ts src/features/referrals/__tests__/partner-redirect.test.tsx`
Expected: the new tests FAIL (`loungepair` is not a partner; TypeScript-only errors do not stop vitest); the existing ones pass.

- [ ] **Step 3: Add LoungePair to the partners**

In `src/features/referrals/lib/partners.ts`, replace the first line

```ts
import { Plane, Ticket } from 'lucide-react';
```

with

```ts
import { Plane, Sofa, Ticket } from 'lucide-react';
```

and replace the whole doc comment and `REFERRAL_PARTNERS` constant (from `/**` above it through `} as const;`) with:

```ts
/**
 * The partners a referral offer can send someone to, where each may send them, and how each
 * credits the visit to us. The redirect page (`/go/[partner]`) opens only an https link on its
 * partner's own hosts and pages, so the page cannot be used to send anyone to an address of
 * someone else's choosing.
 *
 * `tracking`:
 * - `travelpayouts` (Aviasales, Klook): the redirect page asks api-v2 to make the link into a
 *   Travelpayouts one (POST /referrals/link), the only kind that counts. api-v2 holds the same
 *   hosts and pages for these (src/lib/referrals/links.ts) and converts nothing else.
 * - `ref` (LoungePair): the redirect page adds our brand's tag to the link itself
 *   (loungepair.ts). api-v2's lounge links keep to the same hosts and pages
 *   (src/lib/lounges/normalize.ts).
 *
 * Klook's pages are the ones the hotel search's Klook menu and section open (klook.ts): its hotel
 * search, its site search, a city's own pages, its airport transfers, and its home page for a
 * search that names no city. LoungePair's: its home page, and anything under an airport's page
 * (`/at/ICN/`, `/at/ICN/<lounge>/`).
 */
export const REFERRAL_PARTNERS = {
    aviasales: {
        name: 'Aviasales',
        icon: Plane,
        hosts: ['www.aviasales.com', 'aviasales.com'],
        paths: /^\/search\//,
        tracking: 'travelpayouts',
    },
    klook: {
        name: 'Klook',
        icon: Ticket,
        hosts: ['www.klook.com', 'klook.com'],
        paths: /^\/(?:$|hotels\/|search\/result\/|destination\/|airport-transfers\/)/,
        tracking: 'travelpayouts',
    },
    loungepair: {
        name: 'LoungePair',
        icon: Sofa,
        hosts: ['www.loungepair.com', 'loungepair.com'],
        paths: /^\/(?:$|at\/)/,
        tracking: 'ref',
    },
} as const;
```

- [ ] **Step 4: Tag LoungePair links on the redirect page**

In `src/features/referrals/components/partner-redirect.tsx`:

(a) Add to the imports, after the `LogoWordmark` import:

```ts
import { DEPLOYMENT_BRAND_NAME } from '@/shared/lib/brand';
import { withLoungePairRef } from '../lib/loungepair';
```

(b) In the doc comment above `export function PartnerRedirect`, directly after the paragraph that ends "…the click just is not counted.", add the paragraph:

```ts
 * LoungePair counts a visit by our brand's tag on its own link (`tracking: 'ref'`), so for it
 * nothing is asked: the page adds the tag and goes after REDIRECT_DELAY_MS.
 *
```

(c) Replace

```ts
    const name = REFERRAL_PARTNERS[partner].name;
    const PartnerIcon = REFERRAL_PARTNERS[partner].icon;
```

with

```ts
    const { name, icon: PartnerIcon, tracking } = REFERRAL_PARTNERS[partner];
    // The link as the partner should get it: LoungePair's with our brand's tag, which is what
    // credits the visit; the others' as they are, until api-v2's tracked link replaces them.
    const ownLink = link && tracking === 'ref' ? withLoungePairRef(link, DEPLOYMENT_BRAND_NAME) : link;
```

(d) Replace the first two lines of the effect

```ts
    useEffect(() => {
        if (!link) return;
```

with

```ts
    useEffect(() => {
        if (!link || !ownLink) return;
        if (tracking === 'ref') {
            // Nothing to ask api-v2 for: the tag on the link is what LoungePair counts.
            const timer = setTimeout(() => window.location.replace(ownLink), REDIRECT_DELAY_MS);
            return () => clearTimeout(timer);
        }
```

(e) Replace the effect's dependency line

```ts
    }, [link, partner, placement]);
```

with

```ts
    }, [link, ownLink, partner, placement, tracking]);
```

(f) In the "Continue" link, replace

```tsx
                            href={destination ?? link}
```

with

```tsx
                            href={destination ?? ownLink ?? link}
```

- [ ] **Step 5: Run the tests to see them pass**

Run: `npx vitest run src/features/referrals`
Expected: PASS, every referral test, old and new.

Run: `npm run type-check`
Expected: no errors.

- [ ] **Step 6: Commit**

```bash
git add src/features/referrals/lib/partners.ts src/features/referrals/components/partner-redirect.tsx src/features/referrals/__tests__/partners.test.ts src/features/referrals/__tests__/partner-redirect.test.tsx
git commit -m "feat(lounges): /go/loungepair leaves with our brand's ref tag, asking api-v2 nothing" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 8: app — the section's words, in four languages

**Repo:** app

**Files:**
- Modify: `src/locales/en.json`, `src/locales/ko.json`, `src/locales/ja.json`, `src/locales/zh.json` (end of `flights`)
- Modify: `src/locales/NEEDS_NATIVE_REVIEW.md` (append)
- Test: `src/locales/__tests__/lounges-keys.test.ts`

- [ ] **Step 1: Write the failing test**

Create `src/locales/__tests__/lounges-keys.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { createTranslator } from 'next-intl';
import en from '../en.json';
import ko from '../ko.json';
import ja from '../ja.json';
import zh from '../zh.json';

/**
 * The "Airport lounges" section under the flight results, in every language the storefront
 * serves. A missing key falls back to English mid-page; a translation that drops `{partner}`
 * names no one, where the point is to say whose site the pass is bought on. Wording not yet
 * checked by a speaker is listed in NEEDS_NATIVE_REVIEW.md.
 */

type Messages = Record<string, unknown>;
const LANGS: Array<[string, Messages]> = [['en', en], ['ko', ko], ['ja', ja], ['zh', zh]];

const read = (messages: Messages, path: string): unknown =>
    path.split('.').reduce<unknown>(
        (node, key) => (node && typeof node === 'object' ? (node as Record<string, unknown>)[key] : undefined),
        messages,
    );

/** Every key the section asks for, with its placeholders. */
const USED: Record<string, string[]> = {
    'flights.lounges.title': [],
    'flights.lounges.disclaimer': ['partner'],
    'flights.lounges.flyingOut': ['airport'],
    'flights.lounges.flyingHome': ['airport'],
    'flights.lounges.fromPrice': ['price'],
    'flights.lounges.seeAll': ['code', 'count'],
};

const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort();

describe.each(LANGS)('the airport lounge strings in %s', (_locale, messages) => {
    it.each(Object.entries(USED))('has %s, with its placeholders', (key, wanted) => {
        const text = read(messages, key);
        expect(typeof text, key).toBe('string');
        expect((text as string).trim(), key).not.toBe('');
        expect(placeholders(text as string), key).toEqual([...wanted].sort());
    });
});

describe('the airport lounge strings in English', () => {
    it('read as the design has them', () => {
        const t = createTranslator({ locale: 'en', messages: en, namespace: 'flights.lounges' });
        expect(t('title')).toBe('Airport lounges');
        expect(t('disclaimer', { partner: 'LoungePair' })).toBe('Booked and paid on LoungePair. Prices are confirmed there.');
        expect(t('flyingOut', { airport: 'Manila (MNL)' })).toBe('Flying out of Manila (MNL)');
        expect(t('flyingHome', { airport: 'Seoul (ICN)' })).toBe('Flying home from Seoul (ICN)');
        expect(t('fromPrice', { price: '$39' })).toBe('from $39');
        expect(t('seeAll', { count: 5, code: 'MNL' })).toBe('See all 5 lounges at MNL');
    });
});
```

- [ ] **Step 2: Run it to see it fail**

Run: `npx vitest run src/locales/__tests__/lounges-keys.test.ts`
Expected: FAIL — `flights.lounges.title` is not a string.

- [ ] **Step 3: Add the strings**

Each locale file's `flights` object ends with `referrals`, whose last entry is `redirect`. Add `lounges` after `referrals`, as the last key of `flights`.

`src/locales/en.json` — replace

```json
        "home": "Back to the home page"
      }
    }
  },
  "footer": {
```

with

```json
        "home": "Back to the home page"
      }
    },
    "lounges": {
      "title": "Airport lounges",
      "disclaimer": "Booked and paid on {partner}. Prices are confirmed there.",
      "flyingOut": "Flying out of {airport}",
      "flyingHome": "Flying home from {airport}",
      "fromPrice": "from {price}",
      "seeAll": "See all {count} lounges at {code}"
    }
  },
  "footer": {
```

`src/locales/ko.json` — replace

```json
        "home": "홈으로 돌아가기"
      }
    }
  },
  "footer": {
```

with

```json
        "home": "홈으로 돌아가기"
      }
    },
    "lounges": {
      "title": "공항 라운지",
      "disclaimer": "예약과 결제는 {partner}에서 진행되며, 요금은 해당 사이트에서 확정됩니다.",
      "flyingOut": "{airport} 출발",
      "flyingHome": "귀국편 {airport} 출발",
      "fromPrice": "{price}부터",
      "seeAll": "{code} 라운지 {count}곳 모두 보기"
    }
  },
  "footer": {
```

`src/locales/ja.json` — replace

```json
        "home": "ホームに戻る"
      }
    }
  },
  "footer": {
```

with

```json
        "home": "ホームに戻る"
      }
    },
    "lounges": {
      "title": "空港ラウンジ",
      "disclaimer": "ご予約とお支払いは{partner}で行います。料金はそちらで確定します。",
      "flyingOut": "{airport}発",
      "flyingHome": "復路 {airport}発",
      "fromPrice": "{price}〜",
      "seeAll": "{code}のラウンジ{count}件をすべて見る"
    }
  },
  "footer": {
```

`src/locales/zh.json` — replace

```json
        "home": "返回首页"
      }
    }
  },
  "footer": {
```

with

```json
        "home": "返回首页"
      }
    },
    "lounges": {
      "title": "机场贵宾室",
      "disclaimer": "在 {partner} 完成预订和付款，价格以该网站确认为准。",
      "flyingOut": "从 {airport} 出发",
      "flyingHome": "返程从 {airport} 出发",
      "fromPrice": "{price} 起",
      "seeAll": "查看 {code} 全部 {count} 个贵宾室"
    }
  },
  "footer": {
```

Append to `src/locales/NEEDS_NATIVE_REVIEW.md`:

```markdown

## Airport lounges — flight search (LoungePair)

The "Airport lounges" section under the flight results (`flights.lounges`). All by Claude
(2026-12-17). `{airport}` is "Manila (MNL)"; `{price}` is a formatted amount such as "$39".
`flights.lounges.disclaimer` repeats `hotels.referrals.disclaimer` word for word, listed above.

| Key | English | 한국어 | 日本語 | 中文 |
|-----|---------|--------|--------|------|
| `flights.lounges.title` | Airport lounges | 공항 라운지 | 空港ラウンジ | 机场贵宾室 |
| `flights.lounges.flyingOut` | Flying out of {airport} | {airport} 출발 | {airport}発 | 从 {airport} 出发 |
| `flights.lounges.flyingHome` | Flying home from {airport} | 귀국편 {airport} 출발 | 復路 {airport}発 | 返程从 {airport} 出发 |
| `flights.lounges.fromPrice` | from {price} | {price}부터 | {price}〜 | {price} 起 |
| `flights.lounges.seeAll` | See all {count} lounges at {code} | {code} 라운지 {count}곳 모두 보기 | {code}のラウンジ{count}件をすべて見る | 查看 {code} 全部 {count} 个贵宾室 |
```

- [ ] **Step 4: Run the test to see it pass**

Run: `npx vitest run src/locales/__tests__`
Expected: PASS, every locale test (the JSON still parses everywhere).

- [ ] **Step 5: Commit**

```bash
git add src/locales/en.json src/locales/ko.json src/locales/ja.json src/locales/zh.json src/locales/NEEDS_NATIVE_REVIEW.md src/locales/__tests__/lounges-keys.test.ts
git commit -m "feat(lounges): the Airport lounges section's words in en, ko, ja, zh" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 9: app — asking api-v2 for the trip's lounges

**Repo:** app

**Files:**
- Create: `src/features/referrals/api/lounges.api.ts`
- Create: `src/features/referrals/hooks/useLounges.ts`
- Create: `src/features/referrals/__tests__/lounge-fixtures.ts`
- Test: `src/features/referrals/__tests__/useLounges.test.tsx`

- [ ] **Step 1: Write the API types and call**

Create `src/features/referrals/api/lounges.api.ts`:

```ts
import { http } from '@/shared/lib/http';

/** One lounge as api-v2 answers it (POST /referrals/lounges). Links carry no tag yet. */
export interface Lounge {
    id: string;
    name: string;
    terminal: string | null;
    location: string | null;
    /** https only. */
    image: string | null;
    /** The headline ("from") price, in LoungePair's currency. */
    price: { amount: number; currency: string } | null;
    /** The lounge's LoungePair page. */
    url: string;
}

export interface AirportLounges {
    airport: string;
    city: string | null;
    /** The airport's LoungePair page, for "See all". */
    airportUrl: string;
    /** Cheapest first, unpriced last. */
    lounges: Lounge[];
}

export interface LoungesResponse {
    /** One per airport asked, in the order asked. */
    airports: AirportLounges[];
    partner: 'loungepair' | null;
    /** `live`: LoungePair's own; `mock`: made up, local only. */
    mode: 'live' | 'mock' | null;
}

/** The lounges at the airports a trip leaves from. LoungePair's credentials stay on the server. */
export function fetchLounges(airports: string[], signal?: AbortSignal): Promise<LoungesResponse> {
    return http.post<LoungesResponse>('/referrals/lounges', { airports }, { signal });
}
```

- [ ] **Step 2: Write the test fixtures**

Create `src/features/referrals/__tests__/lounge-fixtures.ts`:

```ts
import type { AirportLounges, Lounge, LoungesResponse } from '../api/lounges.api';

/** Lounge `n` at an airport: the first has a photo and a location, the rest neither. */
export const loungeAt = (code: string, n: number, over: Partial<Lounge> = {}): Lounge => ({
    id: `${code}-${n}`,
    name: `Lounge ${n}`,
    terminal: `Terminal ${n}`,
    location: n === 1 ? 'Airside, near gate 11' : null,
    image: n === 1 ? 'https://images.loungepair.com/1.jpg' : null,
    price: { amount: 30 + n, currency: 'USD' },
    url: `https://www.loungepair.com/at/${code}/lounge-${n}/`,
    ...over,
});

/** An airport with `count` lounges, cheapest first. */
export const airport = (code: string, city: string | null, count: number): AirportLounges => ({
    airport: code,
    city,
    airportUrl: `https://www.loungepair.com/at/${code}/`,
    lounges: Array.from({ length: count }, (_, i) => loungeAt(code, i + 1)),
});

export const answer = (...airports: AirportLounges[]): LoungesResponse =>
    ({ airports, partner: 'loungepair', mode: 'mock' });
```

- [ ] **Step 3: Write the failing hook test**

Create `src/features/referrals/__tests__/useLounges.test.tsx`:

```tsx
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { airport, answer } from './lounge-fixtures';

/**
 * The lounges at the airports the trip leaves from: asked once per trip, beside the flight search,
 * and never an error anyone sees. Nothing is asked where lounges are not shown.
 */

const api = vi.hoisted(() => ({ post: vi.fn() }));
vi.mock('@/shared/lib/http', () => ({ http: { get: vi.fn(), post: api.post, delete: vi.fn() } }));
const visible = vi.hoisted(() => ({ value: true }));
vi.mock('@/shared/lib/features', () => ({ loungesVisible: () => visible.value }));

import { useLounges } from '../hooks/useLounges';
import type { LoungeAirport } from '../lib/loungepair';

const ROUND_TRIP: LoungeAirport[] = [{ code: 'MNL', leg: 'outbound' }, { code: 'ICN', leg: 'return' }];

function renderLounges(airports: LoungeAirport[]) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
    return renderHook(() => useLounges(airports), {
        wrapper: ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
    });
}

let warn: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
    api.post.mockReset();
    visible.value = true;
    warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => warn.mockRestore());

describe('useLounges', () => {
    it("asks api-v2 once for the trip's airports, and answers those with lounges, in trip order, with their leg", async () => {
        api.post.mockResolvedValue(answer(airport('MNL', 'Manila', 2), airport('ICN', 'Seoul', 0)));
        const { result } = renderLounges(ROUND_TRIP);
        expect(result.current).toEqual({ status: 'loading' });

        await waitFor(() => expect(result.current.status).toBe('ready'));
        expect(api.post).toHaveBeenCalledTimes(1);
        expect(api.post).toHaveBeenCalledWith('/referrals/lounges', { airports: ['MNL', 'ICN'] }, expect.objectContaining({ signal: expect.any(AbortSignal) }));
        expect(result.current).toEqual({ status: 'ready', groups: [{ ...airport('MNL', 'Manila', 2), leg: 'outbound' }] });
    });

    it('is hidden when no airport has lounges', async () => {
        api.post.mockResolvedValue(answer(airport('MNL', 'Manila', 0), airport('ICN', 'Seoul', 0)));
        const { result } = renderLounges(ROUND_TRIP);
        await waitFor(() => expect(result.current).toEqual({ status: 'hidden' }));
    });

    it('is hidden, and says why in the console, when api-v2 fails', async () => {
        api.post.mockRejectedValue(new Error('offline'));
        const { result } = renderLounges(ROUND_TRIP);
        await waitFor(() => expect(result.current).toEqual({ status: 'hidden' }));
        expect(warn).toHaveBeenCalledWith('[lounges] airport lounges unavailable', expect.any(Error));
    });

    it('asks nothing without airports', () => {
        const { result } = renderLounges([]);
        expect(result.current).toEqual({ status: 'hidden' });
        expect(api.post).not.toHaveBeenCalled();
    });

    it('asks nothing where lounges are not shown', () => {
        visible.value = false;
        const { result } = renderLounges(ROUND_TRIP);
        expect(result.current).toEqual({ status: 'hidden' });
        expect(api.post).not.toHaveBeenCalled();
    });
});
```

- [ ] **Step 4: Run it to see it fail**

Run: `npx vitest run src/features/referrals/__tests__/useLounges.test.tsx`
Expected: FAIL — cannot resolve `../hooks/useLounges`.

- [ ] **Step 5: Write the hook**

Create `src/features/referrals/hooks/useLounges.ts`:

```ts
'use client';

import { useQuery } from '@tanstack/react-query';
import { loungesVisible } from '@/shared/lib/features';
import { fetchLounges, type AirportLounges } from '../api/lounges.api';
import type { LoungeAirport, LoungeLeg } from '../lib/loungepair';

/** Past this the section gives up: api-v2 gives LoungePair 5 seconds, and the rest is the trip. */
export const CLIENT_TIMEOUT_MS = 10_000;

/** An airport with lounges, and which way the traveller leaves it. */
export interface LoungeGroup extends AirportLounges {
    leg: LoungeLeg;
}

export type LoungesState =
    | { status: 'loading' }
    | { status: 'ready'; groups: LoungeGroup[] }
    /** Nothing to show: not shown here, no airports, none with lounges, or the call failed. */
    | { status: 'hidden' };

/**
 * The lounges at the airports a trip leaves from (`loungeAirports`), for the "Airport lounges"
 * section. Asked once per set of airports and kept half an hour: lounges do not change between
 * searches. A failure is logged and hides the section; it is not retried, and it is never an error
 * the traveller sees. Where lounges are not shown (`loungesVisible`) nothing is asked.
 */
export function useLounges(airports: LoungeAirport[]): LoungesState {
    const codes = airports.map(a => a.code);
    const enabled = codes.length > 0 && loungesVisible();
    const answer = useQuery({
        queryKey: ['lounges', codes],
        queryFn: async () => {
            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), CLIENT_TIMEOUT_MS);
            try {
                return await fetchLounges(codes, controller.signal);
            } catch (err) {
                console.warn('[lounges] airport lounges unavailable', err);
                throw err;
            } finally {
                clearTimeout(timer);
            }
        },
        enabled,
        staleTime: 30 * 60_000,
        gcTime: 60 * 60_000,
        retry: false,
        refetchOnWindowFocus: false,
        refetchOnReconnect: false,
    });

    if (!enabled || answer.isError) return { status: 'hidden' };
    if (answer.isPending) return { status: 'loading' };
    const groups = airports.flatMap((a): LoungeGroup[] => {
        const found = answer.data.airports?.find(g => g.airport === a.code);
        return found && found.lounges.length > 0 ? [{ ...found, leg: a.leg }] : [];
    });
    return groups.length > 0 ? { status: 'ready', groups } : { status: 'hidden' };
}
```

- [ ] **Step 6: Run the test to see it pass**

Run: `npx vitest run src/features/referrals/__tests__/useLounges.test.tsx`
Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add src/features/referrals/api/lounges.api.ts src/features/referrals/hooks/useLounges.ts src/features/referrals/__tests__/lounge-fixtures.ts src/features/referrals/__tests__/useLounges.test.tsx
git commit -m "feat(lounges): ask api-v2 for the lounges at the airports a trip leaves from" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 10: app — the lounge_clicked event

**Repo:** app

**Files:**
- Modify: `src/features/referrals/lib/analytics.ts`
- Test: `src/features/referrals/__tests__/analytics.test.ts`

- [ ] **Step 1: Write the failing test**

In `src/features/referrals/__tests__/analytics.test.ts`, change the import line to:

```ts
import { trackLoungeClicked, trackReferralLinkClicked, trackReferralMenuOpened } from '../lib/analytics';
```

and append at the end of the file:

```ts
describe('the lounge event', () => {
    it('pushes a click on a lounge, with its price as LoungePair gave it', () => {
        trackLoungeClicked({
            partner: 'loungepair', airport: 'MNL', leg: 'outbound', kind: 'lounge',
            loungeId: 'MNL-2', position: 2, price: 35, currency: 'USD',
        });
        expect(window.dataLayer).toEqual([{
            event: 'lounge_clicked', referral_partner: 'loungepair', airport: 'MNL', leg: 'outbound', kind: 'lounge',
            lounge_id: 'MNL-2', position: 2, price: 35, currency: 'USD',
        }]);
    });

    it('pushes a click on "See all", leaving out what it does not have', () => {
        trackLoungeClicked({
            partner: 'loungepair', airport: 'ICN', leg: 'return', kind: 'airport',
            loungeId: null, position: null, price: null, currency: null,
        });
        expect(window.dataLayer).toEqual([{
            event: 'lounge_clicked', referral_partner: 'loungepair', airport: 'ICN', leg: 'return', kind: 'airport',
        }]);
    });
});
```

- [ ] **Step 2: Run it to see it fail**

Run: `npx vitest run src/features/referrals/__tests__/analytics.test.ts`
Expected: FAIL — `trackLoungeClicked` is not a function.

- [ ] **Step 3: Add the event**

In `src/features/referrals/lib/analytics.ts`:

(a) In the file's top comment, after the `referral_link_clicked` lines, add:

```ts
 *   lounge_clicked          a LoungePair link under the flight results: a lounge, or "See all" for
 *                           an airport. LoungePair reports one tag per brand, so this is the only
 *                           count of which placement sends people there
```

(b) Replace

```ts
export type ReferralEventName = 'referral_section_shown' | 'referral_clicked' | 'referral_menu_opened' | 'referral_link_clicked';
```

with

```ts
export type ReferralEventName =
    | 'referral_section_shown' | 'referral_clicked' | 'referral_menu_opened' | 'referral_link_clicked' | 'lounge_clicked';
```

(c) Directly before `declare global {`, add:

```ts
/** A LoungePair link clicked under the flight results. */
export interface LoungeClicked {
    partner: string;
    /** The airport's IATA code. */
    airport: string;
    /** `outbound` or `return`. */
    leg: string;
    /** `lounge`: one lounge's row; `airport`: "See all" for the airport. */
    kind: 'lounge' | 'airport';
    loungeId: string | null;
    /** Where the row stood under its airport, from 1; null for "See all". */
    position: number | null;
    /** The "from" price as LoungePair gave it, before any conversion. */
    price: number | null;
    currency: string | null;
}
```

(d) Directly before `function push(`, add:

```ts
export function trackLoungeClicked(e: LoungeClicked): void {
    push('lounge_clicked', {
        referral_partner: e.partner,
        airport: e.airport,
        leg: e.leg,
        kind: e.kind,
        lounge_id: e.loungeId ?? undefined,
        position: e.position ?? undefined,
        price: e.price ?? undefined,
        currency: e.currency ?? undefined,
    });
}
```

- [ ] **Step 4: Run the test to see it pass**

Run: `npx vitest run src/features/referrals/__tests__/analytics.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/features/referrals/lib/analytics.ts src/features/referrals/__tests__/analytics.test.ts
git commit -m "feat(lounges): lounge_clicked, our only per-placement count for LoungePair" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 11: app — the Airport lounges section

**Repo:** app

**Files:**
- Create: `src/features/referrals/components/airport-lounges.tsx`
- Test: `src/features/referrals/__tests__/airport-lounges.test.tsx`

- [ ] **Step 1: Write the failing test**

Create `src/features/referrals/__tests__/airport-lounges.test.tsx`:

```tsx
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { renderWithIntl } from '@/shared/testing/renderWithIntl';
import { airport, answer, loungeAt } from './lounge-fixtures';

/**
 * "Airport lounges" under the flight results: LoungePair's lounges at each airport the trip leaves
 * from, three rows an airport at most, each opening LoungePair through our redirect page (which
 * adds the brand's tag). Not there at all while loading, without lounges, or when api-v2 fails.
 */

const api = vi.hoisted(() => ({ post: vi.fn() }));
vi.mock('@/shared/lib/http', () => ({ http: { get: vi.fn(async () => ({})), post: api.post, delete: vi.fn() } }));
vi.mock('@/shared/stores/search.store', () => ({ useUserCurrency: () => 'USD' }));
vi.mock('@/i18n/navigation', () => ({
    // next-intl's own, for `localePrefix: 'as-needed'`: English unprefixed, the rest under theirs.
    getPathname: ({ href, locale }: { href: string; locale: string }) => (locale === 'en' ? '' : `/${locale}`) + href,
}));
vi.mock('next/image', () => ({
    // eslint-disable-next-line @next/next/no-img-element
    default: ({ src, alt }: { src: string; alt: string }) => <img src={src} alt={alt} />,
}));

import { AirportLounges } from '../components/airport-lounges';

const ONE_WAY = {
    origin: 'MNL', destination: 'ICN', departureDate: '2027-01-12', returnDate: null,
    adults: 1, children: 0, infants: 0, cabinClass: 'economy', currency: 'USD',
};
const ROUND_TRIP = { ...ONE_WAY, returnDate: '2027-01-20' };

/** Lets React Query hand its answer to the component (it notifies on the next task). */
const settle = () => act(() => new Promise(resolve => setTimeout(resolve, 20)));

let warn: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
    api.post.mockReset();
    window.dataLayer = [];
    warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => warn.mockRestore());

describe('the Airport lounges section', () => {
    it('asks api-v2 for the airports the trip leaves from', async () => {
        api.post.mockResolvedValue(answer(airport('MNL', 'Manila', 2)));
        renderWithIntl(<AirportLounges query={ROUND_TRIP} />);
        await screen.findByRole('region', { name: 'Airport lounges' });
        expect(api.post).toHaveBeenCalledWith('/referrals/lounges', { airports: ['MNL', 'ICN'] }, expect.anything());
    });

    it('groups the lounges by airport, in trip order, saying which way the traveller is flying', async () => {
        api.post.mockResolvedValue(answer(airport('MNL', 'Manila', 2), airport('ICN', null, 1)));
        renderWithIntl(<AirportLounges query={ROUND_TRIP} />);
        await screen.findByRole('region', { name: 'Airport lounges' });
        expect(screen.getByText('Booked and paid on LoungePair. Prices are confirmed there.')).toBeInTheDocument();
        expect(screen.getAllByRole('heading', { level: 3 }).map(h => h.textContent)).toEqual([
            'Flying out of Manila (MNL)',
            'Flying home from ICN',
        ]);
    });

    it("shows three lounges an airport at most, then sends the rest to the airport's LoungePair page", async () => {
        api.post.mockResolvedValue(answer(airport('MNL', 'Manila', 5)));
        renderWithIntl(<AirportLounges query={ONE_WAY} />);
        await screen.findByRole('region', { name: 'Airport lounges' });
        expect(screen.getAllByRole('listitem')).toHaveLength(3);

        const seeAll = screen.getByRole('link', { name: /See all 5 lounges at MNL/ });
        const url = new URL(seeAll.getAttribute('href')!, 'https://cheapestgo.com');
        expect(url.pathname).toBe('/go/loungepair');
        expect(url.searchParams.get('to')).toBe('https://www.loungepair.com/at/MNL/');
    });

    it('has no "See all" with three lounges or fewer', async () => {
        api.post.mockResolvedValue(answer(airport('MNL', 'Manila', 3)));
        renderWithIntl(<AirportLounges query={ONE_WAY} />);
        await screen.findByRole('region', { name: 'Airport lounges' });
        expect(screen.queryByRole('link', { name: /See all/ })).toBeNull();
    });

    it('draws a lounge with its name, where it is, its price, and its photo or a sofa', async () => {
        api.post.mockResolvedValue(answer(airport('MNL', 'Manila', 2)));
        renderWithIntl(<AirportLounges query={ONE_WAY} />);

        const first = await screen.findByRole('link', { name: /Lounge 1/ });
        expect(within(first).getByText('Terminal 1 · Airside, near gate 11')).toBeInTheDocument();
        expect(within(first).getByText('from $31')).toBeInTheDocument();
        expect(first.querySelector('img')).toHaveAttribute('src', 'https://images.loungepair.com/1.jpg');

        const second = screen.getByRole('link', { name: /Lounge 2/ });
        expect(within(second).getByText('Terminal 2')).toBeInTheDocument();
        expect(second.querySelector('img')).toBeNull();
    });

    it('leaves the price out when LoungePair gives none', async () => {
        api.post.mockResolvedValue(answer({ ...airport('MNL', 'Manila', 0), lounges: [loungeAt('MNL', 1, { price: null })] }));
        renderWithIntl(<AirportLounges query={ONE_WAY} />);
        const row = await screen.findByRole('link', { name: /Lounge 1/ });
        expect(within(row).queryByText(/^from /)).toBeNull();
    });

    it('sends each lounge through our redirect page, in a new tab, marked sponsored', async () => {
        api.post.mockResolvedValue(answer(airport('MNL', 'Manila', 2)));
        renderWithIntl(<AirportLounges query={ONE_WAY} />);
        await screen.findByRole('region', { name: 'Airport lounges' });
        const links = screen.getAllByRole('link');
        expect(links).toHaveLength(2);
        links.forEach((link, i) => {
            const url = new URL(link.getAttribute('href')!, 'https://cheapestgo.com');
            expect(url.pathname).toBe('/go/loungepair');
            expect(url.searchParams.get('to')).toBe(`https://www.loungepair.com/at/MNL/lounge-${i + 1}/`);
            expect(link).toHaveAttribute('target', '_blank');
            expect(link).toHaveAttribute('rel', 'sponsored noopener');
            expect(link).toHaveTextContent('(opens in a new tab)');
        });
    });

    it('reports a click on a lounge and on "See all"', async () => {
        api.post.mockResolvedValue(answer(airport('MNL', 'Manila', 4)));
        renderWithIntl(<AirportLounges query={ONE_WAY} />);
        fireEvent.click(await screen.findByRole('link', { name: /Lounge 2/ }));
        fireEvent.click(screen.getByRole('link', { name: /See all/ }));
        expect(window.dataLayer).toEqual([
            {
                event: 'lounge_clicked', referral_partner: 'loungepair', airport: 'MNL', leg: 'outbound', kind: 'lounge',
                lounge_id: 'MNL-2', position: 2, price: 32, currency: 'USD',
            },
            { event: 'lounge_clicked', referral_partner: 'loungepair', airport: 'MNL', leg: 'outbound', kind: 'airport' },
        ]);
    });

    it('is not there when no airport has lounges', async () => {
        api.post.mockResolvedValue(answer(airport('MNL', 'Manila', 0)));
        const { container } = renderWithIntl(<AirportLounges query={ONE_WAY} />);
        await waitFor(() => expect(api.post).toHaveBeenCalled());
        await settle();
        expect(container).toBeEmptyDOMElement();
    });

    it('is not there when api-v2 fails', async () => {
        api.post.mockRejectedValue(new Error('offline'));
        const { container } = renderWithIntl(<AirportLounges query={ONE_WAY} />);
        await waitFor(() => expect(api.post).toHaveBeenCalled());
        await settle();
        expect(container).toBeEmptyDOMElement();
    });

    it('asks nothing, and is not there, without a search', () => {
        const { container } = renderWithIntl(<AirportLounges query={null} />);
        expect(container).toBeEmptyDOMElement();
        expect(api.post).not.toHaveBeenCalled();
    });
});
```

- [ ] **Step 2: Run it to see it fail**

Run: `npx vitest run src/features/referrals/__tests__/airport-lounges.test.tsx`
Expected: FAIL — cannot resolve `../components/airport-lounges`.

- [ ] **Step 3: Write the section**

Create `src/features/referrals/components/airport-lounges.tsx`:

```tsx
'use client';

import React, { useId } from 'react';
import Image from 'next/image';
import { useLocale, useTranslations } from 'next-intl';
import { ExternalLink, Sofa } from 'lucide-react';
import type { Locale } from '@/i18n/routing';
import { cn } from '@/shared/lib/cn';
import { convertForDisplay } from '@/shared/lib/currency';
import { useLiveRates } from '@/shared/lib/use-live-rates';
import { useUserCurrency } from '@/shared/stores/search.store';
import type { Lounge } from '../api/lounges.api';
import type { ReferralFlightsQuery } from '../api/referral-flights.api';
import { useLounges, type LoungeGroup } from '../hooks/useLounges';
import { trackLoungeClicked } from '../lib/analytics';
import { loungeAirports } from '../lib/loungepair';
import { REFERRAL_PARTNERS, partnerRedirectHref } from '../lib/partners';

/** Rows an airport shows before "See all": enough to compare, not enough to push the page down. */
export const ROWS_PER_AIRPORT = 3;

const PARTNER = 'loungepair' as const;

/**
 * "Airport lounges": LoungePair's lounges at the airports the searched trip leaves from, under the
 * flight results and the "Recommended Referrals", and outside both: their sorting, filters and
 * "Show more" never reach it. Compact rows (photo, name, terminal and location, "from" price), at
 * most ROWS_PER_AIRPORT an airport, then "See all" for the airport's LoungePair page.
 *
 * Every link opens our "Taking you to LoungePair…" page in a new tab, which adds the brand's tag
 * LoungePair credits (partner-redirect.tsx). Nothing is drawn while api-v2 answers, when no
 * airport has lounges, or when it fails: the section sits below the fold, so it has no skeleton
 * to jump around, and it is never something the traveller came for.
 */
export function AirportLounges({ query, className }: { query: ReferralFlightsQuery | null; className?: string }) {
    const t = useTranslations('flights.lounges');
    const headingId = useId();
    const state = useLounges(loungeAirports(query));

    if (state.status !== 'ready') return null;

    return (
        <section aria-labelledby={headingId} className={cn('w-full', className)}>
            {/* The referrals section's heading, at the same sizes. */}
            <div className="mb-4 md:mb-5">
                <h2 id={headingId} className="text-base font-bold text-slate-900 md:text-2xl dark:text-slate-50">{t('title')}</h2>
                <p className="mt-0.5 text-[11px] text-slate-500 md:text-sm dark:text-white/55">
                    {t('disclaimer', { partner: REFERRAL_PARTNERS[PARTNER].name })}
                </p>
            </div>
            <div className="space-y-6">
                {state.groups.map(group => <AirportGroup key={group.airport} group={group} />)}
            </div>
        </section>
    );
}

/** One airport: which way the traveller leaves it, its cheapest lounges, and "See all". */
function AirportGroup({ group }: { group: LoungeGroup }) {
    const t = useTranslations('flights.lounges');
    const tAll = useTranslations();
    const locale = useLocale() as Locale;
    // Prices in the currency the page prints, once the rates are live; LoungePair's until then.
    const userCurrency = useUserCurrency();
    useLiveRates();

    const where = group.city ? `${group.city} (${group.airport})` : group.airport;
    const newTab = <span className="sr-only">{' '}{tAll('flights.referrals.opensNewTab')}</span>;

    const fromPrice = (lounge: Lounge): string | null => {
        if (!lounge.price) return null;
        const shown = convertForDisplay(lounge.price.amount, lounge.price.currency, userCurrency);
        const figure = new Intl.NumberFormat(locale, {
            style: 'currency', currency: shown.currency, minimumFractionDigits: 0, maximumFractionDigits: 0,
        }).format(shown.amount);
        return t('fromPrice', { price: figure });
    };

    const reportClick = (lounge: Lounge | null, position: number | null) => () => trackLoungeClicked({
        partner: PARTNER,
        airport: group.airport,
        leg: group.leg,
        kind: lounge ? 'lounge' : 'airport',
        loungeId: lounge?.id ?? null,
        position,
        price: lounge?.price?.amount ?? null,
        currency: lounge?.price?.currency ?? null,
    });

    return (
        <div>
            <h3 className="mb-2 text-[13px] font-semibold text-slate-700 md:text-sm dark:text-white/80">
                {t(group.leg === 'outbound' ? 'flyingOut' : 'flyingHome', { airport: where })}
            </h3>
            <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white dark:divide-white/5 dark:border-white/10 dark:bg-slate-900">
                {group.lounges.slice(0, ROWS_PER_AIRPORT).map((lounge, i) => {
                    const meta = [lounge.terminal, lounge.location].filter(Boolean).join(' · ');
                    const price = fromPrice(lounge);
                    return (
                        <li key={lounge.id}>
                            <a
                                href={partnerRedirectHref(PARTNER, lounge.url, locale)}
                                target="_blank"
                                rel="sponsored noopener"
                                onClick={reportClick(lounge, i + 1)}
                                className="flex items-center gap-3 p-3 transition-colors hover:bg-slate-50 md:p-4 dark:hover:bg-white/5"
                            >
                                <span className="relative flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-slate-100 dark:bg-white/10">
                                    {lounge.image
                                        ? <Image src={lounge.image} alt="" fill sizes="56px" className="object-cover" />
                                        : <Sofa aria-hidden className="size-6 text-slate-400 dark:text-white/40" />}
                                </span>
                                <span className="min-w-0 flex-1">
                                    <span className="block truncate text-[15px] font-semibold text-slate-900 dark:text-slate-50">{lounge.name}</span>
                                    {meta && <span className="mt-0.5 block truncate text-[12px] text-slate-500 dark:text-white/60">{meta}</span>}
                                </span>
                                {price && <span className="shrink-0 text-[13px] font-semibold text-slate-900 dark:text-slate-50">{price}</span>}
                                <ExternalLink aria-hidden className="size-4 shrink-0 text-slate-400 dark:text-white/40" />
                                {newTab}
                            </a>
                        </li>
                    );
                })}
            </ul>
            {group.lounges.length > ROWS_PER_AIRPORT && (
                <a
                    href={partnerRedirectHref(PARTNER, group.airportUrl, locale)}
                    target="_blank"
                    rel="sponsored noopener"
                    onClick={reportClick(null, null)}
                    className="mt-2 inline-flex items-center gap-1 text-sm font-medium text-blue-600 underline-offset-2 hover:underline dark:text-blue-400"
                >
                    {t('seeAll', { count: group.lounges.length, code: group.airport })}
                    <ExternalLink aria-hidden className="size-3.5" />
                    {newTab}
                </a>
            )}
        </div>
    );
}
```

- [ ] **Step 4: Run the test to see it pass**

Run: `npx vitest run src/features/referrals/__tests__/airport-lounges.test.tsx`
Expected: PASS.

Run: `npm run type-check`
Expected: no errors.

- [ ] **Step 5: Commit**

```bash
git add src/features/referrals/components/airport-lounges.tsx src/features/referrals/__tests__/airport-lounges.test.tsx
git commit -m "feat(lounges): the Airport lounges section, three compact rows an airport" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 12: app — the section under the flight results

**Repo:** app

**Files:**
- Modify: `src/app/[locale]/flights/search/flight-search-client.tsx` (the import at line 20; the two `RecommendedReferrals` at lines 623 and 752)
- Test: `src/__tests__/flight-search-page.test.tsx`

- [ ] **Step 1: Write the failing test**

In `src/__tests__/flight-search-page.test.tsx`:

(a) Directly after the `vi.mock('@/features/referrals/components/recommended-referrals', …)` block, add:

```tsx
vi.mock('@/features/referrals/components/airport-lounges', () => ({
    AirportLounges: ({ query }: { query: unknown }) => (
        <div data-testid="airport-lounges" data-query={JSON.stringify(query)} />
    ),
}));
```

(b) Append at the end of the file:

```tsx
describe('the Airport lounges section', () => {
    const loungeQuery = () => JSON.parse(screen.getByTestId('airport-lounges').dataset.query ?? 'null');

    it('comes after the Recommended Referrals', async () => {
        renderPage();
        await screen.findAllByText('Yesterday Air', undefined, SHOWN);
        const referrals = screen.getByTestId('recommended-referrals');
        const lounges = screen.getByTestId('airport-lounges');
        expect(referrals.compareDocumentPosition(lounges) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    it('is given the search the referrals are given', async () => {
        renderPage();
        await screen.findAllByText('Yesterday Air', undefined, SHOWN);
        expect(loungeQuery()).toEqual(JSON.parse(screen.getByTestId('recommended-referrals').dataset.query ?? 'null'));
    });

    it('stays when the airlines could not answer, under the referrals', async () => {
        post.mockImplementation(async (path: string) => {
            if (path === '/api/flights/search') return { offers: [], providersFailed: true };
            throw new Error(`unexpected POST ${path}`);
        });
        renderPage();
        expect(await screen.findByText(/could not reach the airlines/i, undefined, SHOWN)).toBeInTheDocument();
        expect(loungeQuery()).toMatchObject({ origin: 'MNL', destination: 'NRT' });
    });
});
```

- [ ] **Step 2: Run it to see it fail**

Run: `npx vitest run src/__tests__/flight-search-page.test.tsx`
Expected: the three new tests FAIL — no `airport-lounges` element; the rest pass.

- [ ] **Step 3: Render the section**

In `src/app/[locale]/flights/search/flight-search-client.tsx`:

(a) Directly after `import { RecommendedReferrals } from '@/features/referrals/components/recommended-referrals';`, add:

```tsx
import { AirportLounges } from '@/features/referrals/components/airport-lounges';
```

(b) Replace

```tsx
                    {failed && <RecommendedReferrals query={referralQuery} className="mt-2" />}
```

with

```tsx
                    {failed && <RecommendedReferrals query={referralQuery} className="mt-2" />}
                    {/* The lounges at the airports the trip leaves from stand too. */}
                    {failed && <AirportLounges query={referralQuery} className="mt-8" />}
```

(c) Replace

```tsx
                                <RecommendedReferrals query={referralQuery} className="mt-8" />
```

with

```tsx
                                <RecommendedReferrals query={referralQuery} className="mt-8" />
                                {/* Under the referrals, and as apart from Duffel's offers as they are. */}
                                <AirportLounges query={referralQuery} className="mt-8" />
```

- [ ] **Step 4: Run the tests to see them pass**

Run: `npx vitest run src/__tests__/flight-search-page.test.tsx`
Expected: PASS, old and new.

- [ ] **Step 5: Commit**

```bash
git add "src/app/[locale]/flights/search/flight-search-client.tsx" src/__tests__/flight-search-page.test.tsx
git commit -m "feat(lounges): Airport lounges under the flight results and the referrals" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 13: Both repos — the whole suite, then by hand

**Repo:** api, then app

- [ ] **Step 1: api checks**

Run, in api: `npm run type-check`, then `npm run lint`, then `npm test`
Expected: no type errors, no new lint errors, every test passes. A test that needs `DATABASE_URL` may skip itself; that is not a failure.

- [ ] **Step 2: app checks**

Run, in app: `npm run type-check`, then `npm run lint`, then `npm test`
Expected: no type errors, no new lint errors, every test passes.

- [ ] **Step 3: Run both with made-up lounges**

In api's `.env`, set `LOUNGE_PROVIDER=mock`, and start it (`npm run dev`). Start the app in development (`npm run dev`, or the port and dist dir the repo's local QA notes give); development shows lounges without `NEXT_PUBLIC_SHOW_LOUNGES`.

- [ ] **Step 4: Look at it**

1. Search a round trip Manila → Seoul Incheon. Under the flight results and the "Recommended Referrals": "Airport lounges", "Flying out of Manila (MNL)" with three rows (Terrace, Garden, Skyline: cheapest first) and "See all 5 lounges at MNL"; "Flying home from Seoul (ICN)" with two rows and no "See all".
2. Every row has the sofa tile (the mock has no photos), the name, "Terminal …" and a location where it has one, and "from …"; Runway Lounge, unpriced, is not among the first three.
3. Search a round trip Manila → Los Angeles: only the Manila group (the mock has nothing at LAX). Search one-way Los Angeles → Manila: no section at all. Search one-way Manila → Seoul: only the Manila group, no "Flying home".
4. Click a row: a new tab says "Taking you to LoungePair…", then opens `https://www.loungepair.com/at/MNL/?ref=cheapestgo`. Check the address bar for the tag.
5. A 375px-wide window: rows fit, the name is cut with an ellipsis rather than wrapping, the price stays on the right.
6. Dark mode, and `/ko/flights/search…`: Korean headings, prices in the page's currency once rates load.
7. Stop api-v2 and search again: no section, no error on the page.
8. A production build without `NEXT_PUBLIC_SHOW_LOUNGES` (`npm run build && npm start`): no section, and no request to `/referrals/lounges` in the network tab.

- [ ] **Step 5: Put the settings back**

Set api's `.env` back to `LOUNGE_PROVIDER=off` unless you want the made-up lounges locally. Nothing to commit.

---

## After this plan: the real LoungePair provider

Not part of this plan: it needs LoungePair's API docs, which have not arrived. When they do, write a short plan of its own:

1. If the docs do not say, ask LoungePair: how to authenticate, the rate limit, how long an answer may be cached, whether the price can be asked in a currency, and that the image may be shown from their servers.
2. api: add `loungepair` to `LOUNGE_PROVIDER` and its credentials to `src/config.ts` and `.env.example`; create `src/lib/lounges/loungepair.ts`, a `LoungeProvider` (`mode: 'live'`) that maps their answer onto `Lounge`, tested against a saved real response in `src/__tests__/fixtures/`; return it from `loungeProvider()`. `safeLounges`, the service, the route and the app stay as they are. If their lounge links are not under `/at/`, widen `LOUNGEPAIR_PATHS` (api) and `REFERRAL_PARTNERS.loungepair.paths` (app) together. Lower `CACHE_TTL_SECONDS` if their terms ask.
3. Turn it on on staging, compare with loungepair.com, and send LoungePair a screenshot of the section as the placement proposal they asked for.
4. Once they approve, set `NEXT_PUBLIC_SHOW_LOUNGES=true` on the production builds of both brands.
