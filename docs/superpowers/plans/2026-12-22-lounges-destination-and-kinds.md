# Airport lounges: the destination's, and LoungePair's other offers — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Show the lounges a traveller can use after landing at the destination ("Landing in …"), and LoungePair's dining, spas, sleep pods and activities next to its lounges, each kind in its own row, wherever lounges are shown.

**Architecture:** api-v2's LoungePair provider stops dropping offers. It labels each one with a `kind` and with who can reach it (`access`). `POST /referrals/lounges` takes an optional `arrivals` list and answers it apart from `airports`, splitting by `access`. app-v2 asks for the destination as an `arrival` leg on the search page only, draws a row per kind inside each airport row, titles the section "Airport lounges and more" when anything is not a lounge, and gives the compare page a Type filter.

**Tech Stack:** api-v2: Express 4, zod, vitest, TypeScript. app-v2: Next.js 15 (App Router), React 18, TanStack Query 5, next-intl, Tailwind 4, lucide-react, vitest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-22-lounges-destination-and-kinds-design.md`

**Where:** both repos on `feat/airport-lounges`, in the worktrees
`C:\Users\USER\Documents\GitHub\cheapestgo-api-v2-nearby` (Tasks 1–3) and
`C:\Users\USER\Documents\GitHub\cheapestgo-app-v2-nearby` (Tasks 4–10). Run every command from that task's repo root.
Commit messages end with the line `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

