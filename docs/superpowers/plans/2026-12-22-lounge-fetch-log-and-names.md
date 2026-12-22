# Lounge fetch log and names on the cards — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every LoungePair fetch, failures and dropped offers included, is written to the server log and kept 15 minutes in Redis for a new admin page; the lounge cards show each lounge's name.

**Architecture:** api-v2's provider and cleaning step report what they drop and why; the lounge service writes the server log lines and hands each fetch to a small Redis-backed log (`fetchLog.ts`, a sorted set trimmed to 15 minutes and 500 entries); a self-guarded admin router serves it. app-v2 gets an admin page under Integrations that reads it, and the shared lounge card gains a name line.

**Tech Stack:** api-v2: Express 4, zod, ioredis, winston, vitest. app-v2: Next.js 15, React 18, Tailwind 4, lucide-react, vitest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-22-lounge-fetch-log-and-names-design.md`

**Repos and branches:** both on `feat/airport-lounges`:
- api-v2: `c:\Users\USER\Documents\GitHub\cheapestgo-api-v2-nearby` (Tasks 1–5)
- app-v2: `c:\Users\USER\Documents\GitHub\cheapestgo-app-v2-nearby` (Tasks 6–9)

**Commits** end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

---

## File map

**api-v2**

| File | Change |
|---|---|
| `src/lib/lounges/types.ts` | `DROP_REASONS`, `DropReason`, `DroppedOffer`, `ProviderLounges`; `LoungeProvider.airportLounges` answers `ProviderLounges` |
| `src/lib/lounges/normalize.ts` | `sortOutLounges` (kept and dropped, with reasons); `safeLounges` becomes its `lounges` |
| `src/lib/lounges/loungepair.ts` | answers `{ lounges, dropped }`; `pausedUntilDate()`; no logging of its own |
| `src/lib/lounges/mock.ts` | answers `{ lounges, dropped: [] }`; Manila's "Transit Showers" (bad link); HKG fails |
| `src/lib/lounges/fetchLog.ts` | **new**: `recordFetch`, `recentFetches`, `LoungeFetch`, `KEEP_MS`, `KEEP_MAX` |
| `src/lib/lounges/provider.ts` | `loungeProviderState()` |
| `src/services/lounges.service.ts` | server log lines per lounge and per drop; `recordFetch` for every fetch |
| `src/routes/admin-lounges.route.ts` | **new**: `GET /log` |
| `src/routes/index.ts` | mount `/admin/lounges` above `/admin` |
| Tests | `lounges.normalize`, `lounges.loungepair`, `lounges.provider`, `lounges.service`, **new** `lounges.fetchLog`, **new** `adminLounges.route`, `admin.mount.order` |

**app-v2**

| File | Change |
|---|---|
| `src/features/referrals/components/airport-lounges.tsx` | the name line on every card |
| `src/features/admin/api/lounge-log.api.ts` | **new**: types and `adminLoungesApi.log()` |
| `src/features/admin/components/lounge-log-view.tsx` | **new**: the page's content |
| `src/app/admin/(dashboard)/loungepair/page.tsx` | **new** |
| `src/features/admin/components/admin-sidebar.tsx` | "LoungePair" under Integrations |
| Tests | `airport-lounges.test.tsx`; **new** `lounge-log-view.test.tsx`; `admin-sidebar.test.tsx` (unchanged, must still pass) |

---

## Task 1: Why an offer is dropped (api-v2)

**Files:**
- Modify: `src/lib/lounges/types.ts`
- Modify: `src/lib/lounges/normalize.ts`
- Test: `src/__tests__/lounges.normalize.test.ts`

- [ ] **Step 1: Write the failing tests** — append to `src/__tests__/lounges.normalize.test.ts`, and change its import line to `import { loungePairAirportUrl, safeLounges, sortOutLounges } from '@/lib/lounges/normalize';`

```ts
describe('sortOutLounges', () => {
    it('keeps the good ones, cheapest first, and drops none', () => {
        expect(sortOutLounges([lounge({ id: 'a', price: { amount: 40, currency: 'USD' } }), lounge({ id: 'b' })]))
            .toEqual({ lounges: [lounge({ id: 'b' }), lounge({ id: 'a', price: { amount: 40, currency: 'USD' } })], dropped: [] });
    });

    it.each([
        ['no id', { id: '' }, { id: null, name: 'Garden Lounge', reason: 'no_id', detail: null }],
        ['no name', { name: ' ' }, { id: 'l1', name: null, reason: 'no_name', detail: null }],
        ['a kind we cannot name', { kind: 'casino' as never }, { id: 'l1', name: 'Garden Lounge', reason: 'unknown_kind', detail: 'casino' }],
        ['no kind', { kind: undefined as never }, { id: 'l1', name: 'Garden Lounge', reason: 'unknown_kind', detail: null }],
        ['plain http', { url: 'http://www.loungepair.com/at/MNL/' }, { id: 'l1', name: 'Garden Lounge', reason: 'bad_link', detail: 'not https' }],
        ['another host', { url: 'https://evil.example/at/MNL/' }, { id: 'l1', name: 'Garden Lounge', reason: 'bad_link', detail: 'evil.example' }],
        ['a login in the address', { url: 'https://www.loungepair.com@evil.example/at/MNL/' }, { id: 'l1', name: 'Garden Lounge', reason: 'bad_link', detail: 'a login in the address' }],
        ['another page of theirs', { url: 'https://www.loungepair.com/account/signup' }, { id: 'l1', name: 'Garden Lounge', reason: 'bad_link', detail: 'another page: /account/signup' }],
        ['not a URL', { url: 'garden-lounge' }, { id: 'l1', name: 'Garden Lounge', reason: 'bad_link', detail: 'not a URL' }],
        ['no link', { url: undefined as never }, { id: 'l1', name: 'Garden Lounge', reason: 'bad_link', detail: 'no link' }],
    ])('says why it dropped one with %s', (_label, over, why) => {
        expect(sortOutLounges([lounge(over)])).toEqual({ lounges: [], dropped: [why] });
    });

    it('says a second with the same id is a duplicate', () => {
        expect(sortOutLounges([lounge(), lounge({ name: 'Garden Lounge (again)' })]).dropped)
            .toEqual([{ id: 'l1', name: 'Garden Lounge (again)', reason: 'duplicate', detail: null }]);
    });

    it('is what safeLounges keeps', () => {
        const raw = [lounge(), lounge({ id: 'x', url: 'https://evil.example/' })];
        expect(safeLounges(raw)).toEqual(sortOutLounges(raw).lounges);
    });
});
```

- [ ] **Step 2: Run them to see them fail**

Run (in api-v2): `npx vitest run src/__tests__/lounges.normalize.test.ts`
Expected: FAIL, `sortOutLounges is not a function`.

- [ ] **Step 3: Add the types** — in `src/lib/lounges/types.ts`, after the `Lounge` interface:

```ts
/** Why an offer a provider sent never reached our pages (lounges.service.ts logs each one). */
export const DROP_REASONS = ['unreadable', 'unknown_kind', 'no_id', 'no_name', 'bad_link', 'duplicate'] as const;
export type DropReason = (typeof DROP_REASONS)[number];

export interface DroppedOffer {
    /** The partner's id for it, when it sent one we can read. */
    id: string | null;
    /** Its name, when it sent one we can read. */
    name: string | null;
    reason: DropReason;
    /** What was wrong, in a few words: the fields that failed, the partner's type, the link's host. */
    detail: string | null;
}

/** One airport's offers as a provider answers them: those it could map, and those it could not. */
export interface ProviderLounges {
    lounges: Lounge[];
    dropped: DroppedOffer[];
}
```

- [ ] **Step 4: Write `sortOutLounges`** — in `src/lib/lounges/normalize.ts`, change the import to

```ts
import {
    LOUNGE_ACCESS, LOUNGE_KINDS,
    type DropReason, type DroppedOffer, type Lounge, type LoungeAccess, type LoungeKind, type LoungePrice, type ProviderLounges,
} from '@/lib/lounges/types';
```

add after `loungePairPage`:

```ts
/** Why a link is not a LoungePair page, in a few words for the log. */
function linkTrouble(raw: unknown): string {
    if (typeof raw !== 'string') return 'no link';
    let url: URL;
    try {
        url = new URL(raw);
    } catch {
        return 'not a URL';
    }
    if (url.protocol !== 'https:') return 'not https';
    if (url.username || url.password) return 'a login in the address';
    if (!LOUNGEPAIR_HOSTS.includes(url.hostname)) return url.hostname;
    return `another page: ${url.pathname}`;
}
```

and replace the whole `safeLounges` function (and its doc comment) with:

```ts
/**
 * A provider's lounges, cleaned: one without an id, a name, a kind we can name or a LoungePair page
 * is dropped, as is a second with the same id, each with the reason; who can get to one is
 * `departures` unless it says otherwise. The rest come back cheapest first, unpriced last.
 */
export function sortOutLounges(raw: Lounge[]): ProviderLounges {
    const seen = new Set<string>();
    const kept: Lounge[] = [];
    const dropped: DroppedOffer[] = [];
    for (const lounge of raw) {
        const id = words(lounge.id);
        const name = words(lounge.name);
        const kind = kindOf(lounge.kind);
        const url = loungePairPage(lounge.url);
        const drop = (reason: DropReason, detail: string | null = null) => dropped.push({ id, name, reason, detail });
        if (!id) drop('no_id');
        else if (!name) drop('no_name');
        else if (!kind) drop('unknown_kind', typeof lounge.kind === 'string' ? lounge.kind : null);
        else if (!url) drop('bad_link', linkTrouble(lounge.url));
        else if (seen.has(id)) drop('duplicate');
        else {
            seen.add(id);
            kept.push({
                id,
                name,
                kind,
                terminal: words(lounge.terminal),
                location: words(lounge.location),
                image: httpsUrl(lounge.image)?.toString() ?? null,
                price: price(lounge.price),
                serves: lounge.serves === 'international' || lounge.serves === 'domestic' ? lounge.serves : null,
                access: accessOf(lounge.access),
                url,
            });
        }
    }
    return { lounges: kept.sort(cheapestFirst), dropped };
}

/** The lounges `sortOutLounges` keeps. */
export function safeLounges(raw: Lounge[]): Lounge[] {
    return sortOutLounges(raw).lounges;
}
```

- [ ] **Step 5: Run the tests**

Run: `npx vitest run src/__tests__/lounges.normalize.test.ts`
Expected: PASS (every old `safeLounges` test too).

- [ ] **Step 6: Commit**

```bash
git add src/lib/lounges/types.ts src/lib/lounges/normalize.ts src/__tests__/lounges.normalize.test.ts
git commit -m "feat(lounges): say why each dropped offer was dropped"
```

---

## Task 2: Providers answer what they dropped (api-v2)

**Files:**
- Modify: `src/lib/lounges/types.ts` (`LoungeProvider`)
- Modify: `src/lib/lounges/loungepair.ts`
- Modify: `src/lib/lounges/mock.ts`
- Modify: `src/services/lounges.service.ts` (`ask` only)
- Test: `src/__tests__/lounges.loungepair.test.ts`, `src/__tests__/lounges.provider.test.ts`, `src/__tests__/lounges.service.test.ts`

- [ ] **Step 1: Write the failing provider tests** — in `src/__tests__/lounges.loungepair.test.ts`:

Change the `answered` helper so the mapping tests keep reading a list:

```ts
    const answered = async (...entries: unknown[]) => {
        answerAirports(airportAnswer(...entries));
        return (await provider.airportLounges('MNL', signal)).lounges;
    };
```

Change the four direct expectations that read a list: in "tries once more with a new token", "asks nothing for as long as a spent rate limit says" and "fails, without a pause, when LoungePair is broken", `expect(await provider.airportLounges('MNL', signal)).toHaveLength(1)` becomes `expect((await provider.airportLounges('MNL', signal)).lounges).toHaveLength(1)`.

Replace the test `'drops an entry it cannot read, says which fields, and keeps the others'` with:

```ts
    it('drops an entry it cannot read, with the fields that failed and what it could read of it', async () => {
        answerAirports(airportAnswer(experience({ url: undefined }), experience({ slug: 'b' }), 42));
        const { lounges, dropped } = await provider.airportLounges('MNL', signal);
        expect(lounges.map(l => l.id)).toEqual(['b']);
        expect(dropped).toEqual([
            { id: 'example-airport-terminal-1-garden-lounge', name: 'Garden Lounge', reason: 'unreadable', detail: 'url' },
            { id: null, name: null, reason: 'unreadable', detail: expect.any(String) },
        ]);
        expect(log.warn).not.toHaveBeenCalled();
    });

    it('drops a kind we cannot name, saying which', async () => {
        answerAirports(airportAnswer(experience({ type: 'PARKING' })));
        expect((await provider.airportLounges('MNL', signal)).dropped).toEqual([
            { id: 'example-airport-terminal-1-garden-lounge', name: 'Garden Lounge', reason: 'unknown_kind', detail: 'PARKING' },
        ]);
    });

    it('says until when it is not asking, and nothing once it may ask again', async () => {
        vi.useFakeTimers();
        expect(provider.pausedUntilDate()).toBeNull();
        answerAirports(new Response(null, { status: 429, headers: { 'Retry-After': '30' } }));
        await expect(provider.airportLounges('MNL', signal)).rejects.toThrow();
        expect(provider.pausedUntilDate()?.getTime()).toBe(Date.now() + 30_000);
        vi.advanceTimersByTime(30_000);
        expect(provider.pausedUntilDate()).toBeNull();
    });
```

In `src/__tests__/lounges.provider.test.ts`, change the import of normalize to `import { safeLounges, sortOutLounges } from '@/lib/lounges/normalize';` and replace the whole `describe('the made-up lounges', …)` block with:

```ts
describe('the made-up lounges', () => {
    const mock = new MockLoungeProvider();
    const signal = new AbortController().signal;
    const at = async (airport: string) => (await mock.airportLounges(airport, signal)).lounges;

    it('has more than three at Manila, some at Seoul and Tokyo Narita, and none elsewhere', async () => {
        expect((await at('MNL')).length).toBeGreaterThan(3);
        expect((await at('ICN')).length).toBeGreaterThan(0);
        expect((await at('NRT')).length).toBeGreaterThan(0);
        expect(await mock.airportLounges('LAX', signal)).toEqual({ lounges: [], dropped: [] });
    });

    it('has one lounge with no price, as a real airport may', async () => {
        expect((await at('MNL')).some(l => l.price === null)).toBe(true);
    });

    it('makes lounges the cleaning keeps, all but the showers made to be dropped', async () => {
        const lounges = await at('MNL');
        expect(safeLounges(lounges)).toHaveLength(lounges.length - 1);
        expect(sortOutLounges(lounges).dropped).toEqual([
            { id: 'mock-MNL-8', name: 'Transit Showers', reason: 'bad_link', detail: 'showers.example' },
        ]);
    });

    it('fails at Hong Kong, so a failed fetch can be seen without LoungePair', async () => {
        await expect(mock.airportLounges('HKG', signal)).rejects.toThrow('Mock: HKG is made to fail');
    });

    it('has every row the pages show: a spa and a sleep pod at Manila, arrivals and both at Seoul', async () => {
        expect((await at('MNL')).map(l => l.kind)).toEqual(expect.arrayContaining(['lounge', 'spa', 'sleep']));
        expect((await at('ICN')).map(l => l.access)).toEqual(expect.arrayContaining(['departures', 'arrivals', 'both']));
    });

    it('gives the same lounges every time', async () => {
        expect(await mock.airportLounges('ICN', signal)).toEqual(await mock.airportLounges('ICN', signal));
    });
});
```

- [ ] **Step 2: Run them to see them fail**

Run: `npx vitest run src/__tests__/lounges.loungepair.test.ts src/__tests__/lounges.provider.test.ts`
Expected: FAIL (`.lounges` of an array is undefined; `pausedUntilDate is not a function`; no HKG failure).

- [ ] **Step 3: Change the interface** — in `src/lib/lounges/types.ts`, `LoungeProvider`:

```ts
export interface LoungeProvider {
    readonly partner: LoungePartner;
    readonly mode: LoungeMode;
    /** What it sells at one airport, and what it could not map; throws when the airport cannot be asked. */
    airportLounges(airport: string, signal: AbortSignal): Promise<ProviderLounges>;
}
```

- [ ] **Step 4: Change LoungePair's provider** — in `src/lib/lounges/loungepair.ts`:

Remove `import { logger } from '@/lib/logger';` and change the type import to
`import type { DroppedOffer, FlightKind, Lounge, LoungeAccess, LoungeKind, LoungeProvider, ProviderLounges } from '@/lib/lounges/types';`

In the header comment, replace `process, and neither it nor a token is ever logged.` with `process, and neither it nor a token is ever logged. What it cannot map comes back in \`dropped\`, with the reason (lounges.service.ts logs it).`

Replace `airportLounges` from `const { lounges } = Airport.parse(await res.json());` to the end of the method with:

```ts
        const { lounges: entries } = Airport.parse(await res.json());
        const lounges: Lounge[] = [];
        const dropped: DroppedOffer[] = [];
        for (const entry of entries) {
            const parsed = Experience.safeParse(entry);
            if (!parsed.success) {
                dropped.push({ ...namedIn(entry), reason: 'unreadable', detail: parsed.error.issues.map(i => i.path.join('.')).join(', ') });
                continue;
            }
            const lounge = toLounge(parsed.data);
            if (lounge) lounges.push(lounge);
            else dropped.push({ id: parsed.data.slug, name: parsed.data.name, reason: 'unknown_kind', detail: parsed.data.type });
        }
        return { lounges, dropped };
    }

    /** When LoungePair last refused us (401, 403, 429), the time it may be asked again; null when it may be now. */
    pausedUntilDate(): Date | null {
        return Date.now() < this.pausedUntil ? new Date(this.pausedUntil) : null;
    }
```

and change the method's signature line to `async airportLounges(airport: string, signal: AbortSignal): Promise<ProviderLounges> {`.

Add, after the `KINDS` map:

```ts
/** The slug and name of an entry we could not read, when it has them as words. */
function namedIn(entry: unknown): Pick<DroppedOffer, 'id' | 'name'> {
    const fields = (typeof entry === 'object' && entry !== null ? entry : {}) as Record<string, unknown>;
    const text = (v: unknown) => (typeof v === 'string' && v.trim() !== '' ? v.trim() : null);
    return { id: text(fields.slug), name: text(fields.name) };
}
```

- [ ] **Step 5: Change the mock** — in `src/lib/lounges/mock.ts`:

Change the import to `import type { Lounge, LoungeAccess, LoungeKind, LoungeProvider, ProviderLounges } from '@/lib/lounges/types';`

Add to the header comment, after the sentence that ends "anywhere else nothing.": `Manila's "Transit Showers" links outside LoungePair, so the cleaning drops it, and Hong Kong fails: the admin page's log then shows both without LoungePair.`

Add `url?: string;` to the `Made` type (after `access?`), add to the end of the `MNL` list