**Ground rules from earlier lounge work:**
- No real LoungePair answer is saved anywhere (their terms allow keeping one 15 minutes). Test data is made up in their shape.
- A browser test must block `loungepair.com`: opening a `?ref=` link for real logs a click on their tracker.
- Do not stop dev servers you did not start (the user's app on :3002 and api on :4000 may be running).

---

## File map

**api-v2**
- `src/lib/lounges/types.ts`: `LOUNGE_KINDS`, `LoungeKind`, `LOUNGE_ACCESS`, `LoungeAccess`; `Lounge.kind`, `Lounge.access`; `LoungeSearch.arrivals`; `LoungesAnswer.arrivals`.
- `src/lib/lounges/normalize.ts`: `safeLounges` keeps a known `kind` (drops others) and `access` (defaults to `departures`).
- `src/lib/lounges/loungepair.ts`: maps every known `type` to a `kind`; reads `access` from the traffic wording.
- `src/lib/lounges/mock.ts`: made-up spa, sleep pod, arrivals-only and both-ways lounges.
- `src/services/lounges.service.ts`: answers `airports` and `arrivals` apart; cache key `v2`.
- `src/routes/referrals.route.ts`: doc comment only.
- Tests: `src/__tests__/lounges.normalize.test.ts`, `lounges.loungepair.test.ts`, `lounges.service.test.ts`, `referrals.route.test.ts`.

**app-v2**
- `src/features/referrals/api/lounges.api.ts`: `LOUNGE_KINDS`, `LoungeKind`, `Lounge.kind`, `LoungesResponse.arrivals`, `fetchLounges({ airports, arrivals, route })`.
- `src/features/referrals/lib/loungepair.ts`: `LoungeLeg` gains `'arrival'`; new `searchLoungeAirports`.
- `src/features/referrals/hooks/useLounges.ts`: asks with `arrivals` for `arrival` legs; builds groups from the right list.
- `src/features/referrals/lib/lounge-kinds.ts` (new): `KIND_ICONS`, `byKind`, `hasOtherKinds`.
- `src/features/referrals/components/lounge-photo.tsx`: the kind's icon in place of a missing photo.
- `src/features/referrals/lib/analytics.ts`: `lounge_clicked` carries `kind`.
- `src/features/referrals/components/airport-lounges.tsx`: landing row, kind rows, title rule; exports `loungesTitleKey`.
- `src/features/checkout/components/trip-lounges.tsx`, `src/features/trips/components/flight-lounges.tsx`: title rule.
- `src/features/referrals/lib/lounge-filters.ts`: `loungeKinds`; `arrangeLounges` filters by `kinds`.
- `src/features/referrals/components/lounge-page-filters.tsx`: Type section and chips.
- `src/features/referrals/components/lounges-view.tsx`: kind state, titles, count.
- `src/features/referrals/components/lounge-page-cards.tsx`: kind for the photo; `kind` in the click.
- `src/locales/{en,ko,ja,zh}.json`, `src/locales/NEEDS_NATIVE_REVIEW.md`, `src/locales/__tests__/lounges-keys.test.ts`.
- Tests under `src/features/referrals/__tests__/`, `src/features/checkout/components/__tests__/trip-lounges.test.tsx`.

---

## Task 1 (api-v2): `kind` and `access` on our lounge

Behaviour does not change yet: the provider still keeps lounges only and drops arrivals-only ones. This task adds the two fields and their cleaning.

**Files:**
- Modify: `src/lib/lounges/types.ts`
- Modify: `src/lib/lounges/normalize.ts`
- Modify: `src/lib/lounges/loungepair.ts` (`toLounge`, new `accessFrom`)
- Modify: `src/lib/lounges/mock.ts` (the mapped object)
- Test: `src/__tests__/lounges.normalize.test.ts`, `src/__tests__/lounges.loungepair.test.ts`, `src/__tests__/lounges.service.test.ts` (fixture only)

- [ ] **Step 1: Write the failing tests**

In `src/__tests__/lounges.normalize.test.ts`, give the `lounge` fixture the new fields:

```ts
const lounge = (over: Partial<Lounge> = {}): Lounge => ({
    id: 'l1',
    name: 'Garden Lounge',
    kind: 'lounge',
    terminal: 'Terminal 3',
    location: 'Airside, level 4',
    image: 'https://images.loungepair.com/l1.jpg',
    price: { amount: 30, currency: 'USD' },
    serves: null,
    access: 'departures',
    url: 'https://www.loungepair.com/at/MNL/garden-lounge/',
    ...over,
});
```

and add inside `describe('safeLounges', …)`:

```ts
    it('keeps what an offer is, and drops one we cannot name', () => {
        expect(safeLounges([lounge({ kind: 'spa' })])[0].kind).toBe('spa');
        expect(safeLounges([lounge({ kind: 'casino' as never })])).toEqual([]);
        expect(safeLounges([lounge({ kind: undefined as never })])).toEqual([]);
    });

    it('keeps who can get to it, and takes anything else for departures', () => {
        expect(safeLounges([lounge({ access: 'arrivals' })])[0].access).toBe('arrivals');
        expect(safeLounges([lounge({ access: 'both' })])[0].access).toBe('both');
        expect(safeLounges([lounge({ access: 'nobody' as never })])[0].access).toBe('departures');
        expect(safeLounges([lounge({ access: undefined as never })])[0].access).toBe('departures');
    });
```

In `src/__tests__/lounges.loungepair.test.ts`, the expected object in `it('maps a lounge, its terminal taken off the front of its location', …)` becomes:

```ts
        expect(await answered(experience())).toEqual([{
            id: 'example-airport-terminal-1-garden-lounge',
            name: 'Garden Lounge',
            kind: 'lounge',
            terminal: 'Terminal 1',
            location: 'Airside (after security) · International Departures',
            image: 'https://is.loungepair.com/images-prod/images/garden/1920x1080 Garden 2.jpg?v=1',
            price: { amount: 28, currency: 'USD' },
            serves: 'international',
            access: 'departures',
            url: 'https://www.loungepair.com/at/MNL/example-airport-terminal-1-garden-lounge/',
        }]);
```

In `src/__tests__/lounges.service.test.ts`, the `lounge` fixture gains `kind: 'lounge',` after `name` and `access: 'departures',` after `serves: null,`.

- [ ] **Step 2: Run the tests to see them fail**

Run: `npx vitest run src/__tests__/lounges.normalize.test.ts src/__tests__/lounges.loungepair.test.ts`
Expected: FAIL. `keeps what an offer is…` and `keeps who can get to it…` fail (`kind`/`access` undefined), and `maps a lounge…` fails because the object has no `kind`/`access`.

- [ ] **Step 3: Add the types**

In `src/lib/lounges/types.ts`, after `export type FlightKind = 'international' | 'domestic';` add:

```ts
/** What a partner sells at an airport, as our pages name it, in the order they show it. */
export const LOUNGE_KINDS = ['lounge', 'spa', 'sleep', 'dining', 'activity'] as const;
export type LoungeKind = (typeof LOUNGE_KINDS)[number];

/** Who can get to it: travellers flying out, travellers who have landed, or both. */
export const LOUNGE_ACCESS = ['departures', 'arrivals', 'both'] as const;
export type LoungeAccess = (typeof LOUNGE_ACCESS)[number];
```

and in `interface Lounge` add, after `name: string;`:

```ts
    /** What it is: a lounge, a spa, sleep pods, somewhere to eat, something to do. */
    kind: LoungeKind;
```

and after the `serves` field:

```ts
    /** Who can get to it. `departures` when the partner does not say. */
    access: LoungeAccess;
```

- [ ] **Step 4: Clean the two fields**

In `src/lib/lounges/normalize.ts`, change the type import to:

```ts
import { LOUNGE_ACCESS, LOUNGE_KINDS, type Lounge, type LoungeAccess, type LoungeKind, type LoungePrice } from '@/lib/lounges/types';
```

add after the `price` function:

```ts
const kindOf = (raw: unknown): LoungeKind | null =>
    (LOUNGE_KINDS as readonly unknown[]).includes(raw) ? (raw as LoungeKind) : null;

const accessOf = (raw: unknown): LoungeAccess =>
    (LOUNGE_ACCESS as readonly unknown[]).includes(raw) ? (raw as LoungeAccess) : 'departures';
```

and replace `safeLounges` with:

```ts
/**
 * A provider's lounges, cleaned: one without an id, a name, a kind we can name or a LoungePair page
 * is dropped, as is a second with the same id; who can get to one is `departures` unless it says
 * otherwise. The rest come back cheapest first, unpriced last.
 */
export function safeLounges(raw: Lounge[]): Lounge[] {
    const seen = new Set<string>();
    const kept: Lounge[] = [];
    for (const lounge of raw) {
        const id = words(lounge.id);
        const name = words(lounge.name);
        const kind = kindOf(lounge.kind);
        const url = loungePairPage(lounge.url);
        if (!id || !name || !kind || !url || seen.has(id)) continue;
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
    return kept.sort(cheapestFirst);
}
```

- [ ] **Step 5: Fill the fields where lounges are made**

In `src/lib/lounges/loungepair.ts`, change the type import to:

```ts
import type { FlightKind, Lounge, LoungeAccess, LoungeProvider } from '@/lib/lounges/types';
```

In `toLounge`, the returned object gains `kind: 'lounge',` after `name: raw.name,` and `access: accessFrom(traffic),` after `serves: servesOnly(traffic),`. Add after `servesOnly`:

```ts
/** "Departures & Arrivals" is both; "Arrivals" or "International Arrivals" only arrivals; anything else departures. */
function accessFrom(traffic: string): LoungeAccess {
    const arrivals = /\barrivals?\b/i.test(traffic);
    const departures = /\bdepartures?\b/i.test(traffic);
    if (arrivals && departures) return 'both';
    return arrivals ? 'arrivals' : 'departures';
}
```

In `src/lib/lounges/mock.ts`, the object returned in `airportLounges` gains `kind: 'lounge',` after `name,` and `access: 'departures',` after `serves: null,`.

- [ ] **Step 6: Run the tests to see them pass, and type-check**

Run: `npx vitest run src/__tests__/lounges.normalize.test.ts src/__tests__/lounges.loungepair.test.ts src/__tests__/lounges.service.test.ts`
Expected: PASS.
Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 7: Commit**

```bash
git add src/lib/lounges/types.ts src/lib/lounges/normalize.ts src/lib/lounges/loungepair.ts src/lib/lounges/mock.ts src/__tests__/lounges.normalize.test.ts src/__tests__/lounges.loungepair.test.ts src/__tests__/lounges.service.test.ts
git commit -m "feat(lounges): what each offer is, and who can get to it" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

## Task 2 (api-v2): the airports a trip lands at, answered apart

**Files:**
- Modify: `src/lib/lounges/types.ts` (`LoungeSearch`, `LoungesAnswer`)
- Modify: `src/services/lounges.service.ts`
- Modify: `src/routes/referrals.route.ts` (doc comment)
- Test: `src/__tests__/lounges.normalize.test.ts`, `src/__tests__/lounges.service.test.ts`, `src/__tests__/referrals.route.test.ts`

- [ ] **Step 1: Write the failing tests**

In `src/__tests__/lounges.normalize.test.ts`, inside `describe('LoungeSearch', …)`:

```ts
    it('takes the airports the trip lands at, checked as the others are', () => {
        expect(LoungeSearch.parse({ airports: ['MNL'], arrivals: ['icn', 'ICN'] })).toEqual({ airports: ['MNL'], arrivals: ['ICN'] });
        expect(LoungeSearch.parse({ airports: ['MNL'], arrivals: [] })).toEqual({ airports: ['MNL'], arrivals: [] });
        expect(LoungeSearch.safeParse({ airports: ['MNL'], arrivals: ['Seoul'] }).success).toBe(false);
        expect(LoungeSearch.safeParse({ airports: ['MNL'], arrivals: ['MNL', 'ICN', 'NRT', 'KIX', 'SIN'] }).success).toBe(false);
    });
```

In `src/__tests__/lounges.service.test.ts`:

1. `it('answers no airports, and touches nothing, when no provider is configured', …)`: the expected value becomes `{ airports: [], arrivals: [], partner: null, mode: null }`.
2. `it('answers every airport asked, in order, …', …)`: add `arrivals: [],` to the expected object.
3. Replace every `'lounges:v1:loungepair:live:` with `'lounges:v2:loungepair:live:` (four places).
4. Add inside `describe('airportLounges', …)`:

```ts
    it('answers the airports the trip lands at apart, with what serves arrivals, and asks once for an airport in both', async () => {
        const p = provider({
            airportLounges: vi.fn(async () => [
                { ...lounge('ICN', 'out', 10), access: 'departures' as const },
                { ...lounge('ICN', 'in', 20), access: 'arrivals' as const },
                { ...lounge('ICN', 'either', 30), access: 'both' as const },
            ]),
        });
        providerMock.current = p;
        const answer = await airportLounges(LoungeSearch.parse({ airports: ['ICN'], arrivals: ['ICN'] }));
        expect(answer.airports.map(a => [a.airport, a.lounges.map(l => l.id)])).toEqual([['ICN', ['out', 'either']]]);
        expect(answer.arrivals.map(a => [a.airport, a.city, a.lounges.map(l => l.id)])).toEqual([['ICN', 'Seoul', ['in', 'either']]]);
        expect(p.airportLounges).toHaveBeenCalledTimes(1);
    });

    it('leaves out the arrival lounges the other kind of flight lands at', async () => {
        providerMock.current = provider({
            airportLounges: vi.fn(async () => [
                { ...lounge('ICN', 'abroad', 10), access: 'arrivals' as const, serves: 'international' as const },
                { ...lounge('ICN', 'home', 20), access: 'arrivals' as const, serves: 'domestic' as const },
            ]),
        });
        const answer = await airportLounges(LoungeSearch.parse({
            airports: ['MNL'], arrivals: ['ICN'], route: { origin: 'MNL', destination: 'ICN' },
        }));
        expect(answer.arrivals[0].lounges.map(l => l.id)).toEqual(['abroad']);
    });

    it('never asks about a landing airport not on our list', async () => {
        const p = provider();
        providerMock.current = p;
        const answer = await airportLounges(LoungeSearch.parse({ airports: ['MNL'], arrivals: ['ZZZ'] }));
        expect(answer.arrivals).toEqual([{ airport: 'ZZZ', city: null, airportUrl: 'https://www.loungepair.com/at/ZZZ/', lounges: [] }]);
        expect(p.airportLounges).toHaveBeenCalledTimes(1);
    });
```

In `src/__tests__/referrals.route.test.ts`, inside `describe('POST /referrals/lounges', …)`:

```ts
    it('passes on the airports the trip lands at', async () => {
        airportLounges.mockResolvedValue({ airports: [], arrivals: [], partner: 'loungepair', mode: 'live' });
        const res = await postLounges({ airports: ['MNL'], arrivals: ['icn', 'ICN'] });
        expect(res.status).toBe(200);
        expect(airportLounges).toHaveBeenCalledWith({ airports: ['MNL'], arrivals: ['ICN'] });
    });
```

and add two rows to the `it.each` table of refusals:

```ts
        ['a city name where it lands', { airports: ['MNL'], arrivals: ['Seoul'] }],
        ['five airports where it lands', { airports: ['MNL'], arrivals: ['MNL', 'ICN', 'NRT', 'KIX', 'SIN'] }],
```

- [ ] **Step 2: Run the tests to see them fail**

Run: `npx vitest run src/__tests__/lounges.normalize.test.ts src/__tests__/lounges.service.test.ts src/__tests__/referrals.route.test.ts`
Expected: FAIL. `arrivals` is stripped by zod, the answers have no `arrivals`, and the cache keys are still `v1`.

- [ ] **Step 3: Accept and answer `arrivals`**

In `src/lib/lounges/types.ts`, replace the `LoungeSearch` block with:

```ts
/** IATA codes, 0 or 1 to 4 of them, upper-cased, repeats dropped, in the order given. */
const codes = (least: number) => z.array(iata).min(least).max(4).transform(list => [...new Set(list)]);

/**
 * POST /api/v2/referrals/lounges: the airports a trip leaves from (`airports`), in the order it
 * leaves them; the airports it lands at (`arrivals`), asked only by the flight search page; and the
 * trip's two ends (`route`), which say whether it is a domestic or an international flight. Without
 * `route` no lounge is left out on that account.
 */
export const LoungeSearch = z.object({
    airports: codes(1),
    arrivals: codes(0).optional(),
    route: z.object({ origin: iata, destination: iata }).optional(),
});
```

and in `interface LoungesAnswer`, after `airports`:

```ts
    /** One per airport the trip lands at, in the order asked; [] when none were asked about. */
    arrivals: AirportLounges[];
```

Update the `airports` doc above it to: `/** One per airport the trip leaves from, in the order asked: what serves departures. */`

In `src/services/lounges.service.ts`, replace `const NONE…` and `airportLounges` with:

```ts
const NONE: LoungesAnswer = { airports: [], arrivals: [], partner: null, mode: null };
const inFlight = new Map<string, Promise<Lounge[]>>();

export async function airportLounges(search: LoungeSearch): Promise<LoungesAnswer> {
    const provider = loungeProvider();
    if (!provider) return NONE;
    const flight = flightKind(search.route);
    const reachable = (l: Lounge) => !flight || !l.serves || l.serves === flight;

    /** One airport's offers that `wanted` keeps and the trip's kind of flight can reach. */
    const answer = async (airport: string, wanted: (l: Lounge) => boolean): Promise<AirportLounges> => {
        const listed = getAirportByCode(airport);
        const lounges = listed ? await loungesAt(provider, airport) : [];
        return {
            airport,
            city: listed?.city ?? null,
            airportUrl: loungePairAirportUrl(airport),
            lounges: lounges.filter(l => wanted(l) && reachable(l)),
        };
    };

    const [airports, arrivals] = await Promise.all([
        Promise.all(search.airports.map(a => answer(a, l => l.access !== 'arrivals'))),
        Promise.all((search.arrivals ?? []).map(a => answer(a, l => l.access !== 'departures'))),
    ]);
    return { airports, arrivals, partner: provider.partner, mode: provider.mode };
}
```

In `loungesAt`, change the key to:

```ts
    // v2: lists kept before then hold no other kinds and no arrival lounges.
    const key = provider.mode === 'mock' ? null : `lounges:v2:${provider.partner}:${provider.mode}:${airport}`;
```

Replace the service's top doc comment with:

```ts
/**
 * The "Airport lounges" under the flight results (POST /api/v2/referrals/lounges): for each airport
 * the trip leaves from, the provider's offers a departing traveller can reach (`airports`), and for
 * each airport it lands at, those an arriving one can (`arrivals`), cleaned (safeLounges), cheapest
 * first, and without those only the other kind of flight can reach: a lounge past domestic security
 * is no use on the way abroad, and LoungePair pays only for a pass that gets used.
 *
 * Only airports on our own list (lib/airports.ts) are asked about. This route is public, and
 * LoungePair's terms forbid finding airports by guessing codes, whoever does it with our token.
 *
 * One airport at a time, whichever list it is in, each kept CACHE_TTL_SECONDS (an empty answer too:
 * an airport with no offers is not asked about again for a while), and the same airport asked twice
 * at once makes one call. A provider that fails or takes longer than TIMEOUT_MS gives that airport
 * nothing (logged, not kept); the other airports still answer, and the page never waits on it.
 */
```

In `src/routes/referrals.route.ts`, replace the doc comment above `router.post('/lounges', …)` with:

```ts
/**
 * POST /api/v2/referrals/lounges — the "Airport lounges" section under the flight search results,
 * and the pages that show lounges for a booked trip. The body is `{ airports, arrivals?, route? }`:
 * the IATA codes the trip leaves from (1 to 4), those it lands at (0 to 4, the flight search page
 * only), and its two ends, `{ origin, destination }`, which leave out what the other kind of flight,
 * domestic or international, is for. The answer is `{ airports, arrivals, partner, mode }`, one entry
 * per airport in the order asked, each with its offers cheapest first: what serves departures in
 * `airports`, what serves arrivals in `arrivals`. Links carry no tag: the app adds its brand's as the
 * visitor leaves. A provider that fails or is not configured answers 200 with nothing: the page
 * hides the section.
 */
```

- [ ] **Step 4: Run the tests to see them pass, and type-check**

Run: `npx vitest run src/__tests__/lounges.normalize.test.ts src/__tests__/lounges.service.test.ts src/__tests__/referrals.route.test.ts`
Expected: PASS.
Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 5: Commit**

```bash
git add src/lib/lounges/types.ts src/services/lounges.service.ts src/routes/referrals.route.ts src/__tests__/lounges.normalize.test.ts src/__tests__/lounges.service.test.ts src/__tests__/referrals.route.test.ts
git commit -m "feat(lounges): the airports a trip lands at, answered apart" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

## Task 3 (api-v2): every kind LoungePair sells, arrival lounges too

**Files:**
- Modify: `src/lib/lounges/loungepair.ts`
- Modify: `src/lib/lounges/mock.ts`
- Modify: `src/lib/lounges/types.ts` (doc of `LoungeProvider` and the file header)
- Test: `src/__tests__/lounges.loungepair.test.ts`

- [ ] **Step 1: Write the failing tests**

In `src/__tests__/lounges.loungepair.test.ts`, replace
`it.each(['DINING', 'SPA', 'SLEEP', 'ACTIVITY'])('leaves out a %s: the section says lounges', …)` with:

```ts
    it.each([['LOUNGE', 'lounge'], ['SPA', 'spa'], ['SLEEP', 'sleep'], ['DINING', 'dining'], ['ACTIVITY', 'activity']])(
        'keeps a %s, as a %s',
        async (type, kind) => {
            expect((await answered(experience({ type })))[0].kind).toBe(kind);
        },
    );

    it('leaves out a kind we cannot name', async () => {
        expect(await answered(experience({ type: 'PARKING' }), experience({ slug: 'b', type: 'constructor' }))).toEqual([]);
    });
```

and replace `it.each([...])('keeps only what a departing traveller can use: %s', …)` with:

```ts
    it.each([
        ['Terminal 1 · Arrivals hall (landside), after exiting baggage claim · International Arrivals', 'arrivals'],
        ['Terminal 3 · Arrivals hall (landside), after exiting baggage claim · Arrivals', 'arrivals'],
        ['Terminal 2 · Landside (before security) · Departures & Arrivals', 'both'],
        ['Terminal 1 · Airside (after security) · International Departures', 'departures'],
        ['Main Terminal · After security control · Schengen Departures', 'departures'],
        ['Main building', 'departures'],
        [null, 'departures'],
    ])('says who can get to it: %s', async (location, access) => {
        expect((await answered(experience({ location })))[0].access).toBe(access);
    });
```

and add a row to the `says whose flights a lounge serves` table:

```ts
        ['Terminal 1 · Arrivals hall (landside), after exiting baggage claim · International Arrivals', 'international'],
```

- [ ] **Step 2: Run the tests to see them fail**

Run: `npx vitest run src/__tests__/lounges.loungepair.test.ts`
Expected: FAIL. Spas and the rest are dropped (`[0]` is undefined), and arrivals-only lounges are dropped.

- [ ] **Step 3: Keep every kind we can name, and arrival lounges**

In `src/lib/lounges/loungepair.ts`, change the type import to:

```ts
import type { FlightKind, Lounge, LoungeAccess, LoungeKind, LoungeProvider } from '@/lib/lounges/types';
```

add above `toLounge`:

```ts
/** LoungePair's types, as ours. Anything else it sells is left out: we cannot name it on a page. */
const KINDS = new Map<string, LoungeKind>([
    ['LOUNGE', 'lounge'], ['SPA', 'spa'], ['SLEEP', 'sleep'], ['DINING', 'dining'], ['ACTIVITY', 'activity'],
]);
```

and replace `toLounge` with:

```ts
/** What LoungePair sells there, as ours, with who can get to it; null for a kind we cannot name. */
function toLounge(raw: Experience): Lounge | null {
    const kind = KINDS.get(raw.type);
    if (!kind) return null;
    const parts = (raw.location ?? '').split(' · ').map(p => p.trim()).filter(Boolean);
    const traffic = parts[parts.length - 1] ?? '';
    return {
        id: raw.slug,
        name: raw.name,
        kind,
        terminal: parts.length > 1 ? parts[0] : null,
        location: (parts.length > 1 ? parts.slice(1) : parts).join(' · ') || null,
        image: raw.image ?? null,
        price: adultPrice(raw),
        serves: servesOnly(traffic),
        access: accessFrom(traffic),
        url: raw.url,
    };
}
```

In the file header comment, replace the sentence about what it maps with:
`* LoungePair's Airport Discovery API (LOUNGE_PROVIDER=loungepair): everything it sells at one airport that we can name (lounges, spas, sleep pods, dining, activities), mapped onto our `Lounge`, with who can get to each.`

In `src/lib/lounges/types.ts`, replace the doc above `interface LoungeProvider` with:

```ts
/**
 * A source of airport lounges and the rest the partner sells there: one airport at a time, every
 * price in one currency (they are sorted by amount), each offer with its kind and who can get to it.
 */
```

and the file header's first sentence with:
`* Airport lounges: passes LoungePair sells (lounges, and its spas, sleep pods, dining and activities), shown under the flight search results for the airports the trip leaves from and lands at, and for a booked trip.`

- [ ] **Step 4: Made-up offers of every kind**

Replace `src/lib/lounges/mock.ts` with:

```ts
import { loungePairAirportUrl } from '@/lib/lounges/normalize';
import type { Lounge, LoungeAccess, LoungeKind, LoungeProvider } from '@/lib/lounges/types';

/**
 * Made-up offers for local development (LOUNGE_PROVIDER=mock), so the "Airport lounges" section
 * can be worked on without LoungePair's credentials. Never calls anyone; the same airport always
 * gets the same offers.
 *
 * Manila has five lounges (more than one row of cards), one of them unpriced, a spa and a sleep pod;
 * Seoul Incheon two lounges, one for arrivals only and one for arrivals and departures alike; Tokyo
 * Narita one lounge; anywhere else nothing. No photos: the kind's icon stands in. Every link is the
 * airport's real LoungePair page, so a click lands somewhere.
 */
type Made = {
    name: string;
    kind?: LoungeKind;
    terminal: string | null;
    location: string | null;
    usd: number | null;
    access?: LoungeAccess;
};

const MADE_UP: Record<string, Made[]> = {
    MNL: [
        { name: 'Garden Lounge', terminal: 'Terminal 3', location: 'Airside, level 4', usd: 30 },
        { name: 'Skyline Lounge', terminal: 'Terminal 1', location: null, usd: 35 },
        { name: 'Runway Lounge', terminal: 'Terminal 1', location: 'Near gate 7', usd: null },
        { name: 'Harbour Lounge', terminal: 'Terminal 3', location: 'Airside, near gate 112', usd: 42 },
        { name: 'Terrace Lounge', terminal: 'Terminal 2', location: null, usd: 28 },
        { name: 'Wellness Spa', kind: 'spa', terminal: 'Terminal 3', location: 'Airside, level 3', usd: 40 },
        { name: 'Nap Pods', kind: 'sleep', terminal: 'Terminal 3', location: 'Airside, near gate 104', usd: 22 },
    ],
    ICN: [
        { name: 'Harbour Lounge', terminal: 'Terminal 1', location: 'Airside, near gate 11', usd: 39 },
        { name: 'Skyline Lounge', terminal: 'Terminal 2', location: null, usd: 45 },
        { name: 'Arrivals Lounge', terminal: 'Terminal 1', location: 'Arrivals hall (landside)', usd: 25, access: 'arrivals' },
        { name: 'Plaza Lounge', terminal: 'Terminal 2', location: 'Landside (before security)', usd: 33, access: 'both' },
    ],
    NRT: [
        { name: 'Garden Lounge', terminal: 'Terminal 1', location: 'Airside, near gate 21', usd: 28 },
    ],
};

export class MockLoungeProvider implements LoungeProvider {
    readonly partner = 'loungepair' as const;
    readonly mode = 'mock' as const;

    /** Answers at once, so the deadline the service gives it never comes into play. */
    async airportLounges(airport: string, _signal?: AbortSignal): Promise<Lounge[]> {
        return (MADE_UP[airport] ?? []).map((m, i) => ({
            id: `mock-${airport}-${i + 1}`,
            name: m.name,
            kind: m.kind ?? 'lounge',
            terminal: m.terminal,
            location: m.location,
            image: null,
            price: m.usd === null ? null : { amount: m.usd, currency: 'USD' },
            serves: null,
            access: m.access ?? 'departures',
            url: loungePairAirportUrl(airport),
        }));
    }
}
```

- [ ] **Step 5: Run the tests to see them pass, and the whole suite and type-check**

Run: `npx vitest run src/__tests__/lounges.loungepair.test.ts`
Expected: PASS.
Run: `npx vitest run src/__tests__/lounges` and `npx vitest run src/__tests__/referrals.route.test.ts`
Expected: PASS. (`lounges.provider.test.ts`'s made-up-lounge checks still hold: more than three at Manila, one unpriced, all kept by the cleaning.)
Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 6: Pin the made-up offers' kinds**

In `src/__tests__/lounges.provider.test.ts`, add inside `describe('the made-up lounges', …)`:

```ts
    it('has every row the pages show: a spa and a sleep pod at Manila, arrivals and both at Seoul', async () => {
        const kinds = (await mock.airportLounges('MNL', signal)).map(l => l.kind);
        expect(kinds).toEqual(expect.arrayContaining(['lounge', 'spa', 'sleep']));
        const access = (await mock.airportLounges('ICN', signal)).map(l => l.access);
        expect(access).toEqual(expect.arrayContaining(['departures', 'arrivals', 'both']));
    });
```

Run: `npx vitest run src/__tests__/lounges.provider.test.ts`
Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add src/lib/lounges/loungepair.ts src/lib/lounges/mock.ts src/lib/lounges/types.ts src/__tests__/lounges.loungepair.test.ts src/__tests__/lounges.provider.test.ts
git commit -m "feat(lounges): every kind LoungePair sells, and the lounges for arrivals" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

## Task 4 (app-v2): asking for the airport a trip lands at

**Files:**
- Modify: `src/features/referrals/api/lounges.api.ts`
- Modify: `src/features/referrals/lib/loungepair.ts`
- Modify: `src/features/referrals/hooks/useLounges.ts`
- Modify: `src/features/referrals/__tests__/lounge-fixtures.ts`
- Test: `src/features/referrals/__tests__/loungepair.test.ts`, `src/features/referrals/__tests__/useLounges.test.tsx`

- [ ] **Step 1: Update the fixtures**

In `src/features/referrals/__tests__/lounge-fixtures.ts`, `loungeAt` gains `kind: 'lounge',` after `name: \`Lounge ${n}\`,`, and `answer` becomes:

```ts
export const answer = (...airports: AirportLounges[]): LoungesResponse =>
    ({ airports, arrivals: [], partner: 'loungepair', mode: 'mock' });
```

- [ ] **Step 2: Write the failing tests**

In `src/features/referrals/__tests__/loungepair.test.ts`, change the import to
`import { loungeAirports, loungePairRef, searchLoungeAirports, withLoungePairRef } from '../lib/loungepair';` and add:

```ts
describe('searchLoungeAirports', () => {
    const ONE_WAY = { origin: 'MNL', destination: 'ICN', returnDate: null };

    it('is the origin, then the destination as the trip lands there, on a one-way trip', () => {
        expect(searchLoungeAirports(ONE_WAY)).toEqual([
            { code: 'MNL', leg: 'outbound' },
            { code: 'ICN', leg: 'arrival' },
        ]);
    });

    it('adds the destination again, which the return leaves from, on a round trip', () => {
        expect(searchLoungeAirports({ ...ONE_WAY, returnDate: '2027-01-20' })).toEqual([
            { code: 'MNL', leg: 'outbound' },
            { code: 'ICN', leg: 'arrival' },
            { code: 'ICN', leg: 'return' },
        ]);
    });

    it('is the origin alone when the trip goes nowhere, and none without a search', () => {
        expect(searchLoungeAirports({ ...ONE_WAY, destination: 'MNL' })).toEqual([{ code: 'MNL', leg: 'outbound' }]);
        expect(searchLoungeAirports(null)).toEqual([]);
    });
});
```

In `src/features/referrals/__tests__/useLounges.test.tsx`, add inside `describe('useLounges', …)`:

```ts
    it('asks for the airport the trip lands at apart, and answers it in its place in the trip', async () => {
        api.post.mockResolvedValue({ ...answer(airport('MNL', 'Manila', 1), airport('ICN', 'Seoul', 2)), arrivals: [airport('ICN', 'Seoul', 1)] });
        const { result } = renderLounges([
            { code: 'MNL', leg: 'outbound' }, { code: 'ICN', leg: 'arrival' }, { code: 'ICN', leg: 'return' },
        ]);
        await waitFor(() => expect(result.current.status).toBe('ready'));
        expect(api.post).toHaveBeenCalledWith(
            '/referrals/lounges', { airports: ['MNL', 'ICN'], arrivals: ['ICN'], route: ROUTE }, expect.objectContaining({ signal: expect.any(AbortSignal) }),
        );
        const groups = result.current.status === 'ready' ? result.current.groups : [];
        expect(groups.map(g => [g.airport, g.leg, g.lounges.length])).toEqual([
            ['MNL', 'outbound', 1], ['ICN', 'arrival', 1], ['ICN', 'return', 2],
        ]);
    });

    it('takes an answer without arrivals for none', async () => {
        api.post.mockResolvedValue({ airports: [airport('MNL', 'Manila', 1)], partner: 'loungepair', mode: 'mock' });
        const { result } = renderLounges([{ code: 'MNL', leg: 'outbound' }, { code: 'ICN', leg: 'arrival' }]);
        await waitFor(() => expect(result.current.status).toBe('ready'));
        expect(result.current).toEqual({ status: 'ready', groups: [{ ...airport('MNL', 'Manila', 1), leg: 'outbound' }] });
    });
```

- [ ] **Step 3: Run the tests to see them fail**

Run: `npx vitest run src/features/referrals/__tests__/loungepair.test.ts src/features/referrals/__tests__/useLounges.test.tsx`
Expected: FAIL. `searchLoungeAirports` is not exported, and the body has no `arrivals`.

- [ ] **Step 4: The shapes and the request**

Replace `src/features/referrals/api/lounges.api.ts` with:

```ts
import { http } from '@/shared/lib/http';

/** What LoungePair sells at an airport, in the order our pages show them. */
export const LOUNGE_KINDS = ['lounge', 'spa', 'sleep', 'dining', 'activity'] as const;
export type LoungeKind = (typeof LOUNGE_KINDS)[number];

/** One offer as api-v2 answers it (POST /referrals/lounges): a lounge, or a spa, sleep pod, meal or activity. Links carry no tag yet. */
export interface Lounge {
    id: string;
    name: string;
    /** What it is. */
    kind: LoungeKind;
    terminal: string | null;
    location: string | null;
    /** https only. */
    image: string | null;
    /** The headline ("from") price, in LoungePair's currency. */
    price: { amount: number; currency: string } | null;
    /** The offer's LoungePair page. */
    url: string;
}

export interface AirportLounges {
    airport: string;
    city: string | null;
    /** Cheapest first, unpriced last, every kind together. */
    lounges: Lounge[];
}

export interface LoungesResponse {
    /** One per airport the trip leaves from, in the order asked: what serves departures. */
    airports: AirportLounges[];
    /** One per airport the trip lands at, in the order asked: what serves arrivals. Not sent by an api-v2 from before 2026-12-22. */
    arrivals?: AirportLounges[];
    partner: 'loungepair' | null;
    /** `live`: LoungePair's own; `mock`: made up, local only. */
    mode: 'live' | 'mock' | null;
}

/** The trip's two ends: with them api-v2 leaves out lounges only the other kind of flight can reach. */
export interface LoungeRoute {
    origin: string;
    destination: string;
}

export interface LoungesAsked {
    /** Where the trip leaves from. */
    airports: string[];
    /** Where it lands, when the page shows that; [] otherwise. */
    arrivals: string[];
    route: LoungeRoute | null;
}

/** The offers at a trip's airports. LoungePair's credentials stay on the server. */
export function fetchLounges({ airports, arrivals, route }: LoungesAsked, signal?: AbortSignal): Promise<LoungesResponse> {
    return http.post<LoungesResponse>('/referrals/lounges', {
        airports,
        ...(arrivals.length > 0 ? { arrivals } : {}),
        ...(route ? { route } : {}),
    }, { signal });
}
```

In `src/features/referrals/lib/loungepair.ts`, replace the `LoungeLeg` type and its comment with:

```ts
/**
 * Which part of the trip an airport's offers are for: flying out, landing, or flying home. Only the
 * flight search page asks about landing (`searchLoungeAirports`).
 */
export type LoungeLeg = 'outbound' | 'arrival' | 'return';
```

and add at the end of the file:

```ts
/**
 * The airports the "Airport lounges" section under the flight results shows, in trip order: the
 * origin, the destination as the trip lands there, and on a round trip the destination again, which
 * the return leaves from. No search, no airports.
 */
export function searchLoungeAirports(
    query: Pick<ReferralFlightsQuery, 'origin' | 'destination' | 'returnDate'> | null,
): LoungeAirport[] {
    if (!query) return [];
    const [out, ...home] = loungeAirports(query);
    if (query.destination === query.origin) return [out];
    return [out, { code: query.destination, leg: 'arrival' }, ...home];
}
```

- [ ] **Step 5: The hook asks with both lists**

In `src/features/referrals/hooks/useLounges.ts`, replace the doc comment and body of `useLounges` with:

```ts
/**
 * The offers at the trip's airports, for the "Airport lounges" section, on the trip `route`
 * describes: `airports` in the order the page shows them, an `arrival` leg asked about as where the
 * trip lands, the others as where it leaves from. Asked once per trip and again every KEEP_MS while
 * the page is looked at (on return, when it was not), so no price on it is older than LoungePair
 * allows. A failure is logged and hides the section, prices already shown too; it is not retried,
 * and it is never an error the traveller sees. Where lounges are not shown (`loungesVisible`)
 * nothing is asked.
 */
export function useLounges(airports: LoungeAirport[], route: LoungeRoute | null): LoungesState {
    const departing = airports.filter(a => a.leg !== 'arrival').map(a => a.code);
    const landing = airports.filter(a => a.leg === 'arrival').map(a => a.code);
    // api-v2 answers where a trip lands only beside where it leaves from, which every page has.
    const enabled = departing.length > 0 && loungesVisible();
    const answer = useQuery({
        queryKey: ['lounges', departing, landing, route?.origin, route?.destination],
        queryFn: async () => {
            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), CLIENT_TIMEOUT_MS);
            try {
                return await fetchLounges({ airports: departing, arrivals: landing, route }, controller.signal);
            } catch (err) {
                console.warn('[lounges] airport lounges unavailable', err);
                throw err;
            } finally {
                clearTimeout(timer);
            }
        },
        enabled,
        staleTime: KEEP_MS,
        gcTime: KEEP_MS,
        refetchInterval: KEEP_MS,
        refetchOnWindowFocus: true,
        refetchOnReconnect: false,
        retry: false,
    });

    if (!enabled || answer.isError) return { status: 'hidden' };
    if (answer.isPending) return { status: 'loading' };
    const groups = airports.flatMap((a): LoungeGroup[] => {
        const list = (a.leg === 'arrival' ? answer.data.arrivals : answer.data.airports) ?? [];
        const found = list.find(g => g.airport === a.code);
        return found && found.lounges.length > 0 ? [{ ...found, leg: a.leg }] : [];
    });
    return groups.length > 0 ? { status: 'ready', groups } : { status: 'hidden' };
}
```

Update the `LoungeGroup` doc to `/** An airport with offers, and which part of the trip they are for. */`.

- [ ] **Step 6: Run the tests to see them pass**

Run: `npx vitest run src/features/referrals/__tests__/loungepair.test.ts src/features/referrals/__tests__/useLounges.test.tsx src/features/referrals/__tests__/lounges-page.test.ts`
Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add src/features/referrals/api/lounges.api.ts src/features/referrals/lib/loungepair.ts src/features/referrals/hooks/useLounges.ts src/features/referrals/__tests__/lounge-fixtures.ts src/features/referrals/__tests__/loungepair.test.ts src/features/referrals/__tests__/useLounges.test.tsx
git commit -m "feat(lounges): ask where the trip lands, apart from where it leaves" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

## Task 5 (app-v2): kinds, their order and their icons

**Files:**
- Create: `src/features/referrals/lib/lounge-kinds.ts`
- Modify: `src/features/referrals/components/lounge-photo.tsx`
- Test: `src/features/referrals/__tests__/lounge-kinds.test.ts`

- [ ] **Step 1: Write the failing test**

Create `src/features/referrals/__tests__/lounge-kinds.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { loungeAt } from './lounge-fixtures';
import { LOUNGE_KINDS, type Lounge } from '../api/lounges.api';
import { KIND_ICONS, byKind, hasOtherKinds } from '../lib/lounge-kinds';

/** LoungePair's offers a row per kind: lounges first, then spas, sleep pods, dining and activities. */

describe('byKind', () => {
    it('puts lounges first, then the rest in order, each in the order given, with no empty row', () => {
        const offers = [
            loungeAt('DXB', 1, { kind: 'dining' }), loungeAt('DXB', 2), loungeAt('DXB', 3, { kind: 'spa' }),
            loungeAt('DXB', 4), loungeAt('DXB', 5, { kind: 'activity' }),
        ];
        expect(byKind(offers, l => l.kind).map(r => [r.kind, r.items.map(l => l.id)])).toEqual([
            ['lounge', ['DXB-2', 'DXB-4']],
            ['spa', ['DXB-3']],
            ['dining', ['DXB-1']],
            ['activity', ['DXB-5']],
        ]);
    });

    it('is no rows for nothing', () => {
        expect(byKind([] as Lounge[], l => l.kind)).toEqual([]);
    });
});

describe('hasOtherKinds', () => {
    it('is whether anything is not a lounge', () => {
        expect(hasOtherKinds([loungeAt('MNL', 1), loungeAt('MNL', 2)])).toBe(false);
        expect(hasOtherKinds([loungeAt('MNL', 1), loungeAt('MNL', 2, { kind: 'sleep' })])).toBe(true);
        expect(hasOtherKinds([])).toBe(false);
    });
});

describe('KIND_ICONS', () => {
    it('has an icon for every kind', () => {
        LOUNGE_KINDS.forEach(kind => expect(KIND_ICONS[kind]).toBeTruthy());
    });
});
```

- [ ] **Step 2: Run it to see it fail**

Run: `npx vitest run src/features/referrals/__tests__/lounge-kinds.test.ts`
Expected: FAIL, "Cannot find module '../lib/lounge-kinds'".

- [ ] **Step 3: Write the module**

Create `src/features/referrals/lib/lounge-kinds.ts`:

```ts
import { BedDouble, Sofa, Sparkles, Ticket, UtensilsCrossed, type LucideIcon } from 'lucide-react';
import { LOUNGE_KINDS, type Lounge, type LoungeKind } from '../api/lounges.api';

/** What stands where an offer's photo would be, when LoungePair has none. */
export const KIND_ICONS: Record<LoungeKind, LucideIcon> = {
    lounge: Sofa,
    spa: Sparkles,
    sleep: BedDouble,
    dining: UtensilsCrossed,
    activity: Ticket,
};

/**
 * A row per kind, in LOUNGE_KINDS order (lounges first), each keeping the order it was given, and
 * none for a kind with nothing in it.
 */
export function byKind<T>(items: T[], kindOf: (item: T) => LoungeKind): { kind: LoungeKind; items: T[] }[] {
    return LOUNGE_KINDS
        .map(kind => ({ kind, items: items.filter(item => kindOf(item) === kind) }))
        .filter(row => row.items.length > 0);
}

/** Whether any of them is not a lounge: then the section is "Airport lounges and more". */
export const hasOtherKinds = (lounges: Lounge[]): boolean => lounges.some(l => l.kind !== 'lounge');
```

- [ ] **Step 4: The photo's stand-in follows the kind**

Replace `src/features/referrals/components/lounge-photo.tsx` with:

```tsx
import React from 'react';
import Image from 'next/image';
import { cn } from '@/shared/lib/cn';
import type { LoungeKind } from '../api/lounges.api';
import { KIND_ICONS } from '../lib/lounge-kinds';

/**
 * An offer's photo, filling the box `className` sizes; without one, a quiet tile with its kind's
 * icon in its place (a sofa for a lounge). Always beside the offer's name, so it says nothing to a
 * screen reader.
 */
export function LoungePhoto({ src, kind = 'lounge', sizes, className }: {
    src: string | null;
    kind?: LoungeKind;
    sizes: string;
    className?: string;
}) {
    const Icon = KIND_ICONS[kind];
    return (
        <span aria-hidden className={cn('relative block shrink-0 overflow-hidden bg-slate-200 dark:bg-slate-800', className)}>
            {src ? (
                <Image src={src} alt="" fill sizes={sizes} className="object-cover" />
            ) : (
                <span className="absolute inset-0 flex items-center justify-center bg-linear-to-br from-slate-400 to-slate-600 dark:from-slate-700 dark:to-slate-900">
                    <Icon className="size-2/5 max-h-10 max-w-10 text-white/45" />
                </span>
            )}
        </span>
    );
}
```

- [ ] **Step 5: Run the tests to see them pass**

Run: `npx vitest run src/features/referrals/__tests__/lounge-kinds.test.ts src/features/referrals/__tests__/lounges-view.test.tsx`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/features/referrals/lib/lounge-kinds.ts src/features/referrals/components/lounge-photo.tsx src/features/referrals/__tests__/lounge-kinds.test.ts
git commit -m "feat(lounges): the kinds in their order, each with its own icon" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

## Task 6 (app-v2): the words, in four languages

**Files:**
- Modify: `src/locales/en.json`, `src/locales/ko.json`, `src/locales/ja.json`, `src/locales/zh.json` (the `flights.lounges` block)
- Modify: `src/locales/NEEDS_NATIVE_REVIEW.md`
- Test: `src/locales/__tests__/lounges-keys.test.ts`

- [ ] **Step 1: Write the failing test**

In `src/locales/__tests__/lounges-keys.test.ts`, add to `USED`:

```ts
    'flights.lounges.landingIn': ['airport'],
    'flights.lounges.titleMore': [],
    'flights.lounges.kinds.lounge': [],
    'flights.lounges.kinds.spa': [],
    'flights.lounges.kinds.sleep': [],
    'flights.lounges.kinds.dining': [],
    'flights.lounges.kinds.activity': [],
    'flights.lounges.page.titleInMore': ['airport'],
    'flights.lounges.page.titleInShortMore': ['airport'],
    'flights.lounges.page.foundMore': ['count'],
    'flights.lounges.page.kind': [],
```

- [ ] **Step 2: Run it to see it fail**

Run: `npx vitest run src/locales/__tests__/lounges-keys.test.ts`
Expected: FAIL on each new key in every language ("expected 'undefined' to be 'string'").

- [ ] **Step 3: Add the strings**

In each file, inside `"flights"` → `"lounges"`, add after the `"leavesFromFirst"` line (mind the comma on that line), inside `"page"` add after `"titleInShort"`, and replace `"noMatch"`.

`src/locales/en.json`:

```json
      "landingIn": "Landing in {airport}",
      "titleMore": "Airport lounges and more",
      "kinds": {
        "lounge": "Lounges",
        "spa": "Spas",
        "sleep": "Sleep pods",
        "dining": "Dining",
        "activity": "Activities"
      },
```
```json
        "titleInMore": "Lounges and more in {airport}",
        "titleInShortMore": "Lounges & more in {airport}",
        "foundMore": "{count} found",
        "kind": "Type",
```
`"noMatch": "Nothing matches these filters",`

`src/locales/ko.json`:

```json
      "landingIn": "{airport} 도착",
      "titleMore": "공항 라운지 및 편의 서비스",
      "kinds": {
        "lounge": "라운지",
        "spa": "스파",
        "sleep": "수면 캡슐",
        "dining": "다이닝",
        "activity": "액티비티"
      },
```
```json
        "titleInMore": "{airport} 공항 라운지 및 편의 서비스",
        "titleInShortMore": "{airport} 라운지 및 서비스",
        "foundMore": "결과 {count}개",
        "kind": "유형",
```
`"noMatch": "조건에 맞는 결과가 없습니다",`

`src/locales/ja.json`:

```json
      "landingIn": "{airport}着",
      "titleMore": "空港ラウンジなど",
      "kinds": {
        "lounge": "ラウンジ",
        "spa": "スパ",
        "sleep": "仮眠カプセル",
        "dining": "ダイニング",
        "activity": "アクティビティ"
      },
```
```json
        "titleInMore": "{airport}の空港ラウンジなど",
        "titleInShortMore": "{airport}のラウンジなど",
        "foundMore": "{count}件",
        "kind": "種類",
```
`"noMatch": "条件に合う結果がありません",`

`src/locales/zh.json`:

```json
      "landingIn": "抵达 {airport}",
      "titleMore": "机场贵宾室及更多",
      "kinds": {
        "lounge": "贵宾室",
        "spa": "水疗",
        "sleep": "睡眠舱",
        "dining": "餐饮",
        "activity": "活动"
      },
```
```json
        "titleInMore": "{airport} 机场贵宾室及更多",
        "titleInShortMore": "{airport} 贵宾室及更多",
        "foundMore": "找到 {count} 项",
        "kind": "类型",
```
`"noMatch": "没有符合筛选条件的结果",`

Check each file still parses: `node -e "for (const l of ['en','ko','ja','zh']) JSON.parse(require('fs').readFileSync('src/locales/'+l+'.json','utf8'))"`. Expected: no output.

- [ ] **Step 4: List them for native review**

In `src/locales/NEEDS_NATIVE_REVIEW.md`, after the flight-confirmation table at the end of the "Airport lounges — flight search (LoungePair)" section, add:

```markdown
The destination's lounges and LoungePair's other offers, by Claude (2026-12-22). "Landing in" heads
the row of lounges a traveller can use after landing; the kinds head rows of cards and filter the
compare page. `noMatch` was reworded at the same time, so it is listed again.

| Key | English | 한국어 | 日本語 | 中文 |
|-----|---------|--------|--------|------|
| `flights.lounges.landingIn` | Landing in {airport} | {airport} 도착 | {airport}着 | 抵达 {airport} |
| `flights.lounges.titleMore` | Airport lounges and more | 공항 라운지 및 편의 서비스 | 空港ラウンジなど | 机场贵宾室及更多 |
| `flights.lounges.kinds.lounge` | Lounges | 라운지 | ラウンジ | 贵宾室 |
| `flights.lounges.kinds.spa` | Spas | 스파 | スパ | 水疗 |
| `flights.lounges.kinds.sleep` | Sleep pods | 수면 캡슐 | 仮眠カプセル | 睡眠舱 |
| `flights.lounges.kinds.dining` | Dining | 다이닝 | ダイニング | 餐饮 |
| `flights.lounges.kinds.activity` | Activities | 액티비티 | アクティビティ | 活动 |
| `flights.lounges.page.titleInMore` | Lounges and more in {airport} | {airport} 공항 라운지 및 편의 서비스 | {airport}の空港ラウンジなど | {airport} 机场贵宾室及更多 |
| `flights.lounges.page.titleInShortMore` | Lounges & more in {airport} | {airport} 라운지 및 서비스 | {airport}のラウンジなど | {airport} 贵宾室及更多 |
| `flights.lounges.page.foundMore` | {count} found | 결과 {count}개 | {count}件 | 找到 {count} 项 |
| `flights.lounges.page.kind` | Type | 유형 | 種類 | 类型 |
| `flights.lounges.page.noMatch` | Nothing matches these filters | 조건에 맞는 결과가 없습니다 | 条件に合う結果がありません | 没有符合筛选条件的结果 |
```

and in the earlier lounges-page table, change the `flights.lounges.page.noMatch` row to the same new wording.

- [ ] **Step 5: Run the test to see it pass**

Run: `npx vitest run src/locales/__tests__/lounges-keys.test.ts`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/locales/en.json src/locales/ko.json src/locales/ja.json src/locales/zh.json src/locales/NEEDS_NATIVE_REVIEW.md src/locales/__tests__/lounges-keys.test.ts
git commit -m "feat(lounges): Landing in, and the names of LoungePair's other offers, in four languages" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

## Task 7 (app-v2): `kind` in the click event

**Files:**
- Modify: `src/features/referrals/lib/analytics.ts`
- Modify: `src/features/referrals/components/airport-lounges.tsx` (`reportClick` only)
- Modify: `src/features/referrals/components/lounge-page-cards.tsx` (`reportClick` only)
- Test: `src/features/referrals/__tests__/analytics.test.ts`, `src/features/referrals/__tests__/airport-lounges.test.tsx`, `src/features/referrals/__tests__/lounges-view.test.tsx`, `src/features/checkout/components/__tests__/trip-lounges.test.tsx`

- [ ] **Step 1: Write the failing tests**

In `src/features/referrals/__tests__/analytics.test.ts`, both `trackLoungeClicked({…})` calls in `describe('the lounge event', …)` gain `kind: 'spa',`, and both expected pushes gain `kind: 'spa',`.

In `airport-lounges.test.tsx` (`reports a click on a lounge, with where it stood`), `lounges-view.test.tsx` (`reports the lounge it went on with…`) and `trip-lounges.test.tsx` (the `lounge_clicked` expectation), add `kind: 'lounge',` to the expected `dataLayer` entry.

- [ ] **Step 2: Run them to see them fail**

Run: `npx vitest run src/features/referrals/__tests__/analytics.test.ts src/features/referrals/__tests__/airport-lounges.test.tsx src/features/referrals/__tests__/lounges-view.test.tsx src/features/checkout/components/__tests__/trip-lounges.test.tsx`
Expected: FAIL. No `kind` is pushed.

- [ ] **Step 3: Carry `kind`**

In `src/features/referrals/lib/analytics.ts`, in `interface LoungeClicked`, replace the `leg` field and add `kind`:

```ts
    /** `outbound`, `arrival` (landing at the destination) or `return`. */
    leg: string;
    /** `lounge`, `spa`, `sleep`, `dining` or `activity`. */
    kind: string;
```

and in `trackLoungeClicked`, after `leg: e.leg,` add `kind: e.kind,`.

In `src/features/referrals/components/airport-lounges.tsx` (`reportClick`) and `src/features/referrals/components/lounge-page-cards.tsx` (`reportClick` in `PickedLoungeBar`), add `kind: lounge.kind,` after `leg: group.leg,`.

- [ ] **Step 4: Run them to see them pass**

Run the command from Step 2.
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/features/referrals/lib/analytics.ts src/features/referrals/components/airport-lounges.tsx src/features/referrals/components/lounge-page-cards.tsx src/features/referrals/__tests__/analytics.test.ts src/features/referrals/__tests__/airport-lounges.test.tsx src/features/referrals/__tests__/lounges-view.test.tsx src/features/checkout/components/__tests__/trip-lounges.test.tsx
git commit -m "feat(lounges): lounge_clicked says what kind of offer it was" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

## Task 8 (app-v2): the landing row, kind rows and the title, wherever lounges show

**Files:**
- Modify: `src/features/referrals/components/airport-lounges.tsx`
- Modify: `src/features/checkout/components/trip-lounges.tsx`
- Modify: `src/features/trips/components/flight-lounges.tsx`
- Test: `src/features/referrals/__tests__/airport-lounges.test.tsx`, `src/features/checkout/components/__tests__/trip-lounges.test.tsx`

- [ ] **Step 1: Write the failing tests**

In `src/features/referrals/__tests__/airport-lounges.test.tsx`, replace the first test (`asks api-v2 for the airports the trip leaves from, saying where it goes`) with:

```ts
    it('asks api-v2 for the airports the trip leaves from and lands at, saying where it goes', async () => {
        api.post.mockResolvedValue(answer(airport('MNL', 'Manila', 2)));
        renderWithIntl(<AirportLounges query={ROUND_TRIP} />);
        await screen.findByRole('region', { name: 'Airport lounges' });
        expect(api.post).toHaveBeenCalledWith(
            '/referrals/lounges',
            { airports: ['MNL', 'ICN'], arrivals: ['ICN'], route: { origin: 'MNL', destination: 'ICN' } },
            expect.anything(),
        );
    });
```

and add inside `describe('the Airport lounges section', …)`:

```ts
    it('puts what serves arrivals between the way out and the way home, with nothing to compare there', async () => {
        api.post.mockResolvedValue({ ...answer(airport('MNL', 'Manila', 2), airport('ICN', 'Seoul', 2)), arrivals: [airport('ICN', 'Seoul', 2)] });
        renderWithIntl(<AirportLounges query={ROUND_TRIP} search="origin=MNL&destination=ICN" />);
        await screen.findByRole('region', { name: 'Airport lounges' });
        expect(screen.getAllByRole('heading', { level: 3 }).map(h => h.textContent)).toEqual([
            'Flying out of Manila (MNL)', 'Landing in Seoul (ICN)', 'Flying home from Seoul (ICN)',
        ]);
        expect(screen.getAllByRole('link', { name: /^Compare lounges at/ }).map(l => l.getAttribute('aria-label'))).toEqual([
            'Compare lounges at Manila (MNL)', 'Compare lounges at Seoul (ICN)',
        ]);
    });

    it('shows where a one-way trip lands, and reports a click there as an arrival', async () => {
        api.post.mockResolvedValue({ ...answer(airport('MNL', 'Manila', 1)), arrivals: [{ ...airport('ICN', 'Seoul', 0), lounges: [loungeAt('ICN', 7)] }] });
        renderWithIntl(<AirportLounges query={ONE_WAY} />);
        await screen.findByRole('region', { name: 'Airport lounges' });
        expect(screen.getAllByRole('heading', { level: 3 }).map(h => h.textContent)).toEqual([
            'Flying out of Manila (MNL)', 'Landing in Seoul (ICN)',
        ]);
        fireEvent.click(screen.getByRole('link', { name: /Lounge 7/ }));
        expect(window.dataLayer).toEqual([expect.objectContaining({ airport: 'ICN', leg: 'arrival', kind: 'lounge', position: 1 })]);
    });

    it('splits an airport into a row per kind, lounges first, and calls the section "and more"', async () => {
        api.post.mockResolvedValue(answer({
            ...airport('MNL', 'Manila', 0),
            lounges: [loungeAt('MNL', 1, { kind: 'spa' }), loungeAt('MNL', 2), loungeAt('MNL', 3, { kind: 'sleep' }), loungeAt('MNL', 4)],
        }));
        renderWithIntl(<AirportLounges query={ONE_WAY} />);
        await screen.findByRole('region', { name: 'Airport lounges and more' });
        expect(screen.getAllByRole('heading', { level: 4 }).map(h => h.textContent)).toEqual(['Lounges', 'Spas', 'Sleep pods']);
        expect(screen.getAllByRole('link', { name: /Lounge \d/ }).map(a => a.getAttribute('title')))
            .toEqual(['Lounge 2', 'Lounge 4', 'Lounge 1', 'Lounge 3']);
    });

    it('has no kind headings where there are only lounges', async () => {
        api.post.mockResolvedValue(answer(airport('MNL', 'Manila', 2)));
        renderWithIntl(<AirportLounges query={ONE_WAY} />);
        await screen.findByRole('region', { name: 'Airport lounges' });
        expect(screen.queryAllByRole('heading', { level: 4 })).toEqual([]);
    });
```

In `src/features/checkout/components/__tests__/trip-lounges.test.tsx`, add inside its `describe`:

```ts
    it('is "Airport lounges and more" when an airport has more than lounges, a row each', async () => {
        lounges({ ...airport('MNL', 'Manila', 0), lounges: [loungeAt('MNL', 1), loungeAt('MNL', 2, { kind: 'spa' })] });
        renderWithIntl(<TripLounges palette={palette} slices={[[leg('MNL', 'SIN')]]} />);
        await screen.findByRole('region', { name: 'Airport lounges and more' });
        expect(screen.getAllByRole('heading', { level: 4 }).map(h => h.textContent)).toEqual(['Lounges', 'Spas']);
    });
```

- [ ] **Step 2: Run them to see them fail**

Run: `npx vitest run src/features/referrals/__tests__/airport-lounges.test.tsx src/features/checkout/components/__tests__/trip-lounges.test.tsx`
Expected: FAIL. No `arrivals` is asked for, there is no "Landing in" heading, there are no kind headings, and the title is always "Airport lounges".

- [ ] **Step 3: Rewrite the section**

Replace `src/features/referrals/components/airport-lounges.tsx` with:

```tsx
'use client';

import React, { useId } from 'react';
import Image from 'next/image';
import { useLocale, useTranslations } from 'next-intl';
import { ChevronRight } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import type { Locale } from '@/i18n/routing';
import { cn } from '@/shared/lib/cn';
import type { Lounge } from '../api/lounges.api';
import type { ReferralFlightsQuery } from '../api/referral-flights.api';
import { useLoungePrices } from '../hooks/useLoungePrices';
import { useLounges, type LoungeGroup } from '../hooks/useLounges';
import { trackLoungeClicked, type LoungeClicked } from '../lib/analytics';
import { isInTerminal } from '../lib/booked-lounges';
import { KIND_ICONS, byKind, hasOtherKinds } from '../lib/lounge-kinds';
import { searchLoungeAirports, type LoungeLeg } from '../lib/loungepair';
import { loungesPageHref } from '../lib/lounges-page';
import { REFERRAL_PARTNERS, partnerRedirectHref } from '../lib/partners';

const PARTNER = 'loungepair' as const;

/** Each part of the trip's heading. */
const HEADING: Record<LoungeLeg, 'flyingOut' | 'landingIn' | 'flyingHome'> = {
    outbound: 'flyingOut',
    arrival: 'landingIn',
    return: 'flyingHome',
};

/** The section's title, wherever it is drawn: "and more" once anything in it is not a lounge. */
export const loungesTitleKey = (groups: LoungeGroup[]): 'title' | 'titleMore' =>
    (groups.some(g => hasOtherKinds(g.lounges)) ? 'titleMore' : 'title');

/**
 * "Airport lounges" (or "… and more"): LoungePair's offers at the searched trip's airports, under
 * the flight results and the "Recommended Referrals", and outside both: their sorting, filters and
 * "Show more" never reach it. A row per part of the trip, in trip order: where it flies out of, where
 * it lands (what serves arrivals there), and on a round trip where it flies home from. Inside each,
 * a row per kind (lounges, spas, sleep pods, dining, activities), headed only when there is more
 * than one; every offer api-v2 answers with is there, cheapest first: square photo cards, the
 * "From" price and the terminal over the foot of the photo. The design leaves the name off the
 * card: screen readers hear it first, and a pointer that rests on the card shows it. An airport the
 * trip leaves from with more than one offer has a page to compare them on (lounges-view.tsx), which
 * `search`, the flight search's own query, opens and comes back from.
 *
 * Every link opens our "Taking you to LoungePair…" page in a new tab, which adds the brand's tag
 * LoungePair credits (partner-redirect.tsx). Nothing is drawn while api-v2 answers, when no
 * airport has anything, or when it fails: the section sits below the fold, so it has no skeleton
 * to jump around, and it is never something the traveller came for.
 */
export function AirportLounges({ query, search, className }: {
    query: ReferralFlightsQuery | null;
    search?: string;
    className?: string;
}) {
    const t = useTranslations('flights.lounges');
    const headingId = useId();
    const state = useLounges(searchLoungeAirports(query), query && { origin: query.origin, destination: query.destination });

    if (state.status !== 'ready') return null;

    return (
        <section aria-labelledby={headingId} className={cn('w-full', className)}>
            {/* The referrals section's heading, at the same sizes. */}
            <div className="mb-4 md:mb-5">
                <h2 id={headingId} className="text-base font-bold text-slate-900 md:text-2xl dark:text-slate-50">{t(loungesTitleKey(state.groups))}</h2>
                <p className="mt-0.5 text-[11px] text-slate-500 md:text-sm dark:text-white/55">
                    {t('disclaimer', { partner: REFERRAL_PARTNERS[PARTNER].name })}
                </p>
            </div>
            <div className="space-y-6">
                {/* The destination can be here twice: landing, and flying home. */}
                {state.groups.map(group => (
                    <AirportGroup key={`${group.airport}-${group.leg}`} group={group} search={search} placement="flight_results" />
                ))}
            </div>
        </section>
    );
}

/**
 * One airport, for one part of the trip: its offers, a row per kind, cheapest first in each. On a
 * booked trip `terminal` is where the flight leaves from: it is said, and the offers there come
 * before the rest in each row.
 */
export function AirportGroup({ group, search, terminal, placement }: {
    group: LoungeGroup;
    search?: string;
    terminal?: string | null;
    placement: LoungeClicked['placement'];
}) {
    const t = useTranslations('flights.lounges');
    const tAll = useTranslations();
    const locale = useLocale() as Locale;
    const { shown, format } = useLoungePrices();

    const where = group.city ? `${group.city} (${group.airport})` : group.airport;
    const newTab = <span className="sr-only">{' '}{tAll('flights.referrals.opensNewTab')}</span>;

    const fromPrice = (lounge: Lounge): string | null => {
        const price = shown(lounge);
        return price && t('fromPrice', { price: format(price.amount, price.currency) });
    };

    const reportClick = (lounge: Lounge, position: number) => () => trackLoungeClicked({
        partner: PARTNER,
        placement,
        airport: group.airport,
        leg: group.leg,
        kind: lounge.kind,
        loungeId: lounge.id,
        position,
        price: lounge.price?.amount ?? null,
        currency: lounge.price?.currency ?? null,
    });

    // Each with its place among the airport's offers by price, which the click reports.
    const ranked = group.lounges.map((lounge, i) => ({ lounge, position: i + 1 }));
    const near = terminal ? ranked.filter(({ lounge }) => isInTerminal(lounge.terminal, terminal)) : [];
    const cards = [...near, ...ranked.filter(r => !near.includes(r))];
    const nearFirst = near.length > 0 && near.length < cards.length;
    const rows = byKind(cards, card => card.lounge.kind);
    const titled = rows.length > 1;
    // Lounges for arrivals are few, and the compare page is for an airport the trip leaves from.
    const comparable = Boolean(search) && group.leg !== 'arrival' && group.lounges.length > 1;

    return (
        // The cards go by the column's width, not the window's: the flight confirmation's is narrower.
        <div className="@container">
            <div className="mb-2 flex items-center justify-between gap-4">
                <h3 className="text-[13px] font-semibold text-slate-700 md:text-sm dark:text-white/80">
                    {t(HEADING[group.leg], { airport: where })}
                </h3>
                {comparable && (
                    <Link
                        href={loungesPageHref(search!, group.airport)}
                        aria-label={t('compareAt', { airport: where })}
                        className="-my-3 flex min-h-11 shrink-0 items-center gap-0.5 rounded-lg text-[13px] font-semibold text-blue-600 underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-blue-500 md:text-sm dark:text-blue-400"
                    >
                        {t('compare')}
                        <ChevronRight aria-hidden className="size-4" />
                    </Link>
                )}
            </div>
            {terminal && (
                <p className="-mt-1 mb-2.5 text-[13px] text-slate-500 dark:text-slate-400">
                    {t(nearFirst ? 'leavesFromFirst' : 'leavesFrom', { terminal: tAll('flights.itinerary.terminal', { terminal }) })}
                </p>
            )}
            <div className={cn(titled && 'space-y-4')}>
                {rows.map(row => (
                    <div key={row.kind}>
                        {titled && (
                            <h4 className="mb-1.5 text-[11px] font-semibold tracking-wide text-slate-500 uppercase md:text-xs dark:text-white/55">
                                {t(`kinds.${row.kind}`)}
                            </h4>
                        )}
                        <ul className="grid grid-cols-2 gap-3 @md:grid-cols-3 @xl:grid-cols-4">
                            {row.items.map(({ lounge, position }) => {
                                const price = fromPrice(lounge);
                                // The design's two lines: the price over where it is. Without a price
                                // the name takes the first line, so the card still says something.
                                const spot = lounge.terminal ?? lounge.location;
                                const Icon = KIND_ICONS[lounge.kind];
                                return (
                                    <li key={lounge.id}>
                                        <a
                                            href={partnerRedirectHref(PARTNER, lounge.url, locale)}
                                            target="_blank"
                                            rel="sponsored noopener"
                                            title={lounge.name}
                                            onClick={reportClick(lounge, position)}
                                            className="group relative block aspect-square overflow-hidden rounded-xl bg-slate-200 outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-50 dark:bg-slate-800 dark:focus-visible:ring-offset-[#020617]"
                                        >
                                            {lounge.image ? (
                                                <Image
                                                    src={lounge.image}
                                                    alt=""
                                                    fill
                                                    sizes="(min-width: 1024px) 280px, (min-width: 640px) 25vw, 50vw"
                                                    className="object-cover transition-transform duration-300 ease-out motion-safe:group-hover:scale-105"
                                                />
                                            ) : (
                                                // No photo: a quiet tile with the kind's icon where the photo would be.
                                                <span aria-hidden className="absolute inset-0 flex items-start justify-center bg-linear-to-br from-slate-400 to-slate-600 pt-[22%] dark:from-slate-700 dark:to-slate-900">
                                                    <Icon className="size-10 text-white/45" />
                                                </span>
                                            )}
                                            {/* Keeps the white words legible on any photo. */}
                                            <span aria-hidden className="absolute inset-x-0 bottom-0 h-3/5 bg-linear-to-t from-black/70 via-black/25 to-transparent" />
                                            <span className="absolute inset-x-0 bottom-0 p-3 text-white">
                                                {price && <span className="sr-only">{lounge.name}, </span>}
                                                {/* A name may be cut short, a price never is: it is set smaller in a narrow column, and wraps. */}
                                                <span className={cn('block text-[13px] leading-tight font-bold @2xs:text-[15px] @xl:text-base', !price && 'truncate')}>
                                                    {price ?? lounge.name}
                                                </span>
                                                {spot && <span className="mt-0.5 block truncate text-xs text-white/85">{spot}</span>}
                                            </span>
                                            {newTab}
                                        </a>
                                    </li>
                                );
                            })}
                        </ul>
                    </div>
                ))}
            </div>
        </div>
    );
}
```

- [ ] **Step 4: The same title on the confirmation and under My Trips**

In `src/features/checkout/components/trip-lounges.tsx`, change the import to
`import { AirportGroup, loungesTitleKey } from '@/features/referrals/components/airport-lounges';` and the heading's text from `{t('title')}` to `{t(loungesTitleKey(groups.map(g => g.group)))}`.

In `src/features/trips/components/flight-lounges.tsx`, change the import the same way and `title={t('title')}` to `title={t(loungesTitleKey(groups.map(g => g.group)))}`.

- [ ] **Step 5: Run the tests to see them pass**

Run: `npx vitest run src/features/referrals src/features/checkout/components/__tests__/trip-lounges.test.tsx src/features/trips/components/__tests__/flight-lounges.test.tsx src/__tests__/flight-search-page.test.tsx`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/features/referrals/components/airport-lounges.tsx src/features/checkout/components/trip-lounges.tsx src/features/trips/components/flight-lounges.tsx src/features/referrals/__tests__/airport-lounges.test.tsx src/features/checkout/components/__tests__/trip-lounges.test.tsx
git commit -m "feat(lounges): Landing in, a row per kind, and \"and more\" when there is more" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

## Task 9 (app-v2): the compare page filters by type

**Files:**
- Modify: `src/features/referrals/lib/lounge-filters.ts`
- Modify: `src/features/referrals/components/lounge-page-filters.tsx`
- Modify: `src/features/referrals/components/lounges-view.tsx`
- Modify: `src/features/referrals/components/lounge-page-cards.tsx` (`LoungePhoto` gets `kind`)
- Test: `src/features/referrals/__tests__/lounge-filters.test.ts`, `src/features/referrals/__tests__/lounges-view.test.tsx`

- [ ] **Step 1: Write the failing tests**

In `src/features/referrals/__tests__/lounge-filters.test.ts`, change the import to
`import { arrangeLounges, loungeKinds, loungePriceScale, loungeTerminals, type ShownLounge } from '../lib/lounge-filters';`
and `import type { LoungeKind } from '../api/lounges.api';`, then add:

```ts
const offer = (n: number, kind: LoungeKind): ShownLounge => ({ lounge: loungeAt('DXB', n, { kind }), amount: 10 * n });

describe('loungeKinds', () => {
    it('lists the kinds the airport has, lounges first, with how many of each', () => {
        expect(loungeKinds([offer(1, 'spa'), offer(2, 'lounge'), offer(3, 'spa')])).toEqual([
            { kind: 'lounge', count: 1 },
            { kind: 'spa', count: 2 },
        ]);
    });
});

describe('arrangeLounges, by kind', () => {
    const all = [offer(1, 'spa'), offer(2, 'lounge'), offer(3, 'sleep')];

    it('keeps the kinds picked, one or several, and every kind when none is', () => {
        expect(ids(arrangeLounges(all, { sort: 'price', kinds: ['spa'], terminals: [], upTo: null }))).toEqual(['DXB-1']);
        expect(ids(arrangeLounges(all, { sort: 'price', kinds: ['sleep', 'lounge'], terminals: [], upTo: null }))).toEqual(['DXB-2', 'DXB-3']);
        expect(ids(arrangeLounges(all, { sort: 'price', kinds: [], terminals: [], upTo: null }))).toHaveLength(3);
    });
});
```

In `src/features/referrals/__tests__/lounges-view.test.tsx`:

1. In `says when nothing is left, and puts everything back`, replace `'No lounges match these filters'` with `'Nothing matches these filters'`.
2. Add at the end of the file:

```ts
describe('an airport with more than lounges', () => {
    const SPA = loungeAt('MNL', 5, { name: 'Calm Spa', kind: 'spa', terminal: 'Terminal 2', price: { amount: 45, currency: 'USD' } });

    it('says so in its title and count, and filters by type', async () => {
        api.post.mockResolvedValue(answer({ ...MNL, lounges: [MNL.lounges[0], MNL.lounges[1], SPA] }));
        await open();
        expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Lounges and more in Manila (MNL)');
        expect(screen.getByText('3 found')).toBeInTheDocument();
        fireEvent.click(within(sidebar()).getByRole('button', { name: /^Spas/ }));
        expect(cards()).toEqual(['Calm Spa']);
        expect(screen.getByText('1 found')).toBeInTheDocument();
    });

    it('has the types as chips on a phone, before the terminals', async () => {
        api.post.mockResolvedValue(answer({ ...MNL, lounges: [MNL.lounges[0], SPA] }));
        await open();
        const chips = screen.getByRole('group', { name: 'Filters' });
        expect(within(chips).getAllByRole('button').map(b => b.textContent)).toEqual(['Filters', 'Lounges', 'Spas']);
        fireEvent.click(within(chips).getByRole('button', { name: 'Lounges' }));
        expect(cards()).toEqual(['Garden Lounge']);
    });

    it('offers no type filter where there are only lounges', async () => {
        await open();
        expect(within(sidebar()).queryByRole('button', { name: /^Lounges/ })).toBeNull();
    });
});
```

(In the chips test, both offers are in Terminal 2, so there are no terminal chips: one terminal is no choice.)

- [ ] **Step 2: Run them to see them fail**

Run: `npx vitest run src/features/referrals/__tests__/lounge-filters.test.ts src/features/referrals/__tests__/lounges-view.test.tsx`
Expected: FAIL. `loungeKinds` is not exported, there is no type filter, and the title and count are the lounges-only wording.

- [ ] **Step 3: Filter by kind**

In `src/features/referrals/lib/lounge-filters.ts`, change the import to:

```ts
import type { Lounge, LoungeKind } from '../api/lounges.api';
import { byKind } from './lounge-kinds';
```

add to `interface LoungeFilters`, before `terminals`:

```ts
    /** None picked, or not given: every kind. */
    kinds?: LoungeKind[];
```

add after `loungeTerminals`:

```ts
/** The kinds the airport has, lounges first, and how many of each. */
export function loungeKinds(lounges: ShownLounge[]): { kind: LoungeKind; count: number }[] {
    return byKind(lounges, l => l.lounge.kind).map(row => ({ kind: row.kind, count: row.items.length }));
}
```

and in `arrangeLounges`, change the signature and the filter to:

```ts
export function arrangeLounges(lounges: ShownLounge[], { sort, kinds = [], terminals, upTo }: LoungeFilters): ShownLounge[] {
    const kept = lounges.filter(({ lounge, amount }) =>
        (kinds.length === 0 || kinds.includes(lounge.kind))
        && (terminals.length === 0 || (lounge.terminal !== null && terminals.includes(lounge.terminal)))
        && (upTo === null || (amount !== null && amount <= upTo)));
```

(the rest of the function is unchanged).

- [ ] **Step 4: The Type section and chips**

In `src/features/referrals/components/lounge-page-filters.tsx`, add the import `import type { LoungeKind } from '../api/lounges.api';`, and in `LoungePageFiltersProps`, before `options`:

```ts
    /** The kinds at the airport. With fewer than two, none are offered. */
    kindOptions: { kind: LoungeKind; count: number }[];
    kinds: LoungeKind[];
    onKind: (kind: LoungeKind) => void;
```

In `LoungeFilterSidebar`, destructure `kindOptions, kinds, onKind` as well, and insert as the first child of `<aside>`:

```tsx
            {kindOptions.length > 1 && (
                <div>
                    <h2 className={heading}>{t('kind')}</h2>
                    <div className="flex flex-col gap-2">
                        {kindOptions.map(({ kind, count }) => (
                            <FilterRow
                                key={kind} palette={palette} className={row} label={tAll(`flights.lounges.kinds.${kind}`)} right={count}
                                active={kinds.includes(kind)} pressed={kinds.includes(kind)} onClick={() => onKind(kind)}
                            />
                        ))}
                    </div>
                </div>
            )}
```

In `LoungeFilterChips`, destructure `kindOptions, kinds, onKind` as well, and insert right after the "Filters" `<button>` (before the terminal chips):

```tsx
                {kindOptions.length > 1 && kindOptions.map(({ kind }) => (
                    <button
                        key={kind} type="button" onClick={() => onKind(kind)}
                        aria-pressed={kinds.includes(kind)} className={chip(kinds.includes(kind))}
                    >
                        {tAll(`flights.lounges.kinds.${kind}`)}
                    </button>
                ))}
```

Update the component doc of `LoungeFilterChips` to: `/** Below \`lg\`: the types and terminals as chips that scroll sideways, the sorting and the price behind "Filters". */`

- [ ] **Step 5: The page keeps the kinds picked, and words its title and count**

In `src/features/referrals/components/lounges-view.tsx`:

1. Imports: add `import type { LoungeKind } from '../api/lounges.api';` and `import { hasOtherKinds } from '../lib/lounge-kinds';`, and add `loungeKinds` to the `../lib/lounge-filters` import.
2. In `LoungesView`, after `const group = …`, add `const more = group !== null && hasOtherKinds(group.lounges);` and change the two title spans to:

```tsx
                            <span className="max-md:hidden">{t(more ? 'titleInMore' : 'titleIn', { airport })}</span>
                            <span className="md:hidden">{t(more ? 'titleInShortMore' : 'titleInShort', { airport })}</span>
```

3. In `Lounges`, add state after `const [sort, setSort] = …`:

```ts
    const [kinds, setKinds] = useState<LoungeKind[]>([]);
```

change `const found = arrangeLounges(lounges, { sort, terminals, upTo });` to
`const found = arrangeLounges(lounges, { sort, kinds, terminals, upTo });`, and in `filters` add before `options`:

```ts
        kindOptions: loungeKinds(lounges),
        kinds,
        onKind: kind => setKinds(now => (now.includes(kind) ? now.filter(x => x !== kind) : [...now, kind])),
```

change `filterable` to:

```ts
    const filterable = filters.kindOptions.length > 1 || filters.options.length > 1 || filters.limit !== null;
```

add `setKinds([]);` as the first line of `clearFilters`, and change the count to:

```tsx
                    <p role="status">{t(hasOtherKinds(group.lounges) ? 'foundMore' : 'found', { count: found.length })}</p>
```

4. Update the doc comment of `LoungesView`: replace "one airport's lounges to sort, filter and pick from" with "one airport's lounges, and its spas, sleep pods, dining and activities, to sort, filter and pick from".

- [ ] **Step 6: The compare page's photos follow the kind**

In `src/features/referrals/components/lounge-page-cards.tsx`, the three `<LoungePhoto src={lounge.image} …/>` (in `LeadLoungeCard`, `LoungeCard` and `PickedLoungeBar`) each gain `kind={lounge.kind}`.

- [ ] **Step 7: Run the tests to see them pass**

Run: `npx vitest run src/features/referrals`
Expected: PASS.

- [ ] **Step 8: Commit**

```bash
git add src/features/referrals/lib/lounge-filters.ts src/features/referrals/components/lounge-page-filters.tsx src/features/referrals/components/lounges-view.tsx src/features/referrals/components/lounge-page-cards.tsx src/features/referrals/__tests__/lounge-filters.test.ts src/features/referrals/__tests__/lounges-view.test.tsx
git commit -m "feat(lounges): the compare page lists every kind, and filters by type" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

## Task 10: check it all, in tests and in a browser

- [ ] **Step 1: api-v2 suite and types**

In `cheapestgo-api-v2-nearby`: `npx vitest run` then `npx tsc --noEmit`.
Expected: every test passes; no type errors.

- [ ] **Step 2: app-v2 suite, types and lint**

In `cheapestgo-app-v2-nearby`: `pnpm test`, `pnpm type-check`, `pnpm lint`.
Expected: all pass. Known flaky files, which can fail under load and pass when run alone: `Journey.i18n`, `use-auth`, `booking-status-view`, `client-monitoring`, `search-bar`. Rerun one alone before blaming the change.

- [ ] **Step 3: A browser, against the made-up offers**

Start an api-v2 of this branch on its own port, and an app-v2 on its own port and build folder (the user's own servers stay as they are):

```bash
# cheapestgo-api-v2-nearby
PORT=4100 LOUNGE_PROVIDER=mock CORS_ORIGIN=http://localhost:3211 npx ts-node -r tsconfig-paths/register src/server.ts
# cheapestgo-app-v2-nearby
NEXT_PUBLIC_API_URL=http://localhost:4100/api/v2 NEXT_PUBLIC_SHOW_LOUNGES=true NEXT_DIST_DIR=.next-lounges npx next dev --turbo --port 3211
```

In a browser with `loungepair.com` blocked, open
`http://localhost:3211/en/flights/search?origin=MNL&destination=ICN&depart=<a date ahead>&return=<a later date>&adults=1` and check:
- "Airport lounges and more"; rows "Flying out of Manila (MNL)" (Lounges, Spas, Sleep pods), "Landing in Seoul (ICN)" (Arrivals Lounge, Plaza Lounge), "Flying home from Seoul (ICN)" (Harbour, Skyline, Plaza).
- "Compare lounges" on the Manila and the flying-home rows, none on the landing row.
- One-way (no `return`): Manila and "Landing in Seoul (ICN)" only.
- Manila's compare page: the title says "and more", the Type filter shows Lounges, Spas, Sleep pods, and picking Spas leaves the spa.
- No errors in the console from these components.

- [ ] **Step 4: A browser, against LoungePair live**

Restart the api-v2 of Step 3 with `LOUNGE_PROVIDER=loungepair` (the credentials come from its `.env`), and check, still with `loungepair.com` blocked:
- `origin=DXB&destination=HKG`, a round trip: Dubai's row has Lounges, Spas, Sleep pods and Activities; "Landing in Hong Kong (HKG)" shows its Terminal 2 arrivals lounge.
- `origin=SIN&destination=SYD`, one-way: "Landing in Sydney (SYD)" shows its Terminal 1 arrivals lounge.
- `origin=MNL&destination=BKK`, one-way: no landing row (Bangkok sells none for arrivals), "Airport lounges" without "and more".

Stop both servers started here, by their process ids, and nothing else.

- [ ] **Step 5: Record where things stand**

Update the `loungepair-affiliate` memory: built 2026-12-22 on `feat/airport-lounges` (commit ranges in both repos); spec and plan paths; still to do before production: LoungePair's OK for the other kinds and placements, and that api-v2 and app-v2 ship together.