```ts
        { name: 'Transit Showers', terminal: 'Terminal 3', location: 'Airside, near gate 101', usd: 15, url: 'https://showers.example/mnl' },
```

add after `MADE_UP`:

```ts
/** Airports the mock fails at, as LoungePair might. */
const FAILS = new Set(['HKG']);
```

and replace the method with:

```ts
    /** Answers at once, so the deadline the service gives it never comes into play. */
    async airportLounges(airport: string, _signal?: AbortSignal): Promise<ProviderLounges> {
        if (FAILS.has(airport)) throw new Error(`Mock: ${airport} is made to fail, to show a failed fetch`);
        const lounges: Lounge[] = (MADE_UP[airport] ?? []).map((m, i) => ({
            id: `mock-${airport}-${i + 1}`,
            name: m.name,
            kind: m.kind ?? 'lounge',
            terminal: m.terminal,
            location: m.location,
            image: null,
            price: m.usd === null ? null : { amount: m.usd, currency: 'USD' },
            serves: null,
            access: m.access ?? 'departures',
            url: m.url ?? loungePairAirportUrl(airport),
        }));
        return { lounges, dropped: [] };
    }
```

- [ ] **Step 6: Change the service's `ask`** (logging comes in Task 4) — in `src/services/lounges.service.ts`, import `sortOutLounges` instead of `safeLounges`:
`import { loungePairAirportUrl, sortOutLounges } from '@/lib/lounges/normalize';`
and change the first line of the `try` in `ask` to:

```ts
        const answer = await provider.airportLounges(airport, AbortSignal.timeout(TIMEOUT_MS));
        const { lounges } = sortOutLounges(answer.lounges);
```

- [ ] **Step 7: Update the service tests' fake providers** — in `src/__tests__/lounges.service.test.ts`, add after the `lounge` helper:

```ts
/** What a provider answers: these offers, none dropped. */
const offers = (...lounges: Lounge[]) => ({ lounges, dropped: [] });
```

and change every fake `airportLounges` to answer through it:
- the `provider()` helper: `airportLounges: vi.fn(async (airport: string) => (airport === 'MNL' ? offers(lounge('MNL', 'b', 42), lounge('MNL', 'a', 30)) : offers())),`
- each `airportLounges: vi.fn(async () => [ … ])` becomes `airportLounges: vi.fn(async () => offers( … ))` (the tests "leaves out the lounges %s cannot reach", "cleans the provider's lounges", "answers the airports the trip lands at apart", "leaves out the arrival lounges the other kind of flight lands at");
- in "gives a failing airport no lounges", `return [lounge('MNL', 'a', 30)];` becomes `return offers(lounge('MNL', 'a', 30));`.

- [ ] **Step 8: Run the lounge tests and the type check**

Run: `npx vitest run src/__tests__/lounges.*.test.ts && npx tsc --noEmit`
Expected: PASS, and no type errors.

- [ ] **Step 9: Commit**

```bash
git add src/lib/lounges src/services/lounges.service.ts src/__tests__/lounges.loungepair.test.ts src/__tests__/lounges.provider.test.ts src/__tests__/lounges.service.test.ts
git commit -m "feat(lounges): providers say what they could not map, and the mock shows a drop and a failure"
```

---

## Task 3: The 15-minute log in Redis (api-v2)

**Files:**
- Create: `src/lib/lounges/fetchLog.ts`
- Test: `src/__tests__/lounges.fetchLog.test.ts`

- [ ] **Step 1: Write the failing tests** — create `src/__tests__/lounges.fetchLog.test.ts`:

```ts
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

/** A stand-in for ioredis: records what one MULTI would do, and answers reads with `members`. */
const fake = vi.hoisted(() => {
    const state = { ops: [] as unknown[][], members: [] as string[], fail: false };
    const chain = {
        zadd: (...a: unknown[]) => { state.ops.push(['zadd', ...a]); return chain; },
        zremrangebyscore: (...a: unknown[]) => { state.ops.push(['zremrangebyscore', ...a]); return chain; },
        zremrangebyrank: (...a: unknown[]) => { state.ops.push(['zremrangebyrank', ...a]); return chain; },
        pexpire: (...a: unknown[]) => { state.ops.push(['pexpire', ...a]); return chain; },
        exec: async () => { if (state.fail) throw new Error('Stream isn\'t writeable'); return []; },
    };
    const redis = {
        multi: () => chain,
        zrevrangebyscore: vi.fn(async () => { if (state.fail) throw new Error('down'); return state.members; }),
    };
    return { state, redis };
});
vi.mock('@/lib/redis', () => ({ redis: fake.redis }));

import { KEEP_MAX, KEEP_MS, LOG_KEY, recentFetches, recordFetch, type LoungeFetch } from '@/lib/lounges/fetchLog';

const NOW = Date.parse('2026-12-22T06:00:00.000Z');

const fetched = (over: Partial<Omit<LoungeFetch, 'id'>> = {}): Omit<LoungeFetch, 'id'> => ({
    at: new Date(NOW - 1_000).toISOString(),
    airport: 'MNL',
    city: 'Manila',
    partner: 'loungepair',
    mode: 'live',
    outcome: 'answered',
    ms: 180,
    error: null,
    lounges: [{ id: 'garden', name: 'Garden Lounge', kind: 'lounge', terminal: 'Terminal 3', price: { amount: 30, currency: 'USD' } }],
    dropped: [],
    ...over,
});

beforeEach(() => {
    vi.useFakeTimers({ now: NOW });
    fake.state.ops = [];
    fake.state.members = [];
    fake.state.fail = false;
    fake.redis.zrevrangebyscore.mockClear();
});
afterEach(() => vi.useRealTimers());

describe('recordFetch', () => {
    it('adds the fetch at its time, with an id, drops what is past 15 minutes or past the newest 500, and expires the rest', async () => {
        await recordFetch(fetched());
        const [add, byAge, byCount, expiry] = fake.state.ops;
        expect(add.slice(0, 3)).toEqual(['zadd', LOG_KEY, NOW - 1_000]);
        expect(JSON.parse(add[3] as string)).toEqual({ id: expect.any(String), ...fetched() });
        expect(byAge).toEqual(['zremrangebyscore', LOG_KEY, '-inf', NOW - KEEP_MS]);
        expect(byCount).toEqual(['zremrangebyrank', LOG_KEY, 0, -(KEEP_MAX + 1)]);
        expect(expiry).toEqual(['pexpire', LOG_KEY, KEEP_MS]);
    });

    it('keeps 15 minutes and 500 fetches, as LoungePair allows an answer to be kept', () => {
        expect(KEEP_MS).toBe(15 * 60_000);
        expect(KEEP_MAX).toBe(500);
    });

    it('cuts a long error to 300 characters', async () => {
        await recordFetch(fetched({ outcome: 'failed', error: 'x'.repeat(1_000), lounges: [] }));
        expect(JSON.parse(fake.state.ops[0][3] as string).error).toHaveLength(300);
    });

    it('says nothing when Redis is down: the search does not wait on its log', async () => {
        fake.state.fail = true;
        await expect(recordFetch(fetched())).resolves.toBeUndefined();
    });
});

describe('recentFetches', () => {
    it('reads the last 15 minutes, newest first, and skips what it cannot read', async () => {
        const newer = { id: 'b', ...fetched({ airport: 'ICN' }) };
        const older = { id: 'a', ...fetched() };
        fake.state.members = [JSON.stringify(newer), 'not json', JSON.stringify(older)];
        expect(await recentFetches()).toEqual([newer, older]);
        expect(fake.redis.zrevrangebyscore).toHaveBeenCalledWith(LOG_KEY, '+inf', `(${NOW - KEEP_MS}`);
    });

    it('is null when Redis cannot be read, so the page can say the log is not there', async () => {
        fake.state.fail = true;
        expect(await recentFetches()).toBeNull();
    });
});
```

- [ ] **Step 2: Run them to see them fail**

Run: `npx vitest run src/__tests__/lounges.fetchLog.test.ts`
Expected: FAIL, cannot resolve `@/lib/lounges/fetchLog`.

- [ ] **Step 3: Write `src/lib/lounges/fetchLog.ts`**

```ts
import { randomUUID } from 'node:crypto';
import { redis } from '@/lib/redis';
import type { DroppedOffer, Lounge, LoungeMode, LoungePartner } from '@/lib/lounges/types';

/**
 * The back office's log of lounge fetches (GET /admin/lounges/log): one entry per call to the
 * provider for one airport, answered or failed, with every offer kept or dropped and why.
 *
 * Kept 15 minutes and no longer: LoungePair's terms allow an answer to be kept that long and forbid
 * storing their data, and the user chose to keep the whole log inside that (2026-12-22). One Redis
 * sorted set, each fetch a JSON member scored by its time; every write trims by age and by count and
 * sets the key to expire, so nothing outlives 15 minutes and an idle log disappears. A Redis that is
 * down loses entries silently: a search never waits on, or fails because of, its log.
 */
export const LOG_KEY = 'lounges:log:v1';
export const KEEP_MS = 15 * 60_000;
/** Enough for every airport we list (151) asked more than three times over. */
export const KEEP_MAX = 500;
const ERROR_MAX = 300;

export interface LoungeFetch {
    /** Random, for the page's rows. */
    id: string;
    /** When the fetch started, ISO. */
    at: string;
    airport: string;
    /** From our airport list. */
    city: string | null;
    partner: LoungePartner;
    mode: LoungeMode;
    outcome: 'answered' | 'failed';
    ms: number;
    /** Why it failed; null when it answered. */
    error: string | null;
    /** What was kept, cheapest first. */
    lounges: Array<Pick<Lounge, 'id' | 'name' | 'kind' | 'terminal' | 'price'>>;
    dropped: DroppedOffer[];
}

export async function recordFetch(fetch: Omit<LoungeFetch, 'id'>): Promise<void> {
    const entry: LoungeFetch = { id: randomUUID(), ...fetch, error: fetch.error === null ? null : fetch.error.slice(0, ERROR_MAX) };
    try {
        await redis.multi()
            .zadd(LOG_KEY, Date.parse(entry.at), JSON.stringify(entry))
            .zremrangebyscore(LOG_KEY, '-inf', Date.now() - KEEP_MS)
            .zremrangebyrank(LOG_KEY, 0, -(KEEP_MAX + 1))
            .pexpire(LOG_KEY, KEEP_MS)
            .exec();
    } catch {
        // No entry this time; the server log still has the fetch.
    }
}

/** The last 15 minutes of fetches, newest first; null when Redis cannot be read. */
export async function recentFetches(): Promise<LoungeFetch[] | null> {
    let members: string[];
    try {
        // Cut again here: an entry is never shown past its 15 minutes, even before a write trims it.
        members = await redis.zrevrangebyscore(LOG_KEY, '+inf', `(${Date.now() - KEEP_MS}`);
    } catch {
        return null;
    }
    return members.flatMap(member => {
        try {
            return [JSON.parse(member) as LoungeFetch];
        } catch {
            return [];
        }
    });
}
```

- [ ] **Step 4: Run the tests and the type check**

Run: `npx vitest run src/__tests__/lounges.fetchLog.test.ts && npx tsc --noEmit`
Expected: PASS, no type errors.

- [ ] **Step 5: Commit**

```bash
git add src/lib/lounges/fetchLog.ts src/__tests__/lounges.fetchLog.test.ts
git commit -m "feat(lounges): a 15-minute log of lounge fetches in Redis"
```

---

## Task 4: The service logs every lounge and records every fetch (api-v2)

**Files:**
- Modify: `src/services/lounges.service.ts`
- Test: `src/__tests__/lounges.service.test.ts`

- [ ] **Step 1: Write the failing tests** — in `src/__tests__/lounges.service.test.ts`, add after the logger mock:

```ts
const fetchLog = vi.hoisted(() => ({ record: vi.fn() }));
vi.mock('@/lib/lounges/fetchLog', () => ({ recordFetch: fetchLog.record }));
```

add `log.info.mockReset();` and `fetchLog.record.mockReset();` to `beforeEach`, and append inside `describe('airportLounges', …)`:

```ts
    it('logs each lounge it fetched and each offer dropped, by name, then the airport', async () => {
        providerMock.current = provider({
            airportLounges: vi.fn(async () => ({
                lounges: [lounge('MNL', 'a', 30), { ...lounge('MNL', 'x', 10), url: 'https://evil.example/' }],
                dropped: [{ id: 'p', name: 'Parking', reason: 'unknown_kind' as const, detail: 'PARKING' }],
            })),
        });
        await airportLounges(search(['MNL']));
        const base = { partner: 'loungepair', mode: 'live', airport: 'MNL' };
        expect(log.info.mock.calls).toEqual([
            ['[lounges] fetched', { ...base, id: 'a', name: 'Lounge a', kind: 'lounge', terminal: 'Terminal 1', price: 'USD 30' }],
            ['[lounges] airport answered', { ...base, lounges: 1, dropped: 2, ms: expect.any(Number) }],
        ]);
        expect(log.warn.mock.calls).toEqual([
            ['[lounges] dropped', { ...base, id: 'p', name: 'Parking', reason: 'unknown_kind', detail: 'PARKING' }],
            ['[lounges] dropped', { ...base, id: 'x', name: 'Lounge x', reason: 'bad_link', detail: 'evil.example' }],
        ]);
    });

    it('records the fetch for the back office: what was kept and what was dropped', async () => {
        providerMock.current = provider({
            airportLounges: vi.fn(async () => ({ lounges: [lounge('MNL', 'a', 30), { ...lounge('MNL', 'x', 10), url: 'https://evil.example/' }], dropped: [] })),
        });
        await airportLounges(search(['MNL']));
        expect(fetchLog.record).toHaveBeenCalledTimes(1);
        expect(fetchLog.record).toHaveBeenCalledWith({
            at: expect.any(String),
            airport: 'MNL',
            city: 'Manila',
            partner: 'loungepair',
            mode: 'live',
            outcome: 'answered',
            ms: expect.any(Number),
            error: null,
            lounges: [{ id: 'a', name: 'Lounge a', kind: 'lounge', terminal: 'Terminal 1', price: { amount: 30, currency: 'USD' } }],
            dropped: [{ id: 'x', name: 'Lounge x', reason: 'bad_link', detail: 'evil.example' }],
        });
    });

    it('records a failed fetch, with the error', async () => {
        providerMock.current = provider({ airportLounges: vi.fn(async () => { throw new Error('boom'); }) });
        await airportLounges(search(['ICN']));
        expect(fetchLog.record).toHaveBeenCalledWith(expect.objectContaining({
            airport: 'ICN', city: 'Seoul', outcome: 'failed', error: 'Error: boom', lounges: [], dropped: [],
        }));
    });

    it('records nothing for an airport answered from the cache: nothing was fetched', async () => {
        providerMock.current = provider();
        await airportLounges(search(['MNL']));
        fetchLog.record.mockClear();
        log.info.mockClear();
        await airportLounges(search(['MNL']));
        expect(fetchLog.record).not.toHaveBeenCalled();
        expect(log.info).not.toHaveBeenCalled();
    });

    it('records made-up fetches too, which are never cached', async () => {
        providerMock.current = provider({ mode: 'mock' });
        await airportLounges(search(['MNL']));
        await airportLounges(search(['MNL']));
        expect(fetchLog.record).toHaveBeenCalledTimes(2);
        expect(fetchLog.record).toHaveBeenCalledWith(expect.objectContaining({ mode: 'mock' }));
    });
```

- [ ] **Step 2: Run them to see them fail**

Run: `npx vitest run src/__tests__/lounges.service.test.ts`
Expected: FAIL (no `fetched` or `dropped` lines; `recordFetch` never called).

- [ ] **Step 3: Write the logging** — in `src/services/lounges.service.ts`, add `import { recordFetch } from '@/lib/lounges/fetchLog';` and replace the whole `ask` function with:

```ts
/**
 * One fetch: the provider's answer for one airport, cleaned and kept. Each lounge kept and each
 * offer dropped is a line in the server log, by name, then the airport's line; and the fetch goes to
 * the back office's 15-minute log (fetchLog.ts) without the search waiting on it.
 */
async function ask(provider: LoungeProvider, airport: string, key: string | null): Promise<Lounge[]> {
    const started = Date.now();
    const at = new Date(started).toISOString();
    const base = { partner: provider.partner, mode: provider.mode, airport };
    const record = { at, airport, city: getAirportByCode(airport)?.city ?? null, partner: provider.partner, mode: provider.mode };
    try {
        const answer = await provider.airportLounges(airport, AbortSignal.timeout(TIMEOUT_MS));
        const cleaned = sortOutLounges(answer.lounges);
        const lounges = cleaned.lounges;
        const dropped = [...answer.dropped, ...cleaned.dropped];
        if (key) await cacheSetJson(key, lounges, CACHE_TTL_SECONDS);
        const ms = Date.now() - started;
        for (const l of lounges) {
            logger.info('[lounges] fetched', {
                ...base, id: l.id, name: l.name, kind: l.kind, terminal: l.terminal,
                price: l.price ? `${l.price.currency} ${l.price.amount}` : null,
            });
        }
        for (const d of dropped) logger.warn('[lounges] dropped', { ...base, ...d });
        logger.info('[lounges] airport answered', { ...base, lounges: lounges.length, dropped: dropped.length, ms });
        void recordFetch({
            ...record, outcome: 'answered', ms, error: null, dropped,
            lounges: lounges.map(({ id, name, kind, terminal, price }) => ({ id, name, kind, terminal, price })),
        });
        return lounges;
    } catch (err) {
        // Not kept: the next search tries again.
        const ms = Date.now() - started;
        const error = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
        logger.warn('[lounges] airport failed', { ...base, ms, err: error });
        void recordFetch({ ...record, outcome: 'failed', ms, error, lounges: [], dropped: [] });
        return [];
    }
}
```

In the service's header comment, replace `nothing (logged, not kept); the other airports still answer, and the page never waits on it.` with `nothing (logged, not kept); the other airports still answer, and the page never waits on it. Every fetch, answered or failed, is logged lounge by lounge and kept 15 minutes for the back office (fetchLog.ts); an airport answered from the cache is not a fetch.`

- [ ] **Step 4: Run the lounge tests and the type check**

Run: `npx vitest run src/__tests__/lounges.*.test.ts && npx tsc --noEmit`
Expected: PASS, no type errors.

- [ ] **Step 5: Commit**

```bash
git add src/services/lounges.service.ts src/__tests__/lounges.service.test.ts
git commit -m "feat(lounges): log every lounge fetched and every offer dropped, and record each fetch"
```

---

## Task 5: The admin endpoint (api-v2)

**Files:**
- Modify: `src/lib/lounges/provider.ts`
- Create: `src/routes/admin-lounges.route.ts`
- Modify: `src/routes/index.ts`
- Test: `src/__tests__/lounges.provider.test.ts`, create `src/__tests__/adminLounges.route.test.ts`, modify `src/__tests__/admin.mount.order.test.ts`

- [ ] **Step 1: Write the failing provider-state tests** — in `src/__tests__/lounges.provider.test.ts`, change the provider import to `import { loungeProvider, loungeProviderState, resetLoungeProvider } from '@/lib/lounges/provider';` and append:

```ts
describe('loungeProviderState', () => {
    it('says off, and not configured, by default', () => {
        expect(loungeProviderState()).toEqual({ setting: 'off', configured: false, pausedUntil: null });
    });

    it('says mock', () => {
        cfg.LOUNGE_PROVIDER = 'mock';
        expect(loungeProviderState()).toEqual({ setting: 'mock', configured: true, pausedUntil: null });
    });

    it('says whether LoungePair has its credentials, never what they are', () => {
        Object.assign(cfg, { LOUNGE_PROVIDER: 'loungepair', LOUNGEPAIR_CLIENT_ID: 'id-1' });
        expect(loungeProviderState()).toEqual({ setting: 'loungepair', configured: false, pausedUntil: null });
        resetLoungeProvider();
        cfg.LOUNGEPAIR_CLIENT_SECRET = 'secret-1';
        const state = loungeProviderState();
        expect(state).toEqual({ setting: 'loungepair', configured: true, pausedUntil: null });
        expect(JSON.stringify(state)).not.toMatch(/id-1|secret-1/);
    });

    it('says until when LoungePair is not asked', () => {
        Object.assign(cfg, { LOUNGE_PROVIDER: 'loungepair', LOUNGEPAIR_CLIENT_ID: 'id', LOUNGEPAIR_CLIENT_SECRET: 'secret' });
        const until = new Date('2026-12-22T06:05:00.000Z');
        vi.spyOn(loungeProvider() as LoungePairProvider, 'pausedUntilDate').mockReturnValue(until);
        expect(loungeProviderState().pausedUntil).toBe('2026-12-22T06:05:00.000Z');
    });
});
```

- [ ] **Step 2: Write the failing route tests** — create `src/__tests__/adminLounges.route.test.ts`:

```ts
import { describe, it, expect, vi, beforeEach, beforeAll, afterAll } from 'vitest';
import express from 'express';
import jwt from 'jsonwebtoken';
import type { Server } from 'http';
import type { AddressInfo } from 'net';

/** The back office's lounge log: staff who may see suppliers read it; nobody else does. */

vi.mock('@/config', () => ({
    config: {
        JWT_SECRET: 'test-secret', JWT_EXPIRES_IN: '1d',
        JWT_REFRESH_SECRET: 'test-refresh', JWT_REFRESH_EXPIRES_IN: '7d',
    },
}));
vi.mock('@/lib/redis', () => ({ redis: { get: vi.fn(async () => null) } }));

const role = vi.hoisted(() => vi.fn());
const grants = vi.hoisted(() => vi.fn());
vi.mock('@/lib/prisma', () => ({
    prisma: {
        staff_sessions: { findFirst: async () => ({ id: 'session' }) },
        users: { findUnique: role },
        role_permissions: { findMany: grants },
        admin_audit_log: { create: vi.fn(async () => ({})) },
    },
}));
const log = vi.hoisted(() => ({ recent: vi.fn() }));
vi.mock('@/lib/lounges/fetchLog', () => ({ KEEP_MS: 15 * 60_000, recentFetches: log.recent }));
const state = vi.hoisted(() => vi.fn());
vi.mock('@/lib/lounges/provider', () => ({ loungeProviderState: state }));

import router from '@/routes/admin-lounges.route';
import { errorMiddleware } from '@/middleware/error.middleware';

const FETCH = {
    id: 'f1', at: '2026-12-22T06:00:00.000Z', airport: 'MNL', city: 'Manila', partner: 'loungepair', mode: 'live',
    outcome: 'answered', ms: 180, error: null, lounges: [], dropped: [],
};

let server: Server;
let url = '';

beforeAll(async () => {
    const app = express();
    app.use('/admin/lounges', router);
    app.use(errorMiddleware);
    await new Promise<void>((resolve) => { server = app.listen(0, resolve); });
    url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));

beforeEach(() => {
    role.mockReset().mockResolvedValue({ role: 'finance_manager' });
    grants.mockReset().mockResolvedValue([{ permission: 'suppliers.view' }]);
    log.recent.mockReset().mockResolvedValue([FETCH]);
    state.mockReset().mockReturnValue({ setting: 'loungepair', configured: true, pausedUntil: null });
});

const TOKEN = jwt.sign({ sub: 'staff-1', email: 'staff@x.com', role: 'finance_manager', sid: 'session' }, 'test-secret');
const get = (headers: Record<string, string> = { Authorization: `Bearer ${TOKEN}` }) => fetch(`${url}/admin/lounges/log`, { headers });

describe('GET /admin/lounges/log', () => {
    it('answers the provider, whether the log could be read, how long it keeps, and the fetches, never cached', async () => {
        const res = await get();
        expect(res.status).toBe(200);
        expect(res.headers.get('cache-control')).toBe('private, no-store');
        expect(await res.json()).toEqual({
            provider: { setting: 'loungepair', configured: true, pausedUntil: null },
            available: true,
            keptMinutes: 15,
            fetches: [FETCH],
        });
    });

    it('says the log is not available when Redis cannot be read', async () => {
        log.recent.mockResolvedValue(null);
        expect(await (await get()).json()).toMatchObject({ available: false, fetches: [] });
    });

    it('refuses anyone not signed in', async () => {
        expect((await get({})).status).toBe(401);
        expect(log.recent).not.toHaveBeenCalled();
    });

    it('refuses staff without suppliers.view', async () => {
        grants.mockResolvedValue([{ permission: 'bookings.view' }]);
        expect((await get()).status).toBe(403);
        expect(log.recent).not.toHaveBeenCalled();
    });
});
```

- [ ] **Step 3: Add the mount-order case** — in `src/__tests__/admin.mount.order.test.ts`, add after the `admin-audit.route` mock:

```ts
vi.mock('@/routes/admin-lounges.route', () => {
    const r = express.Router();
    r.get('/log', named('adminLounges:log'));
    return { default: r };
});
```

and inside `describe('/admin mount order', …)`:

```ts
    it('reaches the lounge log, rather than /admin answering for a path it does not define', async () => {
        const res = await call('/admin/lounges/log', 'finance_manager');
        expect(res.status).toBe(200);
        expect(res.body.handler).toBe('adminLounges:log');
    });
```

- [ ] **Step 4: Run them to see them fail**

Run: `npx vitest run src/__tests__/lounges.provider.test.ts src/__tests__/adminLounges.route.test.ts src/__tests__/admin.mount.order.test.ts`
Expected: FAIL (`loungeProviderState` missing; route module missing; the mount answers 403).

- [ ] **Step 5: Write `loungeProviderState`** — append to `src/lib/lounges/provider.ts`:

```ts
export interface LoungeProviderState {
    /** LOUNGE_PROVIDER as set. */
    setting: 'off' | 'mock' | 'loungepair';
    /** Whether lounges are being asked for at all: loungepair needs both credentials, mock always is, off never. */
    configured: boolean;
    /** LoungePair refused us (401, 403 or 429) and is not asked until then; ISO, or null. */
    pausedUntil: string | null;
}

/** For the back office: what LOUNGE_PROVIDER says, and whether it can work. Never the credentials themselves. */
export function loungeProviderState(): LoungeProviderState {
    const provider = loungeProvider();
    const paused = provider instanceof LoungePairProvider ? provider.pausedUntilDate() : null;
    return { setting: config.LOUNGE_PROVIDER, configured: provider !== null, pausedUntil: paused?.toISOString() ?? null };
}
```

- [ ] **Step 6: Write the router** — create `src/routes/admin-lounges.route.ts`:

```ts
import { Router } from 'express';
import { requireAuth, requirePermission } from '@/middleware/auth.middleware';
import { KEEP_MS, recentFetches } from '@/lib/lounges/fetchLog';
import { loungeProviderState } from '@/lib/lounges/provider';

/**
 * The back office's lounge log (app-v2 /admin/loungepair): every fetch from the lounge provider in
 * the last 15 minutes (lib/lounges/fetchLog.ts) and the provider's state. Read-only. Guards itself, so
 * it is mounted above `/admin` (routes/index.ts, admin.mount.order.test.ts). `suppliers.view`, the
 * permission the supplier pages already use: no new permission, no migration.
 */
const router: Router = Router();
router.use((_req, res, next) => { res.set('Cache-Control', 'private, no-store'); next(); });
router.use(requireAuth, requirePermission('suppliers.view'));

router.get('/log', async (_req, res, next) => {
    try {
        const fetches = await recentFetches();
        res.json({
            provider: loungeProviderState(),
            available: fetches !== null,
            keptMinutes: KEEP_MS / 60_000,
            fetches: fetches ?? [],
        });
    } catch (err) {
        next(err);
    }
});

export default router;
```

- [ ] **Step 7: Mount it** — in `src/routes/index.ts`, add `import adminLoungesRoutes  from './admin-lounges.route';` after the `adminAuditRoutes` import, and `router.use('/admin/lounges',           adminLoungesRoutes);` after the `/admin/audit-logs` mount (above `/admin`).

- [ ] **Step 8: Run the tests and the type check**

Run: `npx vitest run src/__tests__/lounges.provider.test.ts src/__tests__/adminLounges.route.test.ts src/__tests__/admin.mount.order.test.ts && npx tsc --noEmit`
Expected: PASS, no type errors.

- [ ] **Step 9: Commit**

```bash
git add src/lib/lounges/provider.ts src/routes/admin-lounges.route.ts src/routes/index.ts src/__tests__/lounges.provider.test.ts src/__tests__/adminLounges.route.test.ts src/__tests__/admin.mount.order.test.ts
git commit -m "feat(lounges): the back office can read the lounge log"
```

---

## Task 6: Names on the cards (app-v2)

**Files:**
- Modify: `src/features/referrals/components/airport-lounges.tsx:160-198`
- Test: `src/features/referrals/__tests__/airport-lounges.test.tsx`

- [ ] **Step 1: Write the failing test** — in `src/features/referrals/__tests__/airport-lounges.test.tsx`, replace the test `'draws a lounge as a photo card: its price and terminal on the photo, its name for screen readers'` with:

```ts
    it('draws a lounge as a photo card: its name, its price and its terminal on the photo, in that order', async () => {
        api.post.mockResolvedValue(answer(airport('MNL', 'Manila', 2)));
        renderWithIntl(<AirportLounges query={ONE_WAY} />);

        const first = await screen.findByRole('link', { name: /Lounge 1/ });
        const [name, price, terminal] = [
            within(first).getByText('Lounge 1'), within(first).getByText('From $31'), within(first).getByText('Terminal 1'),
        ];
        expect(name.compareDocumentPosition(price) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        expect(price.compareDocumentPosition(terminal) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        expect(name).not.toHaveClass('sr-only');
        expect(first).toHaveAttribute('title', 'Lounge 1');
        expect(first.querySelector('img')).toHaveAttribute('src', 'https://images.loungepair.com/1.jpg');

        // No photo: the card keeps its shape, with a sofa where the photo would be.
        const second = screen.getByRole('link', { name: /Lounge 2/ });
        expect(within(second).getByText('Lounge 2')).toBeInTheDocument();
        expect(within(second).getByText('Terminal 2')).toBeInTheDocument();
        expect(second.querySelector('img')).toBeNull();
    });
```

and rename `'shows the name in place of a price when LoungePair gives none'` to `'shows the name and the place when LoungePair gives no price'` (its body stays).

- [ ] **Step 2: Run it to see it fail**

Run (in app-v2): `pnpm vitest run src/features/referrals/__tests__/airport-lounges.test.tsx`
Expected: FAIL, the priced card's `Lounge 1` is `sr-only`.

- [ ] **Step 3: Draw the name** — in `src/features/referrals/components/airport-lounges.tsx`, replace

```tsx
                                // The design's two lines: the price over where it is. Without a price
                                // the name takes the first line, so the card still says something.
```

with

```tsx
                                // Three lines: the name, the price, where it is. Without a price, two.
```

and replace the text block

```tsx
                                            <span className="absolute inset-x-0 bottom-0 p-3 text-white">
                                                {price && <span className="sr-only">{lounge.name}, </span>}
                                                {/* A name may be cut short, a price never is: it is set smaller in a narrow column, and wraps. */}
                                                <span className={cn('block text-[13px] leading-tight font-bold @2xs:text-[15px] @xl:text-base', !price && 'truncate')}>
                                                    {price ?? lounge.name}
                                                </span>
                                                {spot && <span className="mt-0.5 block truncate text-xs text-white/85">{spot}</span>}
                                            </span>
```

with

```tsx
                                            <span className="absolute inset-x-0 bottom-0 p-3 text-white">
                                                {/* A name may be cut short (the card's title has it whole), a price never is: it is set smaller in a narrow column, and wraps. */}
                                                <span className="block truncate text-[13px] leading-tight font-semibold text-white/90">{lounge.name}</span>
                                                {price && (
                                                    <span className="mt-0.5 block text-[13px] leading-tight font-bold @2xs:text-[15px] @xl:text-base">
                                                        <span className="sr-only">, </span>
                                                        {price}
                                                    </span>
                                                )}
                                                {spot && (
                                                    <span className="mt-0.5 block truncate text-xs text-white/85">
                                                        <span className="sr-only">, </span>
                                                        {spot}
                                                    </span>
                                                )}
                                            </span>
```

The `sr-only` commas make a screen reader say "Lounge 1, From $31, Terminal 1". `getByText('From $31')` still finds the price's span: Testing Library matches an element's own text nodes, and the comma is a child element's. `cn` stays imported: the section's root still uses it.

- [ ] **Step 4: Run the lounge component tests**

Run: `pnpm vitest run src/features/referrals src/features/checkout/components/__tests__/trip-lounges.test.tsx src/features/trips/components/__tests__/flight-lounges.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/features/referrals/components/airport-lounges.tsx src/features/referrals/__tests__/airport-lounges.test.tsx
git commit -m "feat(lounges): the name on every lounge card, over its price"
```

---

## Task 7: The lounge log view (app-v2)

**Files:**
- Create: `src/features/admin/api/lounge-log.api.ts`
- Create: `src/features/admin/components/lounge-log-view.tsx`
- Test: `src/features/admin/components/lounge-log-view.test.tsx`

- [ ] **Step 1: Write the API client** — create `src/features/admin/api/lounge-log.api.ts`:

```ts
import { http } from '@/shared/lib/http';
import type { LoungeKind } from '@/features/referrals/api/lounges.api';

/**
 * api-v2's lounge log (GET /admin/lounges/log, lib/lounges/fetchLog.ts): every fetch from the lounge
 * provider in the last 15 minutes, answered or failed, with what it kept and what it dropped and why.
 */

export type DropReason = 'unreadable' | 'unknown_kind' | 'no_id' | 'no_name' | 'bad_link' | 'duplicate';

export interface DroppedOffer {
    id: string | null;
    name: string | null;
    reason: DropReason;
    detail: string | null;
}

export interface LoggedLounge {
    id: string;
    name: string;
    kind: LoungeKind;
    terminal: string | null;
    price: { amount: number; currency: string } | null;
}

export interface LoungeFetch {
    id: string;
    at: string;
    airport: string;
    city: string | null;
    partner: 'loungepair';
    mode: 'live' | 'mock';
    outcome: 'answered' | 'failed';
    ms: number;
    error: string | null;
    lounges: LoggedLounge[];
    dropped: DroppedOffer[];
}

export interface LoungeLogAnswer {
    provider: { setting: 'off' | 'mock' | 'loungepair'; configured: boolean; pausedUntil: string | null };
    /** False when api-v2 could not read Redis. */
    available: boolean;
    keptMinutes: number;
    /** Newest first. */
    fetches: LoungeFetch[];
}

export const adminLoungesApi = {
    log: () => http.get<LoungeLogAnswer>('/admin/lounges/log'),
};
```

- [ ] **Step 2: Write the failing view tests** — create `src/features/admin/components/lounge-log-view.test.tsx`:

```tsx
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { LoungeFetch, LoungeLogAnswer } from '@/features/admin/api/lounge-log.api';

const api = vi.hoisted(() => ({ log: vi.fn() }));
vi.mock('@/features/admin/api/lounge-log.api', () => ({ adminLoungesApi: api }));

import { LoungeLogView, REFRESH_MS } from '@/features/admin/components/lounge-log-view';

const fetched = (over: Partial<LoungeFetch> = {}): LoungeFetch => ({
    id: 'f-mnl', at: '2026-12-22T06:00:00.000Z', airport: 'MNL', city: 'Manila', partner: 'loungepair', mode: 'live',
    outcome: 'answered', ms: 180, error: null,
    lounges: [{ id: 'garden', name: 'Garden Lounge', kind: 'lounge', terminal: 'Terminal 3', price: { amount: 30, currency: 'USD' } }],
    dropped: [{ id: 'showers', name: 'Transit Showers', reason: 'bad_link', detail: 'showers.example' }],
    ...over,
});

const failed = fetched({
    id: 'f-hkg', airport: 'HKG', city: 'Hong Kong', outcome: 'failed', ms: 5001,
    error: 'TimeoutError: The operation was aborted due to timeout', lounges: [], dropped: [],
});
const quiet = fetched({ id: 'f-icn', airport: 'ICN', city: 'Seoul', dropped: [] });

const answer = (over: Partial<LoungeLogAnswer> = {}): LoungeLogAnswer => ({
    provider: { setting: 'loungepair', configured: true, pausedUntil: null },
    available: true, keptMinutes: 15, fetches: [failed, fetched(), quiet], ...over,
});

const rowOf = async (airport: string) => (await screen.findByText(airport)).closest('tr')!;

beforeEach(() => {
    api.log.mockReset().mockResolvedValue(answer());
});
afterEach(() => vi.useRealTimers());

describe('LoungeLogView', () => {
    it('says what the provider is and that entries go after 15 minutes', async () => {
        render(<LoungeLogView />);
        expect(await screen.findByText('Live')).toBeInTheDocument();
        expect(screen.getByText('Credentials set')).toBeInTheDocument();
        expect(screen.getByText(/deleted after 15 minutes, as LoungePair's terms require/)).toBeInTheDocument();
    });

    it('counts the fetches, the failed ones and the offers dropped', async () => {
        render(<LoungeLogView />);
        expect(within(await screen.findByTestId('stat-fetches')).getByText('3')).toBeInTheDocument();
        expect(within(screen.getByTestId('stat-failed')).getByText('1')).toBeInTheDocument();
        expect(within(screen.getByTestId('stat-dropped')).getByText('1')).toBeInTheDocument();
    });

    it('lists each fetch, newest first, with its result, counts and error', async () => {
        render(<LoungeLogView />);
        const hkg = await rowOf('HKG');
        expect(within(hkg).getByText('Failed')).toBeInTheDocument();
        expect(within(hkg).getByText('TimeoutError: The operation was aborted due to timeout')).toBeInTheDocument();
        const mnl = await rowOf('MNL');
        expect(within(mnl).getByText('Answered')).toBeInTheDocument();
        expect(within(mnl).getByText('Manila')).toBeInTheDocument();
        expect(screen.getAllByRole('button', { name: /^Show / }).map(b => b.textContent)).toEqual(['HKG', 'MNL', 'ICN']);
    });

    it('opens a fetch to show each lounge kept and each offer dropped, with the reason', async () => {
        render(<LoungeLogView />);
        await userEvent.click(await screen.findByRole('button', { name: 'Show MNL' }));
        const detail = screen.getByTestId('fetch-f-mnl');
        expect(within(detail).getByText('Garden Lounge')).toBeInTheDocument();
        expect(within(detail).getByText('USD 30')).toBeInTheDocument();
        expect(within(detail).getByText('Transit Showers')).toBeInTheDocument();
        expect(within(detail).getByText('Not a LoungePair link: showers.example')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Show MNL' })).toHaveAttribute('aria-expanded', 'true');
    });

    it('keeps only the problems when asked: failures and fetches that dropped something', async () => {
        render(<LoungeLogView />);
        await userEvent.click(await screen.findByRole('checkbox', { name: 'Problems only' }));
        expect(screen.getAllByRole('button', { name: /^Show / }).map(b => b.textContent)).toEqual(['HKG', 'MNL']);
    });

    it('keeps the airports whose code starts with what is typed', async () => {
        render(<LoungeLogView />);
        await userEvent.type(await screen.findByRole('textbox', { name: 'Airport' }), 'ic');
        expect(screen.getAllByRole('button', { name: /^Show / }).map(b => b.textContent)).toEqual(['ICN']);
    });

    it('says when nothing was fetched in the last 15 minutes', async () => {
        api.log.mockResolvedValue(answer({ fetches: [] }));
        render(<LoungeLogView />);
        expect(await screen.findByText(/No fetches in the last 15 minutes/)).toBeInTheDocument();
    });

    it('says when the log cannot be read', async () => {
        api.log.mockResolvedValue(answer({ available: false, fetches: [] }));
        render(<LoungeLogView />);
        expect(await screen.findByText(/The log isn't available because Redis isn't connected/)).toBeInTheDocument();
    });

    it('says when api-v2 cannot be reached, and tries again when asked', async () => {
        api.log.mockRejectedValueOnce(new Error('Not Found'));
        render(<LoungeLogView />);
        expect(await screen.findByText("Couldn't load the log.")).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
        expect(await screen.findByText('MNL')).toBeInTheDocument();
    });

    it('says until when LoungePair is not asked, and when credentials are missing', async () => {
        api.log.mockResolvedValue(answer({ provider: { setting: 'loungepair', configured: false, pausedUntil: '2026-12-22T06:05:00.000Z' } }));
        render(<LoungeLogView />);
        expect(await screen.findByText('Credentials missing')).toBeInTheDocument();
        expect(screen.getByText(/^Paused until /)).toBeInTheDocument();
    });

    it('asks again every 30 seconds, and on Refresh', async () => {
        vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
        render(<LoungeLogView />);
        await screen.findByText('MNL');
        expect(api.log).toHaveBeenCalledTimes(1);
        await act(async () => { vi.advanceTimersByTime(REFRESH_MS); });
        expect(api.log).toHaveBeenCalledTimes(2);
        await userEvent.click(screen.getByRole('button', { name: 'Refresh' }));
        expect(api.log).toHaveBeenCalledTimes(3);
    });
});
```

- [ ] **Step 3: Run them to see them fail**

Run: `pnpm vitest run src/features/admin/components/lounge-log-view.test.tsx`
Expected: FAIL, cannot resolve `lounge-log-view`.

- [ ] **Step 4: Write the view** — create `src/features/admin/components/lounge-log-view.tsx`:

```tsx
'use client';

import { Fragment, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { ChevronDown, ChevronRight, RefreshCw } from 'lucide-react';
import { Badge } from '@/shared/components/ui/badge';
import { Button } from '@/shared/components/ui/button';
import { Skeleton } from '@/shared/components/ui/skeleton';
import { cn } from '@/shared/lib/cn';
import { adminLoungesApi, type DropReason, type LoungeFetch, type LoungeLogAnswer } from '@/features/admin/api/lounge-log.api';

/**
 * Every fetch from LoungePair in the last 15 minutes (api-v2 lib/lounges/fetchLog.ts): which airport,
 * whether it answered, each lounge kept and each offer dropped, and why. Nothing older exists:
 * LoungePair's terms forbid storing their data, so api-v2 keeps the log 15 minutes and no longer.
 * An airport answered from api-v2's cache is not fetched, so it is not here.
 */

/** How often an open page asks again. */
export const REFRESH_MS = 30_000;

const REASONS: Record<DropReason, string> = {
    unreadable: 'Unreadable',
    unknown_kind: 'Unknown kind',
    no_id: 'No id',
    no_name: 'No name',
    bad_link: 'Not a LoungePair link',
    duplicate: 'Duplicate',
};

const SETTINGS = {
    loungepair: { label: 'Live', variant: 'success' },
    mock: { label: 'Mock', variant: 'warning' },
    off: { label: 'Off', variant: 'secondary' },
} as const;

/** 15:02:07, in the viewer's own time. */
const clock = (iso: string) => new Date(iso).toLocaleTimeString('en-GB', { hour12: false });

const money = (price: { amount: number; currency: string } | null) => (price ? `${price.currency} ${price.amount}` : '—');

const isProblem = (f: LoungeFetch) => f.outcome === 'failed' || f.dropped.length > 0;

export function LoungeLogView() {
    const [answer, setAnswer] = useState<LoungeLogAnswer | null>(null);
    const [failed, setFailed] = useState(false);
    const [loading, setLoading] = useState(true);
    const [problemsOnly, setProblemsOnly] = useState(false);
    const [airport, setAirport] = useState('');
    const [open, setOpen] = useState<string | null>(null);

    const load = useCallback(async () => {
        setLoading(true);
        try {
            setAnswer(await adminLoungesApi.log());
            setFailed(false);
        } catch {
            setFailed(true);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        void load();
        const id = window.setInterval(() => void load(), REFRESH_MS);
        return () => window.clearInterval(id);
    }, [load]);

    const fetches = useMemo(() => answer?.fetches ?? [], [answer]);
    const shown = useMemo(() => {
        const code = airport.trim().toUpperCase();
        return fetches.filter(f => (!problemsOnly || isProblem(f)) && f.airport.startsWith(code));
    }, [fetches, problemsOnly, airport]);

    return (
        <div className="flex flex-col gap-6">
            <header className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex flex-col gap-1">
                    <h1 className="text-2xl font-bold text-slate-900 sm:text-3xl dark:text-slate-50">LoungePair</h1>
                    <p className="text-sm text-slate-500 dark:text-slate-400">
                        Every fetch from LoungePair in the last 15 minutes. Entries are deleted after 15 minutes, as
                        LoungePair&apos;s terms require.
                    </p>
                    {answer && <ProviderState provider={answer.provider} />}
                </div>
                <Button size="sm" variant="outline" onClick={() => void load()} disabled={loading}>
                    <RefreshCw className={cn('size-4', loading && 'animate-spin')} aria-hidden />
                    Refresh
                </Button>
            </header>

            {failed && answer && <p className="text-sm text-rose-600 dark:text-rose-400">Couldn&apos;t refresh the log.</p>}

            {!answer ? (
                failed ? (
                    <div className="flex flex-col items-start gap-3 rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
                        <p>Couldn&apos;t load the log.</p>
                        <Button size="sm" variant="outline" onClick={() => void load()}>Try again</Button>
                    </div>
                ) : (
                    <Skeleton className="h-40 w-full" />
                )
            ) : !answer.available ? (
                <Notice>The log isn&apos;t available because Redis isn&apos;t connected. The server log still has every line.</Notice>
            ) : fetches.length === 0 ? (
                <Notice>No fetches in the last 15 minutes. Airports answered from the cache aren&apos;t fetched again.</Notice>
            ) : (
                <>
                    <div className="grid grid-cols-3 gap-2.5">
                        <Stat id="fetches" label="Fetches" value={fetches.length} />
                        <Stat id="failed" label="Failed fetches" value={fetches.filter(f => f.outcome === 'failed').length} />
                        <Stat id="dropped" label="Offers dropped" value={fetches.reduce((n, f) => n + f.dropped.length, 0)} />
                    </div>

                    <div className="flex flex-wrap items-center gap-4 text-sm">
                        <label className="flex items-center gap-2">
                            <input type="checkbox" checked={problemsOnly} onChange={e => setProblemsOnly(e.target.checked)} className="size-4" />
                            Problems only
                        </label>
                        <label className="flex items-center gap-2">
                            Airport
                            <input
                                value={airport}
                                onChange={e => setAirport(e.target.value)}
                                placeholder="DXB"
                                className="w-24 rounded-md border border-slate-200 bg-white px-2 py-1 uppercase dark:border-slate-700 dark:bg-slate-900"
                            />
                        </label>
                    </div>

                    {shown.length === 0 ? (
                        <Notice>Nothing matches these filters.</Notice>
                    ) : (
                        <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
                            <table className="w-full min-w-[760px] text-left text-sm">
                                <thead className="bg-slate-50 text-xs text-slate-500 dark:bg-slate-900 dark:text-slate-400">
                                    <tr>
                                        <th className="px-3 py-2 font-semibold">Airport</th>
                                        <th className="px-3 py-2 font-semibold">Time</th>
                                        <th className="px-3 py-2 font-semibold">Result</th>
                                        <th className="px-3 py-2 text-right font-semibold">Kept</th>
                                        <th className="px-3 py-2 text-right font-semibold">Dropped</th>
                                        <th className="px-3 py-2 text-right font-semibold">ms</th>
                                        <th className="px-3 py-2 font-semibold">Error</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {shown.map(f => {
                                        const expanded = open === f.id;
                                        return (
                                            <Fragment key={f.id}>
                                                <tr className="border-t border-slate-100 align-top dark:border-slate-800">
                                                    <td className="px-3 py-2">
                                                        <button
                                                            type="button"
                                                            aria-expanded={expanded}
                                                            aria-label={`Show ${f.airport}`}
                                                            onClick={() => setOpen(expanded ? null : f.id)}
                                                            className="inline-flex items-center gap-1 font-mono font-semibold"
                                                        >
                                                            {expanded ? <ChevronDown className="size-4" aria-hidden /> : <ChevronRight className="size-4" aria-hidden />}
                                                            {f.airport}
                                                        </button>
                                                        {f.city && <span className="ml-2 text-slate-500 dark:text-slate-400">{f.city}</span>}
                                                    </td>
                                                    <td className="px-3 py-2 font-mono text-[12px] text-slate-500 tabular-nums">{clock(f.at)}</td>
                                                    <td className="px-3 py-2">
                                                        {f.outcome === 'failed' ? <Badge variant="destructive">Failed</Badge> : <Badge variant="success">Answered</Badge>}
                                                        {f.mode === 'mock' && <Badge variant="outline" className="ml-1">Mock</Badge>}
                                                    </td>
                                                    <td className="px-3 py-2 text-right tabular-nums">{f.lounges.length}</td>
                                                    <td className={cn('px-3 py-2 text-right tabular-nums', f.dropped.length > 0 && 'font-semibold text-rose-600 dark:text-rose-400')}>{f.dropped.length}</td>
                                                    <td className="px-3 py-2 text-right tabular-nums">{f.ms}</td>
                                                    <td className="px-3 py-2 text-[12px] text-rose-600 dark:text-rose-400">{f.error}</td>
                                                </tr>
                                                {expanded && (
                                                    <tr className="bg-slate-50/60 dark:bg-slate-900/40">
                                                        <td colSpan={7} className="px-3 py-3">
                                                            <FetchDetail fetch={f} />
                                                        </td>
                                                    </tr>
                                                )}
                                            </Fragment>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}
                </>
            )}
        </div>
    );
}

function ProviderState({ provider }: { provider: LoungeLogAnswer['provider'] }) {
    const setting = SETTINGS[provider.setting];
    return (
        <div className="mt-1 flex flex-wrap items-center gap-2 text-sm">
            <Badge variant={setting.variant}>{setting.label}</Badge>
            {provider.setting === 'loungepair' && (
                <span className={provider.configured ? 'text-slate-500 dark:text-slate-400' : 'font-semibold text-rose-600 dark:text-rose-400'}>
                    {provider.configured ? 'Credentials set' : 'Credentials missing'}
                </span>
            )}
            {provider.pausedUntil && <Badge variant="destructive">Paused until {clock(provider.pausedUntil)}</Badge>}
        </div>
    );
}

function Stat({ id, label, value }: { id: string; label: string; value: number }) {
    return (
        <div data-testid={`stat-${id}`} className="rounded-lg border border-slate-200/80 bg-white p-4 dark:border-slate-800 dark:bg-slate-950">
            <p className="text-xs text-slate-500 dark:text-slate-400">{label}</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-50">{value}</p>
        </div>
    );
}

function Notice({ children }: { children: ReactNode }) {
    return (
        <p className="rounded-lg border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
            {children}
        </p>
    );
}

function FetchDetail({ fetch }: { fetch: LoungeFetch }) {
    return (
        <div data-testid={`fetch-${fetch.id}`} className="grid gap-4 md:grid-cols-2">
            <section>
                <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">Kept ({fetch.lounges.length})</h3>
                {fetch.lounges.length === 0 ? (
                    <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">None</p>
                ) : (
                    <ul className="mt-1 space-y-1 text-sm">
                        {fetch.lounges.map(l => (
                            <li key={l.id} className="flex flex-wrap gap-x-3">
                                <span className="font-medium text-slate-900 dark:text-slate-100">{l.name}</span>
                                <span className="text-slate-500 dark:text-slate-400">{l.kind}</span>
                                <span className="text-slate-500 dark:text-slate-400">{l.terminal ?? '—'}</span>
                                <span className="font-mono tabular-nums">{money(l.price)}</span>
                            </li>
                        ))}
                    </ul>
                )}
            </section>
            <section>
                <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">Dropped ({fetch.dropped.length})</h3>
                {fetch.dropped.length === 0 ? (
                    <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">None</p>
                ) : (
                    <ul className="mt-1 space-y-1 text-sm text-rose-700 dark:text-rose-300">
                        {fetch.dropped.map((d, i) => (
                            <li key={`${d.id ?? 'none'}-${i}`} className="flex flex-wrap gap-x-3">
                                <span className="font-medium">{d.name ?? 'No name'}</span>
                                <span>{d.detail ? `${REASONS[d.reason]}: ${d.detail}` : REASONS[d.reason]}</span>
                            </li>
                        ))}
                    </ul>
                )}
            </section>
        </div>
    );
}
```

Note: the airport filter's `<label>` wraps the text "Airport" and the input, so the textbox's accessible name is "Airport"; the checkbox's is "Problems only". The airport button's accessible name is `Show MNL` (its `aria-label`) while its text is `MNL`, which the tests read with `textContent`.

- [ ] **Step 5: Run the tests**

Run: `pnpm vitest run src/features/admin/components/lounge-log-view.test.tsx`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/features/admin/api/lounge-log.api.ts src/features/admin/components/lounge-log-view.tsx src/features/admin/components/lounge-log-view.test.tsx
git commit -m "feat(admin): the LoungePair log: every fetch of the last 15 minutes, failures and drops included"
```

---

## Task 8: The page and its link (app-v2)

**Files:**
- Create: `src/app/admin/(dashboard)/loungepair/page.tsx`
- Modify: `src/features/admin/components/admin-sidebar.tsx`
- Test: `src/features/admin/components/admin-sidebar.test.tsx` (unchanged)

- [ ] **Step 1: See the sidebar test fail once the page exists** — create `src/app/admin/(dashboard)/loungepair/page.tsx`:

```tsx
import { LoungeLogView } from '@/features/admin/components/lounge-log-view';

export default function AdminLoungePairPage() {
    return <LoungeLogView />;
}
```

Run: `pnpm vitest run src/features/admin/components/admin-sidebar.test.tsx`
Expected: FAIL, "links every page under (dashboard)": `/admin/loungepair` is on disk and not in the sidebar.

- [ ] **Step 2: Link it** — in `src/features/admin/components/admin-sidebar.tsx`, add `Sofa` to the lucide-react import, and after the TravelgateX item:

```tsx
            { href: '/admin/loungepair',   label: 'LoungePair',   icon: Sofa },
```

- [ ] **Step 3: Run the admin tests and the type check**

Run: `pnpm vitest run src/features/admin && pnpm type-check`
Expected: PASS, no type errors.

- [ ] **Step 4: Commit**

```bash
git add "src/app/admin/(dashboard)/loungepair/page.tsx" src/features/admin/components/admin-sidebar.tsx
git commit -m "feat(admin): LoungePair under Integrations"
```

---

## Task 9: Verify everything

- [ ] **Step 1: api-v2's full suite, types and lint**

Run (in api-v2): `npx vitest run; npx tsc --noEmit; npm run lint`
Expected: everything passes except `supportEscalations.postgres.test.ts`, which needs a database's environment (unrelated, as before). Lint: no new errors.

- [ ] **Step 2: app-v2's full suite, types and lint**

Run (in app-v2): `pnpm test; pnpm type-check; pnpm lint`
Expected: PASS. Under full-suite load a few files have failed before and passed alone (step-search, flight-lounges, recommended-referrals): rerun any failure alone before calling it real.

- [ ] **Step 3: In a browser, with the mock provider**

Start api-v2 on :4100 with `LOUNGE_PROVIDER=mock PORT=4100` and app-v2 on :3211 with `NEXT_PUBLIC_API_URL=http://localhost:4100/api/v2 NEXT_PUBLIC_SHOW_LOUNGES=true NEXT_DIST_DIR=.next-lounges` (afterwards restore app-v2's `tsconfig.json` with `git checkout -- tsconfig.json`; Next edits its include list). Block loungepair.com by hostname in the test browser (`/^https:\/\/(www\.)?loungepair\.com\//`, not `/loungepair\.com/`, which also blocks the photo proxy).

- Search MNL → HKG one way: Manila's cards each show a name over the price; no Hong Kong row (it failed).
- api-v2's console: `[lounges] fetched` per Manila lounge, `[lounges] dropped` for Transit Showers (`bad_link`, `showers.example`), `[lounges] airport failed` for HKG.
- `/admin/loungepair` (admin signed in, per the v2 QA recipe in memory): Mock badge; MNL answered with 1 dropped; HKG failed with the mock's error; open MNL to see the lounges and "Not a LoungePair link: showers.example"; Problems only; the airport box.

- [ ] **Step 4: In a browser, live**

Restart api-v2 with `LOUNGE_PROVIDER=loungepair` (credentials from its `.env`). Search DXB → HKG: the cards' names; `/admin/loungepair` shows Live, Credentials set, DXB and HKG fetches with their lounges. Nothing from LoungePair is saved to a file.

- [ ] **Step 5: Stop what was started**, by task id, and leave the user's own servers (app :3002, api :4000) alone.
