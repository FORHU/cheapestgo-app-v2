# Price Comparison Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the "Picked for your trip" strip and its Grok ranker with a price comparison on the hotel and flight search pages. The comparison shows each provider's cheapest offer ranked by price, plus links to the partners that publish no price. Every partner link is a referral link.

**Architecture:**
- **API (`cheapestgo-api-v2`):**
  - Remove Grok, the fallback ranker, the pick rules, `POST /api/v2/recommendations`, and the partner entries only the strip offered.
  - Add `POST /api/v2/recommendations/compare`. It reuses the candidate builders and the Travelpayouts link conversion, then ranks with a pure function, `rankOffers`. There is no LLM.
- **App (`cheapestgo-app-v2`):**
  - Build a "Compare prices" section and put it where the strip was on the two search pages.
  - Then delete the strip, including its place on the property page.
- **Why this order:**
  - **API, removal first:** the comparison service is then written against the slimmed service and types.
  - **App, comparison first:** it takes the strip's place, so each search page is edited once.
  - **Nothing new depends on code that is deleted later:** the link pieces the comparison shares with the strip's card move to their own file before the comparison is written.

**Tech Stack:**
- **API:** Express, zod, vitest.
- **App:** Next.js 15, React Query, next-intl, Tailwind, vitest with Testing Library.

**Spec:** [docs/superpowers/specs/2026-12-10-price-comparison-design.md](../specs/2026-12-10-price-comparison-design.md)

---

## Before you start

- **API branch:** in `C:\Users\USER\Documents\GitHub\cheapestgo-api-v2-nearby`, branch off `feat/traveloka-markets`. That branch carries `travelokaMarkets.ts` and the `TRAVELPAYOUTS_*` deploy settings, and `main` has neither yet.
  ```
  git switch feat/traveloka-markets
  git switch -c feat/price-comparison
  ```
- **App branch:** in `C:\Users\USER\Documents\GitHub\cheapestgo-app-v2-nearby`, branch off `feat/partner-banners`, which already edits the same two pages. If that branch merges first, rebase onto `staging`.
  ```
  git switch feat/partner-banners
  git switch -c feat/price-comparison
  ```
- **Run app tests from `C:\` with a capital C.** In Git Bash the cwd is `c:\…` (lowercase drive), and `vi.mock` then stops matching about 35 unrelated tests. Use PowerShell: `Set-Location 'C:\Users\USER\Documents\GitHub\cheapestgo-app-v2-nearby'`. The vitest RUN header must show `C:/Users/...`.
- **Ship the two branches together.** If one reaches an environment first, the visitor sees no error, because both hooks show nothing on a failed call:
  - **API first:** an app that still has the strip gets 404 from `POST /recommendations`, and the strip stays hidden.
  - **App first:** an app with the comparison gets 404 from `/compare`, and the section stays hidden.
- **Terms:**
  - **candidate:** an option a builder gathered (`Candidate` in api-v2 `src/lib/recommendations/types.ts`).
  - **pick:** a candidate as the browser sees it (`RecommendedPick`).
  - **compared offer:** a priced pick in the comparison, one provider's cheapest. It is not the glossary's **Offer**, which is one price for a Room.
  - **compare link:** a pick with no price.

## File map

**API (`cheapestgo-api-v2-nearby`)**

| File | Change | Task |
|---|---|---|
| `src/lib/recommendations/{grok,fallback,rules}.ts` and their tests | Delete | 1 |
| `src/services/recommendations.service.ts` | Rewrite: `recommenderEnabled`, `toPick`, `visitorMarket`, `partnerBanner` | 1, 2 |
| `src/routes/recommendations.route.ts` | `POST /` out (1), `POST /compare` in (6) | 1, 6 |
| `src/lib/recommendations/types.ts` | No `limit`, `reason`, `Ranker`; kinds narrowed; comparison types | 1, 2, 3 |
| `src/lib/recommendations/configured.ts`, `src/config.ts`, `.env.example`, `.github/workflows/deploy-dev.yml` | No xAI, no ComfortPass | 1, 2 |
| `src/middleware/rate-limit.middleware.ts` | Comment | 1 |
| `src/lib/recommendations/partnerCatalogue.ts` | Hotel and flight entries only | 2 |
| `src/lib/recommendations/candidates/partners.ts`, `src/lib/recommendations/deals.ts` | Comments | 2 |
| `src/lib/recommendations/compare.ts` | Create: `rankPrice`, `rankOffers`, `BRAND_ORDER`, caps | 4 |
| `src/services/priceComparison.service.ts` | Create: `compareOffers` | 5 |
| `src/scripts/recommendations-smoke.ts` | Step 7 out (1), back as the comparison (5) | 1, 2, 5 |
| `src/__tests__/recommendations.*.test.ts` | Updated and new tests | 1–6 |

**App (`cheapestgo-app-v2-nearby`)**

| File | Change | Task |
|---|---|---|
| `src/features/recommendations/components/partner-actions.tsx` | Create: `canShow`, `PickActions`, button styles, `DealCode` | 8 |
| `src/features/recommendations/api/compare.api.ts` | Create: types and `fetchComparison` | 9, 14 |
| `src/features/recommendations/hooks/usePriceComparison.ts` | Create | 9 |
| `src/features/recommendations/lib/build-request.ts` | Search requests become the comparison's (10); property request out (14) | 10, 14 |
| `src/locales/{en,ko,ja,zh}.json`, `NEEDS_NATIVE_REVIEW.md`, `__tests__/recommendations-keys.test.ts` | Comparison strings and new disclosure (11); strip strings out (14) | 11, 14 |
| `src/features/recommendations/components/price-comparison.tsx`, `trip-price-comparison.tsx` | Create | 12 |
| `src/app/[locale]/flights/search/flight-search-client.tsx`, `src/app/[locale]/search/page.tsx`, `src/__tests__/flight-search-page.test.tsx` | The comparison takes the strip's place | 13 |
| `src/features/hotels/components/property-view.tsx` | Strip out | 14 |
| Strip card, strip, `trip-recommendations.tsx`, `useRecommendations.ts` and their tests | Delete | 14 |
| `src/features/recommendations/api/recommendations.api.ts`, `__tests__/fixtures.ts` | Trimmed to what the comparison uses | 14 |
| `CONTEXT.md`, `src/features/partners/api/banner.api.ts`, the Grokbot spec | Glossary and comments | 14 |

---

## Part A — API (`cheapestgo-api-v2-nearby`)

### Task 1: Remove Grok and `POST /api/v2/recommendations`

**Files:**
- Delete: `src/lib/recommendations/grok.ts`, `src/lib/recommendations/fallback.ts`, `src/lib/recommendations/rules.ts`, `src/__tests__/recommendations.grok.test.ts`, `src/__tests__/recommendations.fallback.test.ts`, `src/__tests__/recommendations.rules.test.ts`
- Rewrite: `src/services/recommendations.service.ts`, `src/__tests__/recommendations.service.test.ts`
- Modify: `src/routes/recommendations.route.ts` (whole file below), `src/__tests__/recommendations.route.test.ts`, `src/lib/recommendations/types.ts`, `src/__tests__/recommendations.types.test.ts`, `src/lib/recommendations/configured.ts`, `src/config.ts`, `src/middleware/rate-limit.middleware.ts`, `src/scripts/recommendations-smoke.ts`, `.env.example`, `.github/workflows/deploy-dev.yml`

- [ ] **Step 1: Write the tests for what the service keeps**

Replace the whole of `src/__tests__/recommendations.service.test.ts` with:

```ts
import { describe, it, expect, vi, beforeEach } from 'vitest';

const cfg = vi.hoisted(() => ({
    TRAVELPAYOUTS_API_TOKEN: undefined as string | undefined,
    TRAVELPAYOUTS_MARKER: '123456',
    TRAVELPAYOUTS_TRS: '100000',
    TRAVELOKA_CAMREF: undefined as string | undefined,
    TRAVELOKA_INDONESIA_CAMREF: undefined as string | undefined,
    TRAVELOKA_MALAYSIA_CAMREF: undefined as string | undefined,
    TRAVELOKA_KOREA_CAMREF: undefined as string | undefined,
    TRAVELOKA_AUSTRALIA_CAMREF: undefined as string | undefined,
    RECOMMENDATION_DEALS: [] as unknown[],
    TRAVELOKA_BANNERS: [] as unknown[],
}));
vi.mock('@/config', () => ({ config: cfg }));

import { partnerBanner, recommenderEnabled, toPick, visitorMarket } from '@/services/recommendations.service';
import type { Candidate } from '@/lib/recommendations/types';

/** Nothing configured; a test sets what it needs. */
beforeEach(() => {
    cfg.TRAVELPAYOUTS_API_TOKEN = undefined;
    cfg.TRAVELOKA_CAMREF = undefined;
    cfg.TRAVELOKA_INDONESIA_CAMREF = undefined;
    cfg.TRAVELOKA_MALAYSIA_CAMREF = undefined;
    cfg.TRAVELOKA_KOREA_CAMREF = undefined;
    cfg.TRAVELOKA_AUSTRALIA_CAMREF = undefined;
    cfg.RECOMMENDATION_DEALS = [];
    cfg.TRAVELOKA_BANNERS = [];
});

describe('recommenderEnabled', () => {
    it('is off while no partner program or deal is configured', () => {
        expect(recommenderEnabled()).toBe(false);
    });

    it('is on with the three Travelpayouts values', () => {
        cfg.TRAVELPAYOUTS_API_TOKEN = 'tp-token';
        expect(recommenderEnabled()).toBe(true);
    });

    it("is on with any country's Traveloka campaign", () => {
        cfg.TRAVELOKA_KOREA_CAMREF = 'kr1';
        expect(recommenderEnabled()).toBe(true);
    });

    it('is on with a deal', () => {
        cfg.RECOMMENDATION_DEALS = [{ key: 'RECOMMENDATION_DEAL_SEOUL' }];
        expect(recommenderEnabled()).toBe(true);
    });
});

describe('toPick', () => {
    const partner: Candidate = {
        id: 'c4', kind: 'hotel', source: 'partner', network: 'partnerize', title: 'Traveloka', brand: 'Traveloka',
        facts: { deal: true }, price: null, target: { type: 'external', url: 'https://prf.hn/click/camref:x' },
    };

    it('gives the browser what a row shows: no id, no facts and no network', () => {
        expect(toPick(partner)).toEqual({
            kind: 'hotel', source: 'partner', title: 'Traveloka', brand: 'Traveloka', price: null,
            target: { type: 'external', url: 'https://prf.hn/click/camref:x' }, sponsored: true, deal: null,
        });
    });

    it("marks a partner's offer sponsored, and never our own", () => {
        const own: Candidate = {
            id: 'c1', kind: 'hotel', source: 'cheapestgo', network: null, title: 'Cheap Hotel', brand: null, facts: {},
            price: { amount: 60, currency: 'USD', basis: 'nightly' }, target: { type: 'hotel', hotelId: 'h1' },
        };
        expect(toPick(own).sponsored).toBe(false);
    });

    it('carries a deal', () => {
        const deal = { endsOn: '2026-12-31', code: 'CG10', terms: null };
        expect(toPick({ ...partner, deal }).deal).toEqual(deal);
    });
});

describe('visitorMarket', () => {
    it("reports the visitor's country and the Traveloka campaign it got", () => {
        cfg.TRAVELOKA_MALAYSIA_CAMREF = 'my1';
        const { traveloka, market } = visitorMarket('my');
        expect(market).toEqual({ country: 'MY', traveloka: 'MY' });
        expect(traveloka?.camref).toBe('my1');
    });

    it('reports an unknown country, and no campaign while there is no global one', () => {
        expect(visitorMarket()).toEqual({ traveloka: null, market: { country: null, traveloka: null } });
    });
});

/** Banners as config.ts hands them over, parsed from TRAVELOKA_BANNER_* variables. */
const bannerOf = (market: string, camref: string, alt: string) => ({
    key: `TRAVELOKA_BANNER_${market}`, market, slots: ['landing', 'hotel_search'],
    href: `https://prf.hn/click/camref:${camref}/creativeref:1`, image: `https://prf.hn/display/camref:${camref}/creativeref:1`,
    width: 728, height: 90, alt,
});

describe('partnerBanner', () => {
    beforeEach(() => {
        cfg.TRAVELOKA_MALAYSIA_CAMREF = 'my1';
        cfg.TRAVELOKA_CAMREF = 'gl1';
        cfg.TRAVELOKA_BANNERS = [bannerOf('MY', 'my1', 'Malaysia'), bannerOf('global', 'gl1', 'Global')];
    });

    it("gives a visitor their own campaign's banner, and says whose it is", () => {
        expect(partnerBanner('landing', 'my')).toEqual({
            banner: {
                href: 'https://prf.hn/click/camref:my1/creativeref:1',
                image: { src: 'https://prf.hn/display/camref:my1/creativeref:1', width: 728, height: 90, alt: 'Malaysia' },
            },
            market: { country: 'MY', traveloka: 'MY' },
        });
    });

    it('gives a visitor elsewhere, or of unknown country, the global banner', () => {
        expect(partnerBanner('landing', 'PH').banner?.image.alt).toBe('Global');
        expect(partnerBanner('hotel_search').banner?.image.alt).toBe('Global');
        expect(partnerBanner('hotel_search').market).toEqual({ country: null, traveloka: 'global' });
    });

    it('gives nothing for a slot no banner names, or while the visitor has no campaign', () => {
        expect(partnerBanner('flight_search', 'MY').banner).toBeNull();
        cfg.TRAVELOKA_CAMREF = undefined;
        expect(partnerBanner('landing', 'PH')).toEqual({ banner: null, market: { country: 'PH', traveloka: null } });
    });

    it("gives a visitor whose country's campaign is unset the global banner", () => {
        cfg.TRAVELOKA_MALAYSIA_CAMREF = undefined;
        expect(partnerBanner('landing', 'MY').banner?.image.alt).toBe('Global');
    });
});
```

- [ ] **Step 2: Run it to make sure it fails**

Run: `npx vitest run src/__tests__/recommendations.service.test.ts`
Expected: the `toPick` and `visitorMarket` tests FAIL with `TypeError: toPick is not a function` (and `visitorMarket`), because the service doesn't export them yet. Redis connection errors may also be logged: the old service still imports the response cache, which this test doesn't mock. They go away with Step 3.

- [ ] **Step 3: Rewrite the service**

Replace the whole of `src/services/recommendations.service.ts` with:

```ts
import { config } from '@/config';
import { travelpayoutsConfigured } from '@/lib/recommendations/configured';
import { anyTravelokaCampaign, travelokaCampaign, type TravelokaCampaign } from '@/lib/recommendations/travelokaMarkets';
import { bannerFor, type BannerSlot, type PartnerBannerResponse } from '@/lib/recommendations/banners';
import type { Candidate, RecommendationsMarket, RecommendedPick } from '@/lib/recommendations/types';

/**
 * What the price comparison (priceComparison.service.ts) and the Traveloka banners share.
 */

/**
 * On once at least one partner program or deal is configured: the price comparison exists to show
 * partner offers beside CheapestGo's own, and the page already lists its own results.
 */
export function recommenderEnabled(): boolean {
    return travelpayoutsConfigured()
        || anyTravelokaCampaign()
        || Boolean(config.COMFORTPASS_REFERRAL_URL)
        || config.RECOMMENDATION_DEALS.length > 0;
}

/** The candidate as the browser sees it: no id, no facts, and no network. */
export function toPick(c: Candidate): RecommendedPick {
    return {
        kind: c.kind, source: c.source, title: c.title, brand: c.brand,
        price: c.price, target: c.target, sponsored: c.source === 'partner', deal: c.deal ?? null,
    };
}

/** The visitor's Traveloka campaign, and the `market` an answer reports it as. */
export function visitorMarket(visitorCountry?: string): { traveloka: TravelokaCampaign | null; market: RecommendationsMarket } {
    const traveloka = travelokaCampaign(visitorCountry);
    return {
        traveloka,
        market: { country: visitorCountry?.trim().toUpperCase() || null, traveloka: traveloka?.market ?? null },
    };
}

/**
 * GET /api/v2/recommendations/banner: the Traveloka banner a page's slot shows this visitor
 * (lib/recommendations/banners.ts), or null. Their country picks the campaign. It does not wait on
 * recommenderEnabled(): a banner needs only its campaign and itself.
 */
export function partnerBanner(slot: BannerSlot, visitorCountry?: string): PartnerBannerResponse {
    const { traveloka, market } = visitorMarket(visitorCountry);
    return { banner: bannerFor(slot, traveloka, config.TRAVELOKA_BANNERS), market };
}
```

(`COMFORTPASS_REFERRAL_URL` stays in `recommenderEnabled` until Task 2 removes ComfortPass.)

- [ ] **Step 4: Delete the rankers and their tests**

```
git rm src/lib/recommendations/grok.ts src/lib/recommendations/fallback.ts src/lib/recommendations/rules.ts src/__tests__/recommendations.grok.test.ts src/__tests__/recommendations.fallback.test.ts src/__tests__/recommendations.rules.test.ts
```

- [ ] **Step 5: Trim the types**

In `src/lib/recommendations/types.ts`:

1. Replace

```ts
/**
 * The body of POST /api/v2/recommendations. `ownResults` comes from the browser and is untrusted:
 * it is capped here, and every own pick links back to a CheapestGo page that prices it again.
 */
```

with

```ts
/**
 * A trip and the page's own results, as the candidate builders read them. `ownResults` comes from
 * the browser and is untrusted: it is capped here, and every own offer links back to a CheapestGo
 * page that prices it again. `want` narrows the kinds the builders gather.
 */
```

2. Replace

```ts
    want:  z.array(z.enum(PICK_KINDS)).min(1).optional(),
    limit: z.number().int().min(1).max(6).default(4),
});
```

with

```ts
    want: z.array(z.enum(PICK_KINDS)).min(1).optional(),
});
```

3. Replace

```ts
/**
 * One option Grok may choose. For Travelpayouts partners, `target.url` is the unconverted partner
 * URL; for Partnerize and direct partners it is already the tracked link.
 */
```

with

```ts
/**
 * One option a builder gathered. For Travelpayouts partners, `target.url` is the unconverted
 * partner URL; for Partnerize and direct partners it is already the tracked link. `facts` were what
 * Grok ranked on; nothing reads them now (spec, out of scope).
 */
```

4. Replace `    network: Network | null;   // null for CheapestGo's own; never sent to Grok or to the browser` with `    network: Network | null;   // null for CheapestGo's own; never sent to the browser`.

5. Replace ``    deal?:   PickDeal;         // only on a deal; Grok sees `facts.deal` instead`` with `    deal?:   PickDeal;         // only on a deal`.

6. Replace

```ts
export type RankedId = { id: string; reason: string | null };
export type Ranker = 'grok' | 'fallback' | 'disabled';

export type RecommendedPick = {
    kind:      PickKind;
    source:    Source;
    title:     string;
    brand:     string | null;
    reason:    string | null;
    price:     Price | null;
```

with

```ts
/** A candidate as the browser sees it (toPick, recommendations.service.ts). */
export type RecommendedPick = {
    kind:      PickKind;
    source:    Source;
    title:     string;
    brand:     string | null;
    price:     Price | null;
```

7. Replace

```ts
/**
 * Who the answer was for: the visitor's country as Cloudflare reported it (null without the header),
 * and the Traveloka campaign that country got (null when there is none). Not cached: two visitors
 * on the same campaign share a cached answer, and each sees their own country here.
 */
export type RecommendationsMarket = { country: string | null; traveloka: TravelokaMarket | null };
export type RecommendationsResponse = {
    requestId: string; ranker: Ranker; picks: RecommendedPick[]; market: RecommendationsMarket;
};
```

with

```ts
/**
 * Who the answer was for: the visitor's country as Cloudflare reported it (null without the header),
 * and the Traveloka campaign that country got (null when there is none).
 */
export type RecommendationsMarket = { country: string | null; traveloka: TravelokaMarket | null };
```

In `src/__tests__/recommendations.types.test.ts`:

1. Replace

```ts
    it('accepts a minimal request, normalises codes and fills the default limit', () => {
        const r = RecommendationsRequest.parse(BASE);
        expect(r.limit).toBe(4);
        expect(r.trip.currency).toBe('USD');
```

with

```ts
    it('accepts a minimal request and normalises codes', () => {
        const r = RecommendationsRequest.parse(BASE);
        expect(r.trip.currency).toBe('USD');
```

2. Delete

```ts
    it('refuses a limit above 6', () => {
        expect(() => RecommendationsRequest.parse({ ...BASE, limit: 7 })).toThrow();
    });

```

- [ ] **Step 6: The route keeps only the banner**

Replace the whole of `src/routes/recommendations.route.ts` with:

```ts
import { Router, type Request, type Response, type NextFunction } from 'express';
import { z } from 'zod';
import { BANNER_SLOTS } from '@/lib/recommendations/banners';
import { partnerBanner } from '@/services/recommendations.service';

/**
 * /api/v2/recommendations — partner offers beside CheapestGo's own.
 *
 * Errors are passed to next() by hand, because Express 4 does not forward a rejected promise: an
 * invalid body or query becomes the 422 from error.middleware, anything else a 500.
 *
 * The visitor's country is Cloudflare's CF-IPCountry header, which picks their Traveloka campaign.
 * The browser calls this through Cloudflare, so the header is there in production; without it (a
 * local run, a server-side call) the visitor gets the global campaign.
 */
const router: Router = Router();

const BannerQuery = z.object({ slot: z.enum(BANNER_SLOTS) });

/**
 * GET /api/v2/recommendations/banner?slot=landing — the Traveloka banner that page slot shows this
 * visitor, or `banner: null`. Their country picks the campaign. The answer differs by country, so
 * it is cached by the browser alone, never by a shared cache.
 */
router.get('/banner', (req: Request, res: Response, next: NextFunction) => {
    try {
        const { slot } = BannerQuery.parse(req.query);
        res.set('Cache-Control', 'private, max-age=300');
        res.json(partnerBanner(slot, req.get('cf-ipcountry')));
    } catch (err) {
        next(err);
    }
});

export default router;
```

In `src/__tests__/recommendations.route.test.ts`:

1. Replace

```ts
const recommend = vi.hoisted(() => vi.fn());
const partnerBanner = vi.hoisted(() => vi.fn());
vi.mock('@/services/recommendations.service', () => ({ recommend, partnerBanner }));
```

with

```ts
const partnerBanner = vi.hoisted(() => vi.fn());
vi.mock('@/services/recommendations.service', () => ({ partnerBanner }));
```

2. Replace

```ts
// Braces matter: a function returned from beforeEach is run as teardown, and mockReset() returns
// the mock — so the bare arrow would call recommend() after each test.
beforeEach(() => { recommend.mockReset(); partnerBanner.mockReset(); });
```

with

```ts
// Braces matter: a function returned from beforeEach is run as teardown, and mockReset() returns
// the mock — so the bare arrow would call partnerBanner() after each test.
beforeEach(() => { partnerBanner.mockReset(); });
```

3. Delete everything from `const post = (body: unknown, headers: Record<string, string> = {}) => fetch(\`${base}/recommendations\`, {` to the closing `});` of `describe('POST /recommendations', …)`, and the blank line after it. Keep the `rate-limit.middleware` mock: Task 6 needs it.

- [ ] **Step 7: Configuration, comments and the smoke script**

In `src/lib/recommendations/configured.ts`, replace

```ts
/**
 * Which optional parts of the recommender have their keys. Each part works without the others:
 * without Grok the picks come from the fixed fallback ranking; without Travelpayouts its catalogue
 * entries and Aviasales fares are left out instead of being tried and dropped.
 */
export const grokConfigured = (): boolean => Boolean(config.XAI_API_KEY && config.XAI_MODEL);

export const travelpayoutsConfigured
```

with

```ts
/**
 * Whether Travelpayouts has its keys. Without them its catalogue entries and Aviasales fares are
 * left out instead of being tried and dropped.
 */
export const travelpayoutsConfigured
```

In `src/config.ts`:

1. Replace

```ts
    // Grokbot recommender (/api/v2/recommendations). It is on once at least one partner program
    // below is set (all three Travelpayouts values, the Traveloka camref, or the ComfortPass link)
    // or one RECOMMENDATION_DEAL_* variable parses (read below the schema: their names vary); with
    // none, the endpoint answers { ranker: 'disabled', picks: [] }. xAI is optional: without
    // XAI_API_KEY and XAI_MODEL the picks come from the fixed fallback ranking, with no reasons.
    XAI_API_KEY: z.string().optional(),
    // No default on purpose: the model is always an explicit choice, never one that quietly retires.
    XAI_MODEL: z.string().optional(),
```

with

```ts
    // Partner offers for the price comparison (/api/v2/recommendations/compare). It is on once at
    // least one partner program below is set or one RECOMMENDATION_DEAL_* variable parses (read
    // below the schema: their names vary); with none, it answers empty lists.
```

2. Replace

```ts
if (parsed.data.XAI_API_KEY && !parsed.data.XAI_MODEL) {
    console.error('❌ XAI_API_KEY is set but XAI_MODEL is not. Name the Grok model the recommender should use.');
    process.exit(1);
}

// Grokbot deals and other tracking links: one RECOMMENDATION_DEAL_<NAME> variable each
// (lib/recommendations/deals.ts). One that does not parse is left out with a warning, and the API
// still starts: the recommender is optional, bookings are not.
```

with

```ts
// Deals and other tracking links: one RECOMMENDATION_DEAL_<NAME> variable each
// (lib/recommendations/deals.ts). One that does not parse is left out with a warning, and the API
// still starts: the price comparison is optional, bookings are not.
```

In `src/middleware/rate-limit.middleware.ts`, replace

```ts
/**
 * Grokbot recommendations (/recommendations). Each request can call xAI and Travelpayouts, so it is
 * held to what a page needs — a few a minute — and keyed by address, because the route takes no
 * session.
 */
```

with

```ts
/**
 * The price comparison (/recommendations/compare). Each request can call Aviasales and the
 * Travelpayouts Links API, so it is held to what a page needs — a few a minute — and keyed by
 * address, because the route takes no session.
 */
```

In `.env.example`, replace

```
# Grokbot recommender — on once at least one partner program below is set.
# Optional: Grok ranks the picks; without both, a fixed fallback ranking (no reasons)
XAI_API_KEY=
XAI_MODEL=
```

with

```
# Partner offers for the price comparison — on once at least one partner program below is set.
```

In `.github/workflows/deploy-dev.yml`:

1. Replace

```yaml
          # Grokbot, the trip recommender (POST /api/v2/recommendations). On once one partner
          # program here is set, off on a host with none (it answers ranker "disabled"). The xAI
          # key and the Travelpayouts token are credentials: set them as secrets. The rest are
          # identifiers that appear in every link they make: variables. The camrefs are one per
          # Traveloka Partnerize campaign; the visitor's country picks one (travelokaMarkets.ts).
          XAI_API_KEY: ${{ secrets.XAI_API_KEY || vars.XAI_API_KEY }}
          XAI_MODEL: ${{ secrets.XAI_MODEL || vars.XAI_MODEL }}
```

with

```yaml
          # Partner offers for the price comparison (POST /api/v2/recommendations/compare). On once
          # one partner program here is set, off on a host with none (it answers empty lists). The
          # Travelpayouts token is a credential: set it as a secret. The rest are identifiers that
          # appear in every link they make: variables. The camrefs are one per Traveloka Partnerize
          # campaign; the visitor's country picks one (travelokaMarkets.ts).
```

2. Replace

```
          # Grokbot (see the env block above).
          add XAI_API_KEY                      "${XAI_API_KEY:-}"
          add XAI_MODEL                        "${XAI_MODEL:-}"
```

with

```
          # Partner offers (see the env block above).
```

Leave the `GROKBOT_VARS`, `GROKBOT_JSON` and `GROKBOT_FAMILIES` names as they are. They only name a shell variable, and renaming them gains nothing.

In `src/scripts/recommendations-smoke.ts`:

1. Replace ` * Manual check of the Grokbot recommender. Needs the usual api-v2 .env (config validates on import).` with ` * Manual check of the partner links behind the price comparison. Needs the usual api-v2 .env (config validates on import).`
2. Replace

```
 *    program: leave it out of TRAVELPAYOUTS_PROGRAMS, and name every OK one.
 * 7. With at least one partner program or deal set: runs one full recommendation, as a visitor
 *    from <country> if given (e.g. KR; none is a visitor with no country: the global campaign),
 *    and prints the answer. With XAI_API_KEY and XAI_MODEL set it is a real xAI call (a fraction of a cent);
 *    without them, the fallback ranking.
 */
```

with

```
 *    program: leave it out of TRAVELPAYOUTS_PROGRAMS, and name every OK one.
 */
```

3. Delete the line `import { recommend, recommenderEnabled } from '@/services/recommendations.service';`.
4. Delete step 7 at the end of `main()`: the blank line before `    console.log('\n7) Full recommendation:');`, and every line from there through `    console.log(JSON.stringify(await recommend(SAMPLE, country), null, 2));`. `main()` now ends after step 6. Task 5 adds a new step 7.

- [ ] **Step 8: Run everything**

Run: `npm test`, then `npm run type-check`, then `npm run lint`
Expected: all pass. The service tests now pass (13 tests).

Then check that nothing still refers to what was removed:

```
git grep -n "XAI_\|xAI\|grokConfigured\|rankWithGrok\|rankFallback\|enforceRules\|RecommendationsResponse\|RankedId" -- src .env.example .github
```

Expected: no output.

- [ ] **Step 9: Commit**

```
git add -A src .env.example .github/workflows/deploy-dev.yml
git commit -m "refactor(recommendations): remove Grok and POST /recommendations" -m "The strip it served is replaced by a price comparison (app spec 2026-12-10-price-comparison-design.md)." -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

### Task 2: Remove the partner entries and kinds only the strip offered

**Files:**
- Rewrite: `src/__tests__/recommendations.partners.test.ts`
- Modify: `src/__tests__/recommendations.deals.test.ts`, `src/__tests__/recommendations.types.test.ts`
- Modify: `src/lib/recommendations/types.ts`, `src/lib/recommendations/partnerCatalogue.ts`, `src/lib/recommendations/candidates/partners.ts`, `src/lib/recommendations/deals.ts`, `src/lib/recommendations/configured.ts`, `src/services/recommendations.service.ts`, `src/config.ts`, `src/scripts/recommendations-smoke.ts`, `.env.example`, `.github/workflows/deploy-dev.yml`

- [ ] **Step 1: Write the tests first**

Replace the whole of `src/__tests__/recommendations.partners.test.ts` with:

```ts
import { describe, it, expect, vi, beforeEach } from 'vitest';

const cfg = vi.hoisted(() => ({
    TRAVELOKA_HOTEL_GEOS: new Map<string, string>(),
    TRAVELPAYOUTS_API_TOKEN: undefined as string | undefined,
    TRAVELPAYOUTS_MARKER: undefined as string | undefined,
    TRAVELPAYOUTS_TRS: undefined as string | undefined,
    TRAVELPAYOUTS_PROGRAMS: undefined as string | undefined,
}));
vi.mock('@/config', () => ({ config: cfg }));

import { partnerCandidates } from '@/lib/recommendations/candidates/partners';
import { PARTNER_CATALOGUE, type LinkContext, type PartnerEntry } from '@/lib/recommendations/partnerCatalogue';
import { RecommendationsRequest } from '@/lib/recommendations/types';

const CAMREF = '1100lTest';
const TRAVELOKA = 'https://www.traveloka.com/en-id';
/** A visitor in Indonesia: the request's link context, as the service builds it. */
const ID_CTX: LinkContext = { traveloka: { market: 'ID', site: TRAVELOKA, camref: CAMREF } };
const SEOUL_GEO = '7654321';

/** A stay with no flight: no origin airport, no flight dates. */
const stay = (extra: Record<string, unknown> = {}) => RecommendationsRequest.parse({
    surface: 'property',
    trip: {
        destination: { city: 'Seoul' }, checkIn: '2027-01-10', checkOut: '2027-01-17',
        adults: 2, children: 1, currency: 'KRW', locale: 'ko',
    },
    ...extra,
});

/** A trip with a flight. */
const flyAndStay = (extra: Record<string, unknown> = {}) => RecommendationsRequest.parse({
    surface: 'flight_search',
    trip: {
        destination: { city: 'Seoul', iata: 'SEL' }, origin: { city: 'Manila', iata: 'MNL' },
        departDate: '2027-01-10', returnDate: '2027-01-17', checkIn: '2027-01-10', checkOut: '2027-01-17',
        adults: 2, children: 1, currency: 'USD', locale: 'en',
    },
    ...extra,
});

const entry = (key: string) => PARTNER_CATALOGUE.find(e => e.key === key)!;
/** A Travelpayouts entry: its URL needs only the trip. */
const plain = (key: string) => {
    const e = entry(key);
    if (e.network === 'partnerize') throw new Error(`${key} is a Partnerize entry`);
    return e;
};
/** A Traveloka entry: its URL needs the trip and the campaign's storefront. */
const traveloka = (key: string) => {
    const e = entry(key);
    if (e.network !== 'partnerize') throw new Error(`${key} is not a Partnerize entry`);
    return e;
};
const params = (url: string) => Object.fromEntries(new URL(url).searchParams);
const tracked = (url: string, camref = CAMREF, pubref = 'grok_property') =>
    `https://prf.hn/click/camref:${camref}/pubref:${pubref}/destination:${encodeURIComponent(url)}`;

/** Every program configured; a test that needs one missing unsets it. */
beforeEach(() => {
    cfg.TRAVELOKA_HOTEL_GEOS = new Map([['SEOUL', SEOUL_GEO]]);
    cfg.TRAVELPAYOUTS_API_TOKEN = 'tp-token';
    cfg.TRAVELPAYOUTS_MARKER = '123456';
    cfg.TRAVELPAYOUTS_TRS = '100000';
    cfg.TRAVELPAYOUTS_PROGRAMS = undefined;
});

describe('PARTNER_CATALOGUE', () => {
    it('holds hotel and flight searches only, Traveloka ahead of the Travelpayouts programs', () => {
        expect(PARTNER_CATALOGUE.map(e => `${e.key}:${e.kind}`)).toEqual([
            'traveloka_hotels:hotel', 'traveloka_flights:flight', 'booking:hotel', 'trip_com_flights:flight',
        ]);
    });

    it('builds a Booking.com search for the city, dates, party and currency', () => {
        const url = plain('booking').buildUrl(stay().trip)!;
        expect(url.startsWith('https://www.booking.com/searchresults.html?')).toBe(true);
        expect(params(url)).toEqual({
            ss: 'Seoul', checkin: '2027-01-10', checkout: '2027-01-17',
            group_adults: '2', group_children: '1', no_rooms: '1', selected_currency: 'KRW',
        });
    });

    it('builds a Trip.com flight search for the route, dates and party', () => {
        const url = plain('trip_com_flights').buildUrl(flyAndStay().trip)!;
        expect(url.startsWith('https://www.trip.com/flights/showfarefirst?')).toBe(true);
        expect(params(url)).toEqual({
            dcity: 'mnl', acity: 'sel', ddate: '2027-01-10', rdate: '2027-01-17',
            triptype: 'rt', class: 'y', quantity: '3', curr: 'USD',
        });
    });

    it('offers no Trip.com flight search for a trip without a flight', () => {
        expect(plain('trip_com_flights').buildUrl(stay().trip)).toBeNull();
    });

    it('builds a Traveloka hotel search for the city, from its geo id, with the dates, nights and adults', () => {
        expect(traveloka('traveloka_hotels').buildUrl(stay().trip, TRAVELOKA))
            .toBe(`${TRAVELOKA}/hotel/search?spec=10-01-2027.17-01-2027.7.1.HOTEL_GEO.${SEOUL_GEO}.Seoul.2`);
    });

    it("finds the city's geo id however the city is written, or by its airport code", () => {
        cfg.TRAVELOKA_HOTEL_GEOS = new Map([['KUALA_LUMPUR', '1000'], ['DPS', '2000']]);
        const to = (destination: { city: string; iata?: string }) =>
            traveloka('traveloka_hotels').buildUrl({ ...stay().trip, destination }, TRAVELOKA);
        expect(to({ city: 'kuala lumpur' })).toContain('.HOTEL_GEO.1000.kuala%20lumpur.2');
        expect(to({ city: 'Denpasar', iata: 'DPS' })).toContain('.HOTEL_GEO.2000.Denpasar.2');
    });

    it('keeps dots out of the place name, as spec separates its fields with them', () => {
        cfg.TRAVELOKA_HOTEL_GEOS = new Map([['ST_PETERSBURG', '3000']]);
        expect(traveloka('traveloka_hotels').buildUrl({ ...stay().trip, destination: { city: 'St. Petersburg' } }, TRAVELOKA))
            .toContain('.HOTEL_GEO.3000.St%20Petersburg.2');
    });

    it("opens Traveloka's hotel page for a city with no geo id", () => {
        cfg.TRAVELOKA_HOTEL_GEOS = new Map();
        expect(traveloka('traveloka_hotels').buildUrl(stay().trip, TRAVELOKA)).toBe(`${TRAVELOKA}/hotel`);
    });

    it("opens Traveloka's hotel page for a stay without dates", () => {
        expect(traveloka('traveloka_hotels').buildUrl({ ...stay().trip, checkIn: undefined, checkOut: undefined }, TRAVELOKA))
            .toBe(`${TRAVELOKA}/hotel`);
    });

    it('builds a Traveloka flight search for the route, dates and party', () => {
        const url = traveloka('traveloka_flights').buildUrl(flyAndStay().trip, TRAVELOKA)!;
        expect(url.startsWith(`${TRAVELOKA}/flight/fullsearch?`)).toBe(true);
        expect(params(url)).toEqual({ ap: 'MNL.SEL', dt: '10-01-2027.17-01-2027', ps: '2.1.0', sc: 'ECONOMY' });
    });

    it('marks a one-way Traveloka flight search with NA for the return date', () => {
        const oneWay = { ...flyAndStay().trip, returnDate: undefined };
        expect(params(traveloka('traveloka_flights').buildUrl(oneWay, TRAVELOKA)!).dt).toBe('10-01-2027.NA');
    });

    it("opens Traveloka's flight page for a trip without a flight", () => {
        expect(traveloka('traveloka_flights').buildUrl(stay().trip, TRAVELOKA)).toBe(`${TRAVELOKA}/flight`);
    });
});

describe('partnerCandidates', () => {
    it('makes one unpriced partner candidate per wanted entry, titled by brand', () => {
        expect(partnerCandidates(stay({ want: ['hotel'] }), { traveloka: null })).toEqual([{
            kind: 'hotel', source: 'partner', network: 'travelpayouts', title: 'Booking.com', brand: 'Booking.com',
            facts: {}, price: null,
            target: { type: 'external', url: plain('booking').buildUrl(stay().trip) },
        }]);
    });

    it('keeps catalogue order and skips entries the trip cannot use', () => {
        expect(partnerCandidates(stay(), ID_CTX).map(c => `${c.brand}:${c.kind}`)).toEqual([
            'Traveloka:hotel', 'Traveloka:flight', 'Booking.com:hotel',
        ]);
    });

    it("tracks a Traveloka link through Partnerize, with the page's sub id as pubref", () => {
        const [c] = partnerCandidates(stay({ want: ['flight'] }), ID_CTX);
        expect(c).toEqual({
            kind: 'flight', source: 'partner', network: 'partnerize', title: 'Traveloka', brand: 'Traveloka',
            facts: {}, price: null,
            target: { type: 'external', url: tracked(`${TRAVELOKA}/flight`) },
        });
    });

    it("opens a Traveloka link on the visitor's campaign storefront, tracked by that campaign's camref", () => {
        const malaysia: LinkContext = { traveloka: { market: 'MY', site: 'https://www.traveloka.com/en-my', camref: 'my1' } };
        const [c] = partnerCandidates(stay({ want: ['flight'] }), malaysia);
        expect(c.target).toEqual({ type: 'external', url: tracked('https://www.traveloka.com/en-my/flight', 'my1') });
    });

    it('offers no Traveloka candidate while the visitor has no Traveloka campaign', () => {
        expect(partnerCandidates(stay(), { traveloka: null }).map(c => c.brand)).not.toContain('Traveloka');
    });

    it('offers no Travelpayouts candidate until Travelpayouts is configured', () => {
        cfg.TRAVELPAYOUTS_TRS = undefined;
        expect(new Set(partnerCandidates(stay(), ID_CTX).map(c => c.network))).toEqual(new Set(['partnerize']));
    });

    it('offers only the Travelpayouts programs TRAVELPAYOUTS_PROGRAMS names, however they are written', () => {
        // Booking.com waits for 5,000 monthly users; Trip.com is listed as joined
        cfg.TRAVELPAYOUTS_PROGRAMS = ' trip.com ,AVIASALES';
        expect(partnerCandidates(flyAndStay(), ID_CTX).filter(c => c.network === 'travelpayouts').map(c => c.brand))
            .toEqual(['Trip.com']);
    });

    it('offers every Travelpayouts program while TRAVELPAYOUTS_PROGRAMS is empty', () => {
        cfg.TRAVELPAYOUTS_PROGRAMS = ' ';
        expect(partnerCandidates(flyAndStay(), ID_CTX).filter(c => c.network === 'travelpayouts').map(c => c.brand))
            .toEqual(['Booking.com', 'Trip.com']);
    });

    it('skips an entry that cannot build a URL for this trip', () => {
        const catalogue: PartnerEntry[] = [{
            key: 'needs-country', brand: 'Needs Country', kind: 'hotel', network: 'travelpayouts',
            buildUrl: t => (t.destination.countryCode ? `https://hotels.example/${t.destination.countryCode}` : null),
        }];
        expect(partnerCandidates(stay(), ID_CTX, catalogue)).toEqual([]);
    });
});
```

In `src/__tests__/recommendations.deals.test.ts`:

1. Replace `    brand: 'Traveloka', kind: 'activity', title: 'Nusa Penida day trip', url: TOUR_PAGE,` with `    brand: 'Traveloka', kind: 'hotel', title: 'Nusa Penida day trip', url: TOUR_PAGE,`.
2. After the line `        ['an unknown kind', { ...TOUR, kind: 'cruise' }, /kind/],` add:

```ts
        ['a kind the price comparison does not show', { ...TOUR, kind: 'activity' }, /kind/],
```

3. In the `'upper-cases country codes'` test, replace `kind: 'esim'` with `kind: 'hotel'`.
4. Replace `            kind: 'activity', source: 'partner', network: 'partnerize',` with `            kind: 'hotel', source: 'partner', network: 'partnerize',`.
5. Replace `        expect(dealCandidates(bali({ want: ['esim'] }), ID_CTX, [deal()], TODAY)).toEqual([]);` with `        expect(dealCandidates(bali({ want: ['flight'] }), ID_CTX, [deal()], TODAY)).toEqual([]);`.
6. Replace `    it('carries what the card shows (end date, code, terms) and tells Grok it is a deal', () => {` with `    it('carries what its row shows (end date, code, terms), and marks it a deal in its facts', () => {`.

In `src/__tests__/recommendations.types.test.ts`, replace `        expect(wants({}, 'airport_service')).toBe(true);` with `        expect(wants({}, 'flight')).toBe(true);`.

- [ ] **Step 2: Run them to make sure they fail**

Run: `npx vitest run src/__tests__/recommendations.partners.test.ts src/__tests__/recommendations.deals.test.ts src/__tests__/recommendations.types.test.ts`
Expected:
- **FAIL:** the catalogue test, which still finds the GetYourGuide, ComfortPass and Traveloka activity, eSIM and transfer entries; "keeps catalogue order"; "offers every Travelpayouts program"; and the new deals case, because `activity` still parses.
- **PASS:** everything else.

- [ ] **Step 3: Narrow the kinds and the catalogue**

In `src/lib/recommendations/types.ts`, replace

```ts
/**
 * What a pick can be. Hotels and flights come from CheapestGo and from partners; the rest are
 * partner-only. `airport_service` is fast track and lounges (ComfortPass).
 */
export const PICK_KINDS = ['hotel', 'flight', 'activity', 'esim', 'insurance', 'transfer', 'airport_service'] as const;
```

with

```ts
/** What an offer can be: a stay or a flight, CheapestGo's own or a partner's. */
export const PICK_KINDS = ['hotel', 'flight'] as const;
```

In `src/lib/recommendations/partnerCatalogue.ts`:

1. Replace ` * The partner programs Grokbot may link to.` with ` * The partner programs the price comparison links to.`
2. Replace

```ts
 * `network: 'direct'` — the program runs its own partnership; `buildUrl` returns a URL that already
 * carries the referral code, and the service sends it as is.
 *
 * `buildUrl` returns null when the trip lacks something the partner needs, or a direct program's
 * env var is unset. A partner pick's title is its brand; the UI writes the sentence around it, in
 * the viewer's language. Every URL here is checked by eye with `npm run recommendations-smoke`.
```

with

```ts
 * `network: 'direct'` — the program runs its own partnership; `buildUrl` returns a URL that already
 * carries the referral code, and the service sends it as is. No entry is direct today; a deal can
 * be (candidates/deals.ts).
 *
 * `buildUrl` returns null when the trip lacks something the partner needs. A partner's title is its
 * brand. Every URL here is checked by eye with `npm run recommendations-smoke`.
```

3. Delete the line `const countryName = (code: string) => new Intl.DisplayNames(['en'], { type: 'region' }).of(code);`.
4. Replace

```ts
    // Hotels and flights first, Traveloka's ahead of the Travelpayouts ones: a Partnerize link is
    // final when built, while Travelpayouts refuses to convert a link until the account has joined
    // that program, and the service then drops the pick with nothing in its place. The fallback
    // ranker keeps the first offer of each kind.
```

with

```ts
    // Traveloka's ahead of the Travelpayouts ones: a Partnerize link is final when built, while
    // Travelpayouts refuses to convert a link until the account has joined that program, and the
    // service then drops it. The comparison shows its links in BRAND_ORDER (compare.ts), not this order.
```

5. Delete the five entries after `trip_com_flights`: `getyourguide`, `comfortpass`, `traveloka_activities`, `traveloka_esim` and `traveloka_transfer`. That's everything between the `},` that closes the `trip_com_flights` entry and the `];` that closes `PARTNER_CATALOGUE`. The file now ends:

```ts
            url.searchParams.set('quantity', String(trip.adults + (trip.children ?? 0)));
            url.searchParams.set('curr', trip.currency);
            return url.toString();
        },
    },
];
```

In `src/lib/recommendations/candidates/partners.ts`, replace

```ts
 * theirs when Hotellook closed on 2025-10-20), and neither ComfortPass nor Traveloka's Partnerize
 * campaigns publish one. Travelpayouts entries are left out while Travelpayouts is not configured
 * or the account has not joined their program (TRAVELPAYOUTS_PROGRAMS): their links could not be
 * converted, so the ranker would only spend picks on them. Traveloka's are left out while the
 * visitor has no Traveloka campaign (`ctx`).
```

with

```ts
 * theirs when Hotellook closed on 2025-10-20), and Traveloka's Partnerize campaigns publish none.
 * Travelpayouts entries are left out while Travelpayouts is not configured or the account has not
 * joined their program (TRAVELPAYOUTS_PROGRAMS): their links could not be converted. Traveloka's
 * are left out while the visitor has no Traveloka campaign (`ctx`).
```

In `src/lib/recommendations/deals.ts`, replace the example line

```ts
 *   RECOMMENDATION_DEAL_BALI_TOUR='{"brand":"Traveloka","kind":"activity","title":"Nusa Penida day trip","url":"https://www.traveloka.com/en-id/activities/...","cities":["Bali","DPS"],"ends":"2026-12-31"}'
```

with

```ts
 *   RECOMMENDATION_DEAL_BALI_STAYS='{"brand":"Traveloka","kind":"hotel","title":"Bali stays, 10% off","url":"https://www.traveloka.com/en-id/hotel/...","cities":["Bali","DPS"],"ends":"2026-12-31"}'
```

- [ ] **Step 4: Remove ComfortPass**

In `src/services/recommendations.service.ts`, replace

```ts
    return travelpayoutsConfigured()
        || anyTravelokaCampaign()
        || Boolean(config.COMFORTPASS_REFERRAL_URL)
        || config.RECOMMENDATION_DEALS.length > 0;
```

with

```ts
    return travelpayoutsConfigured()
        || anyTravelokaCampaign()
        || config.RECOMMENDATION_DEALS.length > 0;
```

In `src/config.ts`, delete:

```ts
    // ComfortPass runs its own partner program (it is not on Travelpayouts). This is the referral
    // link it issues; the ComfortPass catalogue entry is skipped while it is unset.
    COMFORTPASS_REFERRAL_URL: z.string().url().optional(),
```

In `src/lib/recommendations/configured.ts`, replace

```ts
 * such a pick with nothing in its place, so it is better never offered. Booking.com and
 * GetYourGuide, for one, want 5,000 monthly users for three months first. With the list unset,
 * every program counts as joined.
```

with

```ts
 * such a link with nothing in its place, so it is better never offered. Booking.com, for one, wants
 * 5,000 monthly users for three months first. With the list unset, every program counts as joined.
```

In `.env.example`:
- replace `# offered. Booking.com and GetYourGuide need 5,000 monthly users for 3 months. Empty tries them all.` with `# offered. Booking.com needs 5,000 monthly users for 3 months. Empty tries them all.`;
- replace `# Needs brand, kind (hotel|flight|activity|esim|insurance|transfer|airport_service), title, url.` with `# Needs brand, kind (hotel|flight), title, url.`;
- delete these two lines:

```
# ComfortPass's own partner program — the referral link it issues
COMFORTPASS_REFERRAL_URL=
```

In `.github/workflows/deploy-dev.yml`, delete these two lines:

```yaml
          COMFORTPASS_REFERRAL_URL: ${{ secrets.COMFORTPASS_REFERRAL_URL || vars.COMFORTPASS_REFERRAL_URL }}
```

```
          add COMFORTPASS_REFERRAL_URL         "${COMFORTPASS_REFERRAL_URL:-}"
```

In `src/scripts/recommendations-smoke.ts`, replace

```
 *    Open each one: it must land on that partner's search for Seoul, those dates and two adults.
 *    ComfortPass must land on its site with the referral code kept. SKIP means the trip lacks what
 *    the entry needs, or a direct program's env var is unset. Traveloka's links are printed once
```

with

```
 *    Open each one: it must land on that partner's search for Seoul, those dates and two adults.
 *    SKIP means the trip lacks what the entry needs. Traveloka's links are printed once
```

- [ ] **Step 5: Run everything**

Run: `npm test`, then `npm run type-check`, then `npm run lint`
Expected: all pass.

Then:

```
git grep -n -i "comfortpass\|getyourguide\|airport_service\|traveloka_esim\|traveloka_transfer\|traveloka_activities" -- src .env.example .github
```

Expected: only a GetYourGuide URL in two places, `src/__tests__/recommendations.affiliate.test.ts` (`GYG`) and `src/__tests__/fixtures/travelpayouts-links-create.json`. They feed the Links API a sample URL from a program the account hasn't joined, and need no change.

- [ ] **Step 6: Commit**

```
git add -A src .env.example .github/workflows/deploy-dev.yml
git commit -m "refactor(recommendations): hotels and flights only; drop the strip's extra partners" -m "GetYourGuide, ComfortPass and Traveloka activities, eSIMs and transfers go. A RECOMMENDATION_DEAL_* of another kind is now left out at boot with a warning." -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

### Task 3: Comparison request and response types

**Files:**
- Modify: `src/lib/recommendations/types.ts` (after the `RecommendationsMarket` type)
- Create: `src/__tests__/recommendations.compare.test.ts`

- [ ] **Step 1: Write the failing test**

Create `src/__tests__/recommendations.compare.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { CompareRequest } from '@/lib/recommendations/types';

const BODY = {
    surface: 'flight_search',
    trip: {
        destination: { city: 'Seoul', iata: 'SEL' }, origin: { iata: 'MNL' },
        departDate: '2027-01-10', adults: 2, currency: 'usd', locale: 'en',
    },
};

describe('CompareRequest', () => {
    it('accepts the two search pages', () => {
        expect(CompareRequest.parse(BODY).surface).toBe('flight_search');
        expect(CompareRequest.parse({ ...BODY, surface: 'hotel_search' }).surface).toBe('hotel_search');
    });

    it('refuses any other page', () => {
        expect(CompareRequest.safeParse({ ...BODY, surface: 'property' }).success).toBe(false);
    });

    it('keeps the trip rules, and drops want and anything else it does not know', () => {
        const parsed = CompareRequest.parse({ ...BODY, want: ['hotel'], limit: 2 });
        expect(parsed.trip.currency).toBe('USD');
        expect(parsed).not.toHaveProperty('want');
        expect(parsed).not.toHaveProperty('limit');
    });
});
```

- [ ] **Step 2: Run it to make sure it fails**

Run: `npx vitest run src/__tests__/recommendations.compare.test.ts`
Expected: FAIL with `TypeError: Cannot read properties of undefined (reading 'parse')`, because `CompareRequest` isn't exported yet.

- [ ] **Step 3: Add the types**

In `src/lib/recommendations/types.ts`, directly after this line:

```ts
export type RecommendationsMarket = { country: string | null; traveloka: TravelokaMarket | null };
```

add:

```ts

/** The pages a price comparison is for. The page decides the kind: hotels, or flights. */
export const COMPARE_SURFACES = ['hotel_search', 'flight_search'] as const;

/**
 * The body of POST /api/v2/recommendations/compare: a trip and the page's own results, for one of
 * the two search pages. No `want`: only the page's kind is compared.
 * Spec: cheapestgo-app-v2/docs/superpowers/specs/2026-12-10-price-comparison-design.md
 */
export const CompareRequest = RecommendationsRequest
    .omit({ want: true })
    .extend({ surface: z.enum(COMPARE_SURFACES) });
export type CompareRequest = z.infer<typeof CompareRequest>;
export type CompareKind = Extract<PickKind, 'hotel' | 'flight'>;

/** The figure a compared offer is ranked on and shown as: one night's stay, or one traveller's fare. */
export type RankPrice = { amount: number; currency: string; per: 'night' | 'traveller' };
export type ComparedOffer = RecommendedPick & { rankPrice: RankPrice };
export type CompareResponse = {
    requestId: string;
    kind:      CompareKind;
    /** Priced, cheapest first, one per provider. */
    offers:    ComparedOffer[];
    /** Partners with no price, one per brand, in BRAND_ORDER (compare.ts). */
    compare:   RecommendedPick[];
    market:    RecommendationsMarket;
};
```

- [ ] **Step 4: Run the test and make sure it passes**

Run: `npx vitest run src/__tests__/recommendations.compare.test.ts`
Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```
git add src/lib/recommendations/types.ts src/__tests__/recommendations.compare.test.ts
git commit -m "feat(recommendations): price comparison request and response types" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

### Task 4: The ranker, `rankOffers`

**Files:**
- Create: `src/lib/recommendations/compare.ts`
- Modify: `src/__tests__/recommendations.compare.test.ts` (append)

- [ ] **Step 1: Write the failing tests**

In `src/__tests__/recommendations.compare.test.ts`, add these imports at the top, under the existing ones:

```ts
import { BRAND_ORDER, MAX_COMPARE, MAX_OFFERS, rankOffers, rankPrice } from '@/lib/recommendations/compare';
import type { Candidate } from '@/lib/recommendations/types';
```

Then append to the end of the file:

```ts
const ownFlight = (id: string, total: number): Candidate => ({
    id, kind: 'flight', source: 'cheapestgo', network: null, title: id, brand: null, facts: {},
    price: { amount: total, currency: 'USD', basis: 'total' }, target: { type: 'flight_offer', offerId: id },
});
const ownHotel = (id: string, nightly: number): Candidate => ({
    id, kind: 'hotel', source: 'cheapestgo', network: null, title: id, brand: null, facts: {},
    price: { amount: nightly, currency: 'USD', basis: 'nightly' }, target: { type: 'hotel', hotelId: id },
});
const fare = (id: string, amount: number, brand = 'Aviasales'): Candidate => ({
    id, kind: 'flight', source: 'partner', network: 'travelpayouts', title: id, brand, facts: {},
    price: { amount, currency: 'USD', basis: 'from' },
    target: { type: 'external', url: `https://www.aviasales.com/${id}` },
});
const link = (id: string, brand: string, kind: Candidate['kind'], extra: Partial<Candidate> = {}): Candidate => ({
    id, kind, source: 'partner', network: 'partnerize', title: brand, brand, facts: {}, price: null,
    target: { type: 'external', url: `https://partner.example/${id}` }, ...extra,
});
const ids = (items: Array<{ id: string } | { candidate: { id: string } }>) =>
    items.map(c => ('candidate' in c ? c.candidate.id : c.id));

describe('rankPrice', () => {
    it('reads a hotel by the night', () => {
        expect(rankPrice(ownHotel('h', 60), 2)).toEqual({ amount: 60, currency: 'USD', per: 'night' });
    });

    it("divides our party's fare total by the travellers, to the cent", () => {
        expect(rankPrice(ownFlight('f', 1000), 3)).toEqual({ amount: 333.33, currency: 'USD', per: 'traveller' });
    });

    it("takes an Aviasales fare as one traveller's already", () => {
        expect(rankPrice(fare('a', 182), 3)).toEqual({ amount: 182, currency: 'USD', per: 'traveller' });
    });

    it('has nothing to rank on without a price', () => {
        expect(rankPrice(link('t', 'Traveloka', 'flight'), 1)).toBeNull();
    });
});

describe('rankOffers', () => {
    it("ranks each provider's cheapest priced offer, cheapest first", () => {
        const { offers } = rankOffers([
            ownFlight('f-dear', 900), ownFlight('f-cheap', 600), fare('a-dear', 250), fare('a-cheap', 182),
        ], 'flight', 2);
        // ours: 600 for two is 300 each; Aviasales' cheapest is 182
        expect(ids(offers)).toEqual(['a-cheap', 'f-cheap']);
        expect(offers.map(o => o.rankPrice.amount)).toEqual([182, 300]);
    });

    it('puts our offer first on a tie', () => {
        expect(ids(rankOffers([fare('a', 300), ownFlight('f', 300)], 'flight', 1).offers)).toEqual(['f', 'a']);
    });

    it('offers partners without a price as links in brand order, never ranked', () => {
        const { offers, compare } = rankOffers([
            link('trip', 'Trip.com', 'flight'), link('tvl', 'Traveloka', 'flight'), ownFlight('f', 300),
        ], 'flight', 1);
        expect(ids(offers)).toEqual(['f']);
        expect(ids(compare)).toEqual(['tvl', 'trip']);
        expect(BRAND_ORDER.indexOf('Traveloka')).toBeLessThan(BRAND_ORDER.indexOf('Trip.com'));
    });

    it('puts a brand not in the order after the listed ones, as gathered', () => {
        const { compare } = rankOffers([
            link('x', 'Zeta Hotels', 'hotel'), link('y', 'Alpha Stays', 'hotel'), link('b', 'Booking.com', 'hotel'),
        ], 'hotel', 1);
        expect(ids(compare)).toEqual(['b', 'x', 'y']);
    });

    it("offers one link per brand: a deal before the brand's general link", () => {
        const deal = link('tvl-deal', 'Traveloka', 'hotel', {
            title: 'Seoul stays, 10% off', deal: { endsOn: null, code: 'CG10', terms: null },
        });
        const { compare } = rankOffers([deal, link('tvl', 'Traveloka', 'hotel'), link('b', 'Booking.com', 'hotel')], 'hotel', 1);
        expect(ids(compare)).toEqual(['tvl-deal', 'b']);
    });

    it('does not offer a link for a brand that already has a priced row', () => {
        expect(rankOffers([fare('a', 182), link('a-link', 'Aviasales', 'flight')], 'flight', 1).compare).toEqual([]);
    });

    it('ignores candidates of another kind', () => {
        const { offers, compare } = rankOffers([
            ownHotel('h', 60), link('tvl', 'Traveloka', 'hotel'), ownFlight('f', 300),
        ], 'flight', 1);
        expect(ids(offers)).toEqual(['f']);
        expect(compare).toEqual([]);
    });

    it('keeps at most MAX_OFFERS rows and MAX_COMPARE links', () => {
        const fares = Array.from({ length: 8 }, (_, i) => fare(`a${i}`, 100 + i, `Brand ${i}`));
        const links = Array.from({ length: 8 }, (_, i) => link(`l${i}`, `Other ${i}`, 'flight'));
        const { offers, compare } = rankOffers([...fares, ...links], 'flight', 1);
        expect(offers).toHaveLength(MAX_OFFERS);
        expect(compare).toHaveLength(MAX_COMPARE);
    });
});
```

- [ ] **Step 2: Run them to make sure they fail**

Run: `npx vitest run src/__tests__/recommendations.compare.test.ts`
Expected: FAIL with `Failed to resolve import "@/lib/recommendations/compare"`.

- [ ] **Step 3: Write the ranker**

Create `src/lib/recommendations/compare.ts`:

```ts
import type { Candidate, CompareKind, RankPrice } from '@/lib/recommendations/types';

/**
 * Partner brands that publish no price, in the order their links are offered. Put the brand that
 * pays CheapestGo the most first. A brand not listed comes after these, in the order gathered.
 */
export const BRAND_ORDER: readonly string[] = ['Traveloka', 'Booking.com', 'Trip.com'];

/** The most rows and links one answer carries: more than the providers there are today. */
export const MAX_OFFERS = 5;
export const MAX_COMPARE = 4;

export type RankedOffer = { candidate: Candidate; rankPrice: RankPrice };

/** CheapestGo for our own results; the brand for a partner's. */
const providerOf = (c: Candidate): string => (c.source === 'cheapestgo' ? 'CheapestGo' : (c.brand ?? c.title));

const brandRank = (c: Candidate): number => {
    const i = c.brand ? BRAND_ORDER.indexOf(c.brand) : -1;
    return i === -1 ? BRAND_ORDER.length : i;
};

/**
 * The figure an offer is ranked on and shown as, or null when it has none to compare: a hotel by
 * the night, a flight by the traveller. Our own fare is the whole party's total, so it is divided
 * by the travellers; an Aviasales fare (`from`) is already one traveller's.
 */
export function rankPrice(c: Candidate, travellers: number): RankPrice | null {
    if (!c.price) return null;
    const { amount, currency, basis } = c.price;
    if (c.kind === 'hotel') return basis === 'nightly' ? { amount, currency, per: 'night' } : null;
    if (c.kind !== 'flight') return null;
    if (basis === 'total') {
        return { amount: Math.round((amount / Math.max(1, travellers)) * 100) / 100, currency, per: 'traveller' };
    }
    return basis === 'from' ? { amount, currency, per: 'traveller' } : null;
}

/**
 * The price comparison for one kind (spec: 2026-12-10-price-comparison-design.md):
 *   - `offers`: each provider's cheapest priced offer, cheapest first, CheapestGo's first on a tie;
 *   - `compare`: partners with no price, one link per brand in BRAND_ORDER. The sort is stable, so
 *     a deal (gathered before the catalogue) stays ahead of its brand's general link. A brand that
 *     already has a priced row is not offered again.
 * Candidates of another kind are ignored.
 */
export function rankOffers(
    candidates: Candidate[], kind: CompareKind, travellers: number,
): { offers: RankedOffer[]; compare: Candidate[] } {
    const cheapest = new Map<string, RankedOffer>();
    const unpriced: Candidate[] = [];
    for (const c of candidates) {
        if (c.kind !== kind) continue;
        const price = rankPrice(c, travellers);
        if (!price) {
            if (c.source === 'partner') unpriced.push(c);
            continue;
        }
        const held = cheapest.get(providerOf(c));
        if (!held || price.amount < held.rankPrice.amount) cheapest.set(providerOf(c), { candidate: c, rankPrice: price });
    }

    const ownFirst = (o: RankedOffer) => (o.candidate.source === 'cheapestgo' ? 0 : 1);
    const offers = [...cheapest.values()]
        .sort((a, b) => a.rankPrice.amount - b.rankPrice.amount || ownFirst(a) - ownFirst(b))
        .slice(0, MAX_OFFERS);

    const shown = new Set(offers.map(o => providerOf(o.candidate)));
    const compare: Candidate[] = [];
    for (const c of [...unpriced].sort((a, b) => brandRank(a) - brandRank(b))) {
        if (shown.has(providerOf(c))) continue;
        shown.add(providerOf(c));
        compare.push(c);
    }
    return { offers, compare: compare.slice(0, MAX_COMPARE) };
}
```

- [ ] **Step 4: Run the tests and make sure they pass**

Run: `npx vitest run src/__tests__/recommendations.compare.test.ts`
Expected: PASS (15 tests).

- [ ] **Step 5: Commit**

```
git add src/lib/recommendations/compare.ts src/__tests__/recommendations.compare.test.ts
git commit -m "feat(recommendations): rank each provider's cheapest offer by price" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

### Task 5: The comparison service, `compareOffers`

**Files:**
- Create: `src/services/priceComparison.service.ts`
- Create: `src/__tests__/recommendations.compareService.test.ts`
- Modify: `src/scripts/recommendations-smoke.ts` (a new step 7)

- [ ] **Step 1: Write the failing tests**

Create `src/__tests__/recommendations.compareService.test.ts`:

```ts
import { describe, it, expect, vi, beforeEach } from 'vitest';

const CAMREF = '1100lTest';

const cfg = vi.hoisted(() => ({
    TRAVELPAYOUTS_API_TOKEN: 'tp-token' as string | undefined,
    TRAVELPAYOUTS_MARKER: '123456',
    TRAVELPAYOUTS_TRS: '100000',
    TRAVELPAYOUTS_PROGRAMS: undefined as string | undefined,
    TRAVELOKA_CAMREF: undefined as string | undefined,
    TRAVELOKA_INDONESIA_CAMREF: '1100lTest' as string | undefined,
    TRAVELOKA_MALAYSIA_CAMREF: undefined as string | undefined,
    TRAVELOKA_KOREA_CAMREF: undefined as string | undefined,
    TRAVELOKA_AUSTRALIA_CAMREF: undefined as string | undefined,
    TRAVELOKA_HOTEL_GEOS: new Map<string, string>(),
    RECOMMENDATION_DEALS: [] as unknown[],
    TRAVELOKA_BANNERS: [] as unknown[],
}));
const m = vi.hoisted(() => ({ aviasales: vi.fn(), links: vi.fn() }));
vi.mock('@/config', () => ({ config: cfg }));
vi.mock('@/lib/logger', () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
vi.mock('@/lib/recommendations/cache', () => ({ cacheGetJson: vi.fn(), cacheSetJson: vi.fn(), sha256: (s: string) => s }));
vi.mock('@/lib/recommendations/candidates/aviasales', () => ({ aviasalesCandidates: m.aviasales }));
vi.mock('@/lib/recommendations/affiliate', () => ({ toAffiliateLinks: m.links }));

import { compareOffers } from '@/services/priceComparison.service';
import { CompareRequest, type CandidateDraft } from '@/lib/recommendations/types';

const AVIASALES_URL = 'https://www.aviasales.com/search/MNL1001SEL17011';
const AVIASALES_FARE: CandidateDraft = {
    kind: 'flight', source: 'partner', network: 'travelpayouts', title: '5J MNL → SEL', brand: 'Aviasales',
    facts: { stops: 0 }, price: { amount: 182, currency: 'USD', basis: 'from' },
    target: { type: 'external', url: AVIASALES_URL },
};
/** What the Links API mock turns a partner URL into. */
const converted = (url: string) => `https://tp.media/r?u=${encodeURIComponent(url)}`;

const flightSearch = () => CompareRequest.parse({
    surface: 'flight_search',
    trip: {
        destination: { city: 'Seoul', iata: 'SEL' }, origin: { iata: 'MNL' },
        departDate: '2027-01-10', adults: 2, currency: 'USD', locale: 'en',
    },
    ownResults: { flights: [
        { offerId: 'o-dear', carrier: 'Dear Air', total: 900, stops: 0, durationMinutes: 250, departAt: '2027-01-10T08:00:00' },
        { offerId: 'o-cheap', carrier: 'Cheap Air', total: 600, stops: 1, durationMinutes: 400, departAt: '2027-01-10T06:00:00' },
    ] },
});
const hotelSearch = () => CompareRequest.parse({
    surface: 'hotel_search',
    trip: {
        destination: { city: 'Seoul', countryCode: 'KR' }, checkIn: '2027-01-10', checkOut: '2027-01-17',
        adults: 2, currency: 'USD', locale: 'en',
    },
    ownResults: { hotels: [
        { id: 'h-dear', name: 'Dear Hotel', nightlyRate: 140 },
        { id: 'h-cheap', name: 'Cheap Hotel', nightlyRate: 60 },
    ] },
});
/** A pick as its brand for partners, by title for CheapestGo's own. */
const label = (p: { source: string; brand: string | null; title: string }) => (p.source === 'partner' ? p.brand : p.title);
const urlOf = (p: { target: { type: string; url?: string } }) => p.target.url;

beforeEach(() => {
    vi.clearAllMocks();
    cfg.TRAVELPAYOUTS_API_TOKEN = 'tp-token';
    cfg.TRAVELOKA_INDONESIA_CAMREF = CAMREF;
    cfg.RECOMMENDATION_DEALS = [];
    m.aviasales.mockResolvedValue([AVIASALES_FARE]);
    m.links.mockImplementation(async (urls: string[]) => new Map(urls.map(u => [u, converted(u)])));
});

describe('compareOffers', () => {
    it("ranks a flight search's priced offers, and offers the unpriced partners as links", async () => {
        const res = await compareOffers(flightSearch(), 'ID');

        expect(res.kind).toBe('flight');
        expect(res.market.country).toBe('ID');
        // Aviasales 182 each, against our cheapest: 600 for two, 300 each
        expect(res.offers.map(label)).toEqual(['Aviasales', 'Cheap Air']);
        expect(res.offers.map(o => o.rankPrice)).toEqual([
            { amount: 182, currency: 'USD', per: 'traveller' },
            { amount: 300, currency: 'USD', per: 'traveller' },
        ]);
        expect(urlOf(res.offers[0])).toBe(converted(AVIASALES_URL));
        expect(res.offers[1]).toMatchObject({
            source: 'cheapestgo', sponsored: false,
            price: { amount: 600, currency: 'USD', basis: 'total' },
            target: { type: 'flight_offer', offerId: 'o-cheap' },
        });

        expect(res.compare.map(label)).toEqual(['Traveloka', 'Trip.com']);
        expect(res.compare.every(p => p.sponsored && p.price === null)).toBe(true);
        expect(urlOf(res.compare[0])).toMatch(/^https:\/\/prf\.hn\/click\/camref:1100lTest\//);
        expect(urlOf(res.compare[1])).toMatch(/^https:\/\/tp\.media\/r\?u=https%3A%2F%2Fwww\.trip\.com%2F/);
    });

    it('converts every Travelpayouts link in one call, under the page sub id', async () => {
        await compareOffers(flightSearch(), 'ID');
        expect(m.links).toHaveBeenCalledTimes(1);
        const [urls, subId] = m.links.mock.calls[0];
        expect(subId).toBe('grok_flight_search');
        expect(urls).toEqual(expect.arrayContaining([AVIASALES_URL, expect.stringMatching(/^https:\/\/www\.trip\.com\//)]));
    });

    it('drops a Travelpayouts offer or link that did not convert', async () => {
        m.links.mockResolvedValue(new Map());
        const res = await compareOffers(flightSearch(), 'ID');
        expect(res.offers.map(label)).toEqual(['Cheap Air']);
        expect(res.compare.map(label)).toEqual(['Traveloka']);
    });

    it("compares a hotel search: our cheapest stay, and the partners' links", async () => {
        m.aviasales.mockResolvedValue([]);
        const res = await compareOffers(hotelSearch(), 'ID');
        expect(res.kind).toBe('hotel');
        expect(res.offers.map(label)).toEqual(['Cheap Hotel']);
        expect(res.offers[0].rankPrice).toEqual({ amount: 60, currency: 'USD', per: 'night' });
        expect(res.compare.map(label)).toEqual(['Traveloka', 'Booking.com']);
    });

    it('leaves Traveloka out for a visitor without a Traveloka campaign', async () => {
        const res = await compareOffers(flightSearch(), 'US');
        expect(res.compare.map(label)).toEqual(['Trip.com']);
    });

    it('answers nothing, and asks no partner, while nothing is configured', async () => {
        cfg.TRAVELPAYOUTS_API_TOKEN = undefined;
        cfg.TRAVELOKA_INDONESIA_CAMREF = undefined;
        const res = await compareOffers(flightSearch(), 'ID');
        expect(res).toMatchObject({ kind: 'flight', offers: [], compare: [] });
        expect(m.aviasales).not.toHaveBeenCalled();
        expect(m.links).not.toHaveBeenCalled();
    });
});
```

- [ ] **Step 2: Run them to make sure they fail**

Run: `npx vitest run src/__tests__/recommendations.compareService.test.ts`
Expected: FAIL with `Failed to resolve import "@/services/priceComparison.service"`.

- [ ] **Step 3: Write the service**

Create `src/services/priceComparison.service.ts`:

```ts
import { randomUUID } from 'node:crypto';
import { logger } from '@/lib/logger';
import { ownCandidates } from '@/lib/recommendations/candidates/own';
import { aviasalesCandidates } from '@/lib/recommendations/candidates/aviasales';
import { dealCandidates } from '@/lib/recommendations/candidates/deals';
import { partnerCandidates } from '@/lib/recommendations/candidates/partners';
import { toAffiliateLinks } from '@/lib/recommendations/affiliate';
import { rankOffers } from '@/lib/recommendations/compare';
import { recommenderEnabled, toPick, visitorMarket } from '@/services/recommendations.service';
import {
    subIdFor,
    type Candidate, type CompareKind, type CompareRequest, type CompareResponse, type RecommendationsRequest,
} from '@/lib/recommendations/types';

const KIND: Record<CompareRequest['surface'], CompareKind> = { hotel_search: 'hotel', flight_search: 'flight' };

/**
 * POST /api/v2/recommendations/compare: each provider's cheapest offer of the page's kind, ranked
 * by price, and the partners that publish no price as links (rankOffers, compare.ts). Never calls a
 * hotel or flight supplier: own results come from the page (TGX Scheduling Constraint), partner
 * data from Travelpayouts, the deals set in the env and the partner catalogue.
 * Spec: cheapestgo-app-v2/docs/superpowers/specs/2026-12-10-price-comparison-design.md
 *
 * `visitorCountry` is Cloudflare's CF-IPCountry for the request, which picks the visitor's Traveloka
 * campaign (travelokaMarkets.ts).
 */
export async function compareOffers(req: CompareRequest, visitorCountry?: string): Promise<CompareResponse> {
    const requestId = randomUUID();
    const started = Date.now();
    const kind = KIND[req.surface];
    const { traveloka, market } = visitorMarket(visitorCountry);
    if (!recommenderEnabled()) return { requestId, kind, offers: [], compare: [], market };

    // The builders read a recommendations request: this one wants the page's kind only. Deals come
    // before the catalogue, so a deal stays ahead of its brand's general link.
    const asked: RecommendationsRequest = { ...req, want: [kind] };
    const ctx = { traveloka };
    const drafts = [
        ...ownCandidates(asked), ...(await aviasalesCandidates(asked)),
        ...dealCandidates(asked, ctx), ...partnerCandidates(asked, ctx),
    ];
    const gathered: Candidate[] = drafts.map((d, i) => ({ ...d, id: `c${i + 1}` }));

    // Converted before ranking, so a link that will not convert never takes a row. Partnerize and
    // direct links were final when the candidate was made.
    const travelpayoutsUrls = gathered.flatMap(c =>
        (c.network === 'travelpayouts' && c.target.type === 'external' ? [c.target.url] : []));
    const links = travelpayoutsUrls.length > 0
        ? await toAffiliateLinks(travelpayoutsUrls, subIdFor(req.surface))
        : new Map<string, string>();
    let partnerDropped = 0;
    const candidates = gathered.flatMap((c): Candidate[] => {
        if (c.network !== 'travelpayouts' || c.target.type !== 'external') return [c];
        const url = links.get(c.target.url);
        if (!url) {
            partnerDropped++;
            return [];
        }
        return [{ ...c, target: { type: 'external', url } }];
    });

    const travellers = req.trip.adults + (req.trip.children ?? 0);
    const ranked = rankOffers(candidates, kind, travellers);
    const response: CompareResponse = {
        requestId,
        kind,
        offers:  ranked.offers.map(o => ({ ...toPick(o.candidate), rankPrice: o.rankPrice })),
        compare: ranked.compare.map(toPick),
        market,
    };

    logger.info('[recommendations] comparison served', {
        requestId, surface: req.surface, country: market.country, traveloka: market.traveloka,
        offers: response.offers.length, compare: response.compare.length, partnerDropped, ms: Date.now() - started,
    });
    return response;
}
```

- [ ] **Step 4: Run the tests and make sure they pass**

Run: `npx vitest run src/__tests__/recommendations.compareService.test.ts`
Expected: PASS (6 tests).

- [ ] **Step 5: Add the comparison to the smoke script**

In `src/scripts/recommendations-smoke.ts`:

1. Replace

```
 *    program: leave it out of TRAVELPAYOUTS_PROGRAMS, and name every OK one.
 */
```

with

```
 *    program: leave it out of TRAVELPAYOUTS_PROGRAMS, and name every OK one.
 * 7. With at least one partner program or deal set: runs the price comparison for the sample's
 *    hotel search and for a MNL → SEL flight search, as a visitor from <country> if given (e.g. KR;
 *    none is a visitor with no country: the global campaign), and prints both answers. The flight
 *    one asks Aviasales for fares (a real call, with the Travelpayouts values set). Each answer's
 *    offers must be cheapest first, and its links one per brand.
 */
```

2. Replace `import { RecommendationsRequest } from '@/lib/recommendations/types';` with:

```ts
import { CompareRequest, RecommendationsRequest } from '@/lib/recommendations/types';
import { recommenderEnabled } from '@/services/recommendations.service';
import { compareOffers } from '@/services/priceComparison.service';
```

3. Replace the end of `main()`:

```ts
            console.log(`   ${links.has(url) ? 'OK  ' : 'FAIL'}  ${brand} (${kind})${offered}`);
        }
    }
}
```

with

```ts
            console.log(`   ${links.has(url) ? 'OK  ' : 'FAIL'}  ${brand} (${kind})${offered}`);
        }
    }

    console.log('\n7) Price comparison:');
    if (!recommenderEnabled()) {
        console.log('   SKIP: set at least one partner program (Travelpayouts or a TRAVELOKA_*CAMREF) or a RECOMMENDATION_DEAL_ variable.');
        return;
    }
    const country = process.argv[2];
    const flightSearch = CompareRequest.parse({
        surface: 'flight_search',
        trip: SAMPLE.trip,
        ownResults: { flights: [
            { offerId: 'sample-f1', carrier: 'Sample Air', total: 520, stops: 0, durationMinutes: 250, departAt: `${SAMPLE.trip.departDate}T08:00:00` },
        ] },
    });
    for (const request of [CompareRequest.parse(SAMPLE), flightSearch]) {
        console.log(`   ${request.surface}, as a visitor from ${country ?? 'nowhere known'}:`);
        console.log(JSON.stringify(await compareOffers(request, country), null, 2));
    }
}
```

- [ ] **Step 6: Run the types and lint**

Run: `npm run type-check`, then `npm run lint`
Expected: no errors.

- [ ] **Step 7: Commit**

```
git add src/services/priceComparison.service.ts src/__tests__/recommendations.compareService.test.ts src/scripts/recommendations-smoke.ts
git commit -m "feat(recommendations): price comparison service" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

### Task 6: The route, `POST /api/v2/recommendations/compare`

**Files:**
- Modify: `src/routes/recommendations.route.ts`
- Modify: `src/__tests__/recommendations.route.test.ts`

- [ ] **Step 1: Write the failing tests**

In `src/__tests__/recommendations.route.test.ts`:

1. After `vi.mock('@/services/recommendations.service', () => ({ partnerBanner }));` add:

```ts
const compareOffers = vi.hoisted(() => vi.fn());
vi.mock('@/services/priceComparison.service', () => ({ compareOffers }));
```

2. Replace `beforeEach(() => { partnerBanner.mockReset(); });` with `beforeEach(() => { partnerBanner.mockReset(); compareOffers.mockReset(); });`.

3. Append at the end of the file:

```ts
const postCompare = (body: unknown, headers: Record<string, string> = {}) => fetch(`${base}/recommendations/compare`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body),
});
const COMPARE = {
    surface: 'flight_search',
    trip: { destination: { city: 'Seoul', iata: 'SEL' }, adults: 1, currency: 'usd', locale: 'en' },
};

describe('POST /recommendations/compare', () => {
    it('refuses a page that is not a search page with 422, and compares nothing', async () => {
        const res = await postCompare({ ...COMPARE, surface: 'property' });
        expect(res.status).toBe(422);
        expect(((await res.json()) as { error: string }).error).toBe('VALIDATION_ERROR');
        expect(compareOffers).not.toHaveBeenCalled();
    });

    it("passes the parsed request and the visitor's country on, and returns the comparison", async () => {
        const answer = { requestId: 'r1', kind: 'flight', offers: [], compare: [], market: { country: 'MY', traveloka: null } };
        compareOffers.mockResolvedValue(answer);
        const res = await postCompare(COMPARE, { 'CF-IPCountry': 'MY' });
        expect(res.status).toBe(200);
        expect(await res.json()).toEqual(answer);
        expect(compareOffers).toHaveBeenCalledWith(expect.objectContaining({
            surface: 'flight_search', trip: expect.objectContaining({ currency: 'USD' }),
        }), 'MY');
    });

    it('passes an unknown country on when the header is missing', async () => {
        compareOffers.mockResolvedValue({ requestId: 'r1', kind: 'flight', offers: [], compare: [], market: { country: null, traveloka: null } });
        await postCompare(COMPARE);
        expect(compareOffers).toHaveBeenCalledWith(expect.anything(), undefined);
    });

    it('answers 500 when the comparison throws', async () => {
        compareOffers.mockRejectedValue(new Error('boom'));
        expect((await postCompare(COMPARE)).status).toBe(500);
    });

    it('no longer serves the strip', async () => {
        const res = await fetch(`${base}/recommendations`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(COMPARE),
        });
        expect(res.status).toBe(404);
    });
});
```

- [ ] **Step 2: Run them to make sure they fail**

Run: `npx vitest run src/__tests__/recommendations.route.test.ts`
Expected:
- **FAIL:** the first four new tests get 404, or find `compareOffers` never called.
- **PASS:** "no longer serves the strip" and the banner tests.

- [ ] **Step 3: Add the route**

In `src/routes/recommendations.route.ts`:

1. Replace

```ts
import { BANNER_SLOTS } from '@/lib/recommendations/banners';
import { partnerBanner } from '@/services/recommendations.service';
```

with

```ts
import { recommendationsRateLimit } from '@/middleware/rate-limit.middleware';
import { BANNER_SLOTS } from '@/lib/recommendations/banners';
import { CompareRequest } from '@/lib/recommendations/types';
import { partnerBanner } from '@/services/recommendations.service';
import { compareOffers } from '@/services/priceComparison.service';
```

2. Replace

```ts
const router: Router = Router();

const BannerQuery = z.object({ slot: z.enum(BANNER_SLOTS) });
```

with

```ts
const router: Router = Router();

/**
 * POST /api/v2/recommendations/compare — the price comparison on the hotel and flight search
 * pages: each provider's cheapest offer, ranked by price, and the partners with no price as links.
 * Spec: cheapestgo-app-v2/docs/superpowers/specs/2026-12-10-price-comparison-design.md
 */
router.post('/compare', recommendationsRateLimit, async (req: Request, res: Response, next: NextFunction) => {
    try {
        const body = CompareRequest.parse(req.body);
        res.json(await compareOffers(body, req.get('cf-ipcountry')));
    } catch (err) {
        next(err);
    }
});

const BannerQuery = z.object({ slot: z.enum(BANNER_SLOTS) });
```

- [ ] **Step 4: Run the tests and make sure they pass**

Run: `npx vitest run src/__tests__/recommendations.route.test.ts`
Expected: PASS, all of them.

- [ ] **Step 5: Commit**

```
git add src/routes/recommendations.route.ts src/__tests__/recommendations.route.test.ts
git commit -m "feat(recommendations): POST /recommendations/compare" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

### Task 7: API checks

- [ ] **Step 1: Full suite, types and lint**

Run: `npm test`, then `npm run type-check`, then `npm run lint`
Expected: everything passes, with no errors.

- [ ] **Step 2: The smoke script**

Run: `npm run recommendations-smoke -- ID`
Expected:
- **Step 1:** lists only Traveloka hotel and flight links, Booking.com and Trip.com flights. No GetYourGuide, ComfortPass, activities, eSIM or transfers.
- **Step 7:** prints two comparisons. For each, check:
  - `offers` is sorted by `rankPrice.amount`;
  - `compare` holds at most one link per brand.

- [ ] **Step 3: Call it locally**

With the API running on :4000 from this branch (`npm run dev`), run in PowerShell:

```powershell
$body = @{
  surface = 'flight_search'
  trip = @{ origin = @{ iata = 'MNL' }; destination = @{ city = 'Singapore'; iata = 'SIN' }
            departDate = '2027-01-20'; adults = 1; currency = 'PHP'; locale = 'en' }
  ownResults = @{ flights = @(@{ offerId = 'o1'; carrier = 'Test Air'; total = 9000; stops = 0; durationMinutes = 210; departAt = '2027-01-20T08:00:00' }) }
} | ConvertTo-Json -Depth 6
Invoke-RestMethod -Method Post -Uri http://localhost:4000/api/v2/recommendations/compare `
  -ContentType 'application/json' -Body $body | ConvertTo-Json -Depth 8
```

Expected:
- **`kind`:** `"flight"`.
- **`offers`:** sorted by `rankPrice.amount`. An Aviasales row appears only if the three `TRAVELPAYOUTS_*` values are set and Aviasales has a fare for the date.
- **`compare`:**
  - a Traveloka link while a Traveloka camref applies (locally, with no `CF-IPCountry`, that's `TRAVELOKA_CAMREF`);
  - a Trip.com link once Travelpayouts converts it.
- **Off:** if every partner variable is unset, both lists are empty.

Then check that the strip's endpoint is gone:

```powershell
try { Invoke-RestMethod -Method Post -Uri http://localhost:4000/api/v2/recommendations -ContentType 'application/json' -Body $body } catch { $_.Exception.Response.StatusCode.value__ }
```

Expected: `404`.

---

## Part B — App (`cheapestgo-app-v2-nearby`)

### Task 8: Move the link pieces the comparison keeps out of the card

`canShow`, `PickActions`, the two button styles and `DealCode` live in the strip's card, which Task 14 deletes. They move to their own file first, so the comparison never imports the card.

**Files:**
- Create: `src/features/recommendations/components/partner-actions.tsx`
- Create: `src/features/recommendations/__tests__/partner-actions.test.tsx`
- Modify: `src/features/recommendations/components/recommendation-card.tsx`, `recommendations-strip.tsx`, `trip-recommendations.tsx` (imports)

- [ ] **Step 1: Write the failing tests**

Create `src/features/recommendations/__tests__/partner-actions.test.tsx`:

```tsx
import React from 'react';
import { fireEvent, screen } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { renderWithIntl } from '@/shared/testing/renderWithIntl';

import { DealCode, canShow } from '../components/partner-actions';
import { ownFlightPick, ownHotelPick, partnerPick } from './fixtures';

describe('canShow', () => {
    it('shows our own stay only where the page can link to it', () => {
        expect(canShow(ownHotelPick, {})).toBe(false);
        expect(canShow(ownHotelPick, { hotelHref: id => `/property/${id}` })).toBe(true);
    });

    it('shows our own fare only where the page can select it', () => {
        expect(canShow(ownFlightPick, {})).toBe(false);
        expect(canShow(ownFlightPick, { onFlightPick: () => undefined })).toBe(true);
    });

    it('shows a partner link only when it is https', () => {
        expect(canShow(partnerPick(), {})).toBe(true);
        expect(canShow(partnerPick({ target: { type: 'external', url: 'http://partner.example' } }), {})).toBe(false);
        expect(canShow(partnerPick({ target: { type: 'external', url: 'javascript:alert(1)' } }), {})).toBe(false);
    });
});

describe('DealCode', () => {
    it("shows a deal's code, copies it, and says so", async () => {
        const writeText = vi.fn().mockResolvedValue(undefined);
        Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
        renderWithIntl(<DealCode code="CHEAPGO15" />);
        expect(screen.getByText('CHEAPGO15')).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Copy' }));
        expect(writeText).toHaveBeenCalledWith('CHEAPGO15');
        expect(await screen.findByRole('button', { name: 'Copied' })).toBeInTheDocument();
    });
});
```

- [ ] **Step 2: Run them to make sure they fail**

Run (PowerShell, from `C:\Users\USER\Documents\GitHub\cheapestgo-app-v2-nearby`): `npx vitest run src/features/recommendations/__tests__/partner-actions.test.tsx`
Expected: FAIL with `Failed to resolve import "../components/partner-actions"`.

- [ ] **Step 3: Move them**

Create `src/features/recommendations/components/partner-actions.tsx`:

```tsx
'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import { cn } from '@/shared/lib/cn';
import type { RecommendedPick } from '../api/recommendations.api';

/**
 * What a page lets an offer do, and the rules and styles every offer's button follows. Own and
 * partner offers are told apart three ways: partner offers carry the Sponsored badge, an outlined
 * button, and a link that leaves the site in a new tab marked `rel="sponsored noopener"`.
 */

export interface PickActions {
    /** Where an own hotel leads: its property page, carrying the search the page is on. */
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
/** Our own offers: the filled button. */
export const OWN_ACTION = cn(ACTION, 'bg-slate-900 text-white hover:bg-slate-700 dark:bg-white dark:text-slate-900 dark:hover:bg-white/85');
/** Partner offers: outlined, so they never read as the main way to book. */
export const PARTNER_ACTION = cn(ACTION, 'border border-slate-300 text-slate-800 hover:bg-slate-50 dark:border-white/20 dark:text-white dark:hover:bg-white/5');

/** A deal's code and a button that copies it. Without a clipboard the code is still there to select. */
export function DealCode({ code }: { code: string }) {
    const t = useTranslations('recommendations.deal');
    const [copied, setCopied] = React.useState(false);

    React.useEffect(() => {
        if (!copied) return;
        const timer = setTimeout(() => setCopied(false), 2000);
        return () => clearTimeout(timer);
    }, [copied]);

    const copy = () => {
        if (!navigator.clipboard) return;
        navigator.clipboard.writeText(code).then(() => setCopied(true), () => undefined);
    };

    return (
        <div className="mt-2 flex items-center gap-2 rounded-lg border border-dashed border-slate-300 px-2.5 py-1.5 dark:border-white/20">
            <span className="text-[11px] text-slate-500 dark:text-white/45">{t('code')}</span>
            <code className="min-w-0 flex-1 select-all truncate font-mono text-xs font-semibold tracking-wide text-slate-900 dark:text-white">
                {code}
            </code>
            <button
                type="button"
                onClick={copy}
                className="shrink-0 text-xs font-semibold text-slate-700 underline-offset-2 hover:underline dark:text-white/80"
            >
                <span aria-live="polite">{copied ? t('copied') : t('copy')}</span>
            </button>
        </div>
    );
}
```

In `src/features/recommendations/components/recommendation-card.tsx`:

1. Under `import type { PickKind, RecommendedPick } from '../api/recommendations.api';` add:

```ts
import { DealCode, OWN_ACTION, PARTNER_ACTION, canShow, type PickActions } from './partner-actions';
```

2. Delete the definitions that now come from `partner-actions.tsx`:
   - `PickActions`;
   - `canShow`, with its doc comment;
   - `ACTION`, `OWN_ACTION` and `PARTNER_ACTION`, with their comments;
   - `DealCode`, with its doc comment.

   Keep `KIND_ICON`, `formatDay` and `RecommendationCard`.

In `src/features/recommendations/components/recommendations-strip.tsx`, replace

```ts
import { RecommendationCard, canShow, type PickActions } from './recommendation-card';
```

with

```ts
import { RecommendationCard } from './recommendation-card';
import { canShow, type PickActions } from './partner-actions';
```

In `src/features/recommendations/components/trip-recommendations.tsx`, replace `import type { PickActions } from './recommendation-card';` with `import type { PickActions } from './partner-actions';`.

- [ ] **Step 4: Run the tests and make sure they pass**

Run: `npx vitest run src/features/recommendations`, then `npm run type-check`
Expected:
- **Tests:** PASS, the card and strip tests included.
- **Type check:** no errors.

- [ ] **Step 5: Commit**

```
git add src/features/recommendations/components src/features/recommendations/__tests__/partner-actions.test.tsx
git commit -m "refactor(recommendations): move the shared link pieces out of the strip's card" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

### Task 9: API client and hook

**Files:**
- Create: `src/features/recommendations/api/compare.api.ts`
- Create: `src/features/recommendations/hooks/usePriceComparison.ts`
- Create: `src/features/recommendations/__tests__/usePriceComparison.test.tsx`

- [ ] **Step 1: Write the failing test**

Create `src/features/recommendations/__tests__/usePriceComparison.test.tsx`:

```tsx
import React from 'react';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, it, expect, vi, beforeEach } from 'vitest';

const post = vi.hoisted(() => vi.fn());
vi.mock('@/shared/lib/http', () => ({ http: { post } }));

import { usePriceComparison } from '../hooks/usePriceComparison';
import type { ComparedOffer, CompareRequest } from '../api/compare.api';
import { partnerPick } from './fixtures';

const REQUEST: CompareRequest = {
    surface: 'flight_search',
    trip: {
        destination: { city: 'Seoul', iata: 'SEL' }, origin: { iata: 'MNL' },
        departDate: '2027-01-10', adults: 1, currency: 'USD', locale: 'en',
    },
};
const OFFER: ComparedOffer = {
    ...partnerPick({
        kind: 'flight', title: '5J MNL → SEL', brand: 'Aviasales', price: { amount: 182, currency: 'USD', basis: 'from' },
    }),
    rankPrice: { amount: 182, currency: 'USD', per: 'traveller' },
};

/** One client per render: a wrapper that built its own would lose the cache on every re-render. */
function renderComparison(request: CompareRequest | null) {
    const client = new QueryClient();
    return renderHook(() => usePriceComparison(request), {
        wrapper: ({ children }: { children: React.ReactNode }) => (
            <QueryClientProvider client={client}>{children}</QueryClientProvider>
        ),
    });
}

beforeEach(() => { post.mockReset(); });

describe('usePriceComparison', () => {
    it('returns the offers and links the API answers with', async () => {
        const link = partnerPick({ kind: 'flight', title: 'Traveloka', brand: 'Traveloka' });
        post.mockResolvedValue({ requestId: 'r1', kind: 'flight', offers: [OFFER], compare: [link] });
        const { result } = renderComparison(REQUEST);
        await waitFor(() => expect(result.current.offers).toHaveLength(1));
        expect(result.current.compare).toEqual([link]);
        expect(post).toHaveBeenCalledWith('/recommendations/compare', REQUEST);
    });

    it('asks nothing while the page has no request', () => {
        const { result } = renderComparison(null);
        expect(result.current).toEqual({ offers: [], compare: [] });
        expect(post).not.toHaveBeenCalled();
    });

    it('shows nothing when the API fails', async () => {
        post.mockRejectedValue(Object.assign(new Error('Too many requests'), { status: 429 }));
        const { result } = renderComparison(REQUEST);
        await waitFor(() => expect(post).toHaveBeenCalledTimes(1));
        expect(result.current).toEqual({ offers: [], compare: [] });
    });
});
```

- [ ] **Step 2: Run it to make sure it fails**

Run: `npx vitest run src/features/recommendations/__tests__/usePriceComparison.test.tsx`
Expected: FAIL with `Failed to resolve import "../hooks/usePriceComparison"`.

- [ ] **Step 3: Write the client and the hook**

Create `src/features/recommendations/api/compare.api.ts`:

```ts
import { http } from '@/shared/lib/http';
import type { RecommendationsRequest, RecommendedPick } from './recommendations.api';

/**
 * POST /api/v2/recommendations/compare — the price comparison on the hotel and flight search
 * pages. These types mirror api-v2 `src/lib/recommendations/types.ts` (CompareRequest,
 * CompareResponse); keep the two in step.
 * Spec: docs/superpowers/specs/2026-12-10-price-comparison-design.md.
 */

export type CompareRequest = Omit<RecommendationsRequest, 'surface' | 'want' | 'limit'> & {
    surface: 'hotel_search' | 'flight_search';
};

/** The figure an offer was ranked on: one night's stay, or one traveller's fare. */
export interface RankPrice {
    amount: number;
    currency: string;
    per: 'night' | 'traveller';
}

export type ComparedOffer = RecommendedPick & { rankPrice: RankPrice };

export interface CompareResponse {
    requestId: string;
    kind: 'hotel' | 'flight';
    /** Priced, cheapest first, one per provider. */
    offers: ComparedOffer[];
    /** Partners with no price, one per brand, in api-v2's brand order. */
    compare: RecommendedPick[];
}

export function fetchComparison(body: CompareRequest): Promise<CompareResponse> {
    return http.post<CompareResponse>('/recommendations/compare', body);
}
```

Create `src/features/recommendations/hooks/usePriceComparison.ts`:

```ts
'use client';

import { useQuery } from '@tanstack/react-query';
import { fetchComparison, type ComparedOffer, type CompareRequest } from '../api/compare.api';
import type { RecommendedPick } from '../api/recommendations.api';

/** Aviasales' fares are a day or two old already; asking again within ten minutes adds nothing. */
const STALE_MS = 10 * 60 * 1000;

export interface PriceComparisonData {
    offers: ComparedOffer[];
    compare: RecommendedPick[];
}

const EMPTY: PriceComparisonData = { offers: [], compare: [] };

/**
 * The price comparison for a search page's request: empty until it arrives, and for good if
 * nothing is configured or the call fails. It is an extra beside the page's own results, so
 * nothing here shows an error or retries. `null` asks nothing; pages pass it until their own
 * results are in. Keyed on the body, so two renders that build an equal body share one call.
 */
export function usePriceComparison(request: CompareRequest | null): PriceComparisonData {
    const { data } = useQuery({
        queryKey: ['price-comparison', request],
        queryFn: () => fetchComparison(request as CompareRequest),
        enabled: request !== null,
        staleTime: STALE_MS,
        retry: false,
    });
    return data ? { offers: data.offers, compare: data.compare } : EMPTY;
}
```

- [ ] **Step 4: Run the test and make sure it passes**

Run: `npx vitest run src/features/recommendations/__tests__/usePriceComparison.test.tsx`
Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```
git add src/features/recommendations/api/compare.api.ts src/features/recommendations/hooks/usePriceComparison.ts src/features/recommendations/__tests__/usePriceComparison.test.tsx
git commit -m "feat(recommendations): price comparison client and hook" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

### Task 10: The search pages' requests become the comparison's

The two search page builders keep their names. They lose `limit`, which only Grok read, and return a `CompareRequest`. `propertyRequest` stays until Task 14 removes the strip.

**Files:**
- Modify: `src/features/recommendations/lib/build-request.ts`
- Modify: `src/features/recommendations/__tests__/build-request.test.ts`

- [ ] **Step 1: Update the tests first**

In `src/features/recommendations/__tests__/build-request.test.ts`:

1. In the `hotelSearchRequest` test `'describes the trip the page is showing'`, delete these two lines:

```ts
            // room for a partner's hotel and flight searches beside our own picks, and extras
            limit: 6,
```

2. In `describe('flightSearchRequest', …)`, delete the test:

```ts
    it("asks for six picks: room for a partner's flight and hotel searches beside our own", () => {
        expect(ask([])!.limit).toBe(6);
    });

```

- [ ] **Step 2: Run them to make sure they fail**

Run: `npx vitest run src/features/recommendations/__tests__/build-request.test.ts`
Expected: FAIL on `'describes the trip the page is showing'`. The body still carries `limit: 6`.

- [ ] **Step 3: Change the builders**

In `src/features/recommendations/lib/build-request.ts`:

1. Under the `import type { … } from '../api/recommendations.api';` block add:

```ts
import type { CompareRequest } from '../api/compare.api';
```

2. Replace ` * The bodies the pages send to POST /api/v2/recommendations.` with:

```ts
 * The bodies the pages send: the two search pages' to POST /api/v2/recommendations/compare (the
 * price comparison), the property page's to POST /api/v2/recommendations (the strip, until it is
 * removed).
```

3. Replace

```ts
/**
 * How many picks each page asks for (the API allows six). The search pages ask for the most: our
 * own cheapest, a partner's hotel and flight searches beside it, and the extras. The property page
 * has no own picks and no hotels to show.
 */
const SEARCH_LIMIT = 6;
const PROPERTY_LIMIT = 4;
```

with

```ts
/** How many picks the property page's strip asks for (the API allows six). */
const PROPERTY_LIMIT = 4;
```

4. Replace

```ts
/**
 * The cheapest ten priced hotels, by price then id. Not the order on screen: re-sorting the list
 * then builds an equal body, and the query (keyed on it) asks nothing new.
 */
```

with

```ts
/**
 * The hotel search page's price comparison request: the trip, and the cheapest ten priced hotels,
 * by price then id. Not the order on screen: re-sorting the list then builds an equal body, and the
 * query (keyed on it) asks nothing new.
 */
```

5. Replace

```ts
    hotels: ListedHotel[];
}): RecommendationsRequest | null {
```

with

```ts
    hotels: ListedHotel[];
}): CompareRequest | null {
```

6. Replace

```ts
        ...(hotels.length ? { ownResults: { hotels } } : {}),
        limit: SEARCH_LIMIT,
    };
```

with

```ts
        ...(hotels.length ? { ownResults: { hotels } } : {}),
    };
```

7. Replace

```ts
/**
 * The cheapest ten fares the page can price in the display currency. `priceOf` answers a fare's
 * total in that currency, or null while the page cannot show it in that currency.
 */
```

with

```ts
/**
 * The flight search page's price comparison request: the route, and the cheapest ten fares the
 * page can price in the display currency. `priceOf` answers a fare's total in that currency, or
 * null while the page cannot show it in that currency.
 */
```

8. Replace

```ts
    priceOf: (offer: FlightOffer) => number | null;
}): RecommendationsRequest | null {
```

with

```ts
    priceOf: (offer: FlightOffer) => number | null;
}): CompareRequest | null {
```

9. Replace

```ts
        ...(flights.length ? { ownResults: { flights } } : {}),
        limit: SEARCH_LIMIT,
    };
```

with

```ts
        ...(flights.length ? { ownResults: { flights } } : {}),
    };
```

- [ ] **Step 4: Run the tests and the type check**

Run: `npx vitest run src/features/recommendations/__tests__/build-request.test.ts`, then `npm run type-check`
Expected: PASS, and no type errors.

The pages still hand these requests to the strip until Task 13. A `CompareRequest` is a valid strip request, so the API answers it with its default of four picks.

- [ ] **Step 5: Commit**

```
git add src/features/recommendations/lib/build-request.ts src/features/recommendations/__tests__/build-request.test.ts
git commit -m "feat(recommendations): the search pages' requests become the comparison's" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

### Task 11: Strings in four languages

**Files:**
- Modify: `src/locales/__tests__/recommendations-keys.test.ts`
- Modify: `src/locales/en.json`, `ko.json`, `ja.json`, `zh.json`
- Modify: `src/locales/NEEDS_NATIVE_REVIEW.md`

- [ ] **Step 1: Add the keys to the test**

In `src/locales/__tests__/recommendations-keys.test.ts`, inside `const USED = [`, directly after the line `...KINDS.map(k => \`recommendations.partnerLine.${k}\`),`, add:

```ts
    'recommendations.compare.title',
    'recommendations.compare.cheapest',
    'recommendations.compare.perNight',
    'recommendations.compare.perTraveller',
    'recommendations.compare.fromPerTraveller',
    'recommendations.compare.alsoCheck',
    'recommendations.compare.seePrice',
```

- [ ] **Step 2: Run it to make sure it fails**

Run: `npx vitest run src/locales/__tests__/recommendations-keys.test.ts`
Expected: FAIL. The new keys are missing in all four languages.

- [ ] **Step 3: Add the strings**

In each file, inside the `"recommendations"` object, add a `"compare"` block directly after the `"deal": { … }` block, which is the object's last. Put a comma after the deal block's closing brace.

`src/locales/en.json`:

```json
    "compare": {
      "title": "Compare prices",
      "cheapest": "Cheapest",
      "perNight": "{price} / night",
      "perTraveller": "{price} per traveller",
      "fromPerTraveller": "from {price} per traveller",
      "alsoCheck": "Also check prices on",
      "seePrice": "Check {brand}"
    }
```

`src/locales/ko.json`:

```json
    "compare": {
      "title": "가격 비교",
      "cheapest": "최저가",
      "perNight": "1박 {price}",
      "perTraveller": "1인 {price}",
      "fromPerTraveller": "1인 {price}부터",
      "alsoCheck": "다른 사이트 가격도 확인해 보세요",
      "seePrice": "{brand}에서 확인"
    }
```

`src/locales/ja.json`:

```json
    "compare": {
      "title": "料金を比較",
      "cheapest": "最安値",
      "perNight": "1泊 {price}",
      "perTraveller": "1名 {price}",
      "fromPerTraveller": "1名 {price}〜",
      "alsoCheck": "ほかのサイトの料金もチェック",
      "seePrice": "{brand}で確認"
    }
```

`src/locales/zh.json`:

```json
    "compare": {
      "title": "比较价格",
      "cheapest": "最低价",
      "perNight": "{price} / 晚",
      "perTraveller": "每人 {price}",
      "fromPerTraveller": "每人 {price} 起",
      "alsoCheck": "也可以在这些网站查看价格",
      "seePrice": "查看 {brand}"
    }
```

The links row carries no Sponsored badge, so the disclosure no longer speaks of "picks marked Sponsored". Replace the value of `recommendations.disclosure` in each file:

| File | New value |
|---|---|
| `en.json` | `Prices and links from our partners are sponsored. We may earn a commission if you book with them, at no extra cost to you.` |
| `ko.json` | `제휴사의 가격과 링크는 스폰서 콘텐츠입니다. 제휴사에서 예약하시면 저희가 수수료를 받을 수 있으며, 고객님께 추가 비용은 없습니다.` |
| `ja.json` | `提携先の料金とリンクはスポンサーによるものです。提携先で予約されると当社が手数料を受け取る場合がありますが、お客様の負担は増えません。` |
| `zh.json` | `合作伙伴的价格和链接为赞助内容。若您通过其预订，我们可能获得佣金，您无需额外付费。` |

In `src/locales/NEEDS_NATIVE_REVIEW.md`:

1. Replace the `recommendations.disclosure` row in the "Grokbot picks" section with:

```md
| `recommendations.disclosure` | Prices and links from our partners are sponsored. We may earn a commission if you book with them, at no extra cost to you. | 제휴사의 가격과 링크는 스폰서 콘텐츠입니다. 제휴사에서 예약하시면 저희가 수수료를 받을 수 있으며, 고객님께 추가 비용은 없습니다. | 提携先の料金とリンクはスポンサーによるものです。提携先で予約されると当社が手数料を受け取る場合がありますが、お客様の負担は増えません。 | 合作伙伴的价格和链接为赞助内容。若您通过其预订，我们可能获得佣金，您无需额外付费。 |
```

2. Append:

```md

## Price comparison — hotel and flight search

The "Compare prices" section: each provider's cheapest price, and links to partners that publish
none. Written by Claude (2026-12-10).

| Key | English | 한국어 | 日本語 | 中文 |
|-----|---------|--------|--------|------|
| `recommendations.compare.title` | Compare prices | 가격 비교 | 料金を比較 | 比较价格 |
| `recommendations.compare.cheapest` | Cheapest | 최저가 | 最安値 | 最低价 |
| `recommendations.compare.perNight` | {price} / night | 1박 {price} | 1泊 {price} | {price} / 晚 |
| `recommendations.compare.perTraveller` | {price} per traveller | 1인 {price} | 1名 {price} | 每人 {price} |
| `recommendations.compare.fromPerTraveller` | from {price} per traveller | 1인 {price}부터 | 1名 {price}〜 | 每人 {price} 起 |
| `recommendations.compare.alsoCheck` | Also check prices on | 다른 사이트 가격도 확인해 보세요 | ほかのサイトの料金もチェック | 也可以在这些网站查看价格 |
| `recommendations.compare.seePrice` | Check {brand} | {brand}에서 확인 | {brand}で確認 | 查看 {brand} |
```

- [ ] **Step 4: Run the test and make sure it passes**

Run: `npx vitest run src/locales/__tests__/recommendations-keys.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```
git add src/locales/en.json src/locales/ko.json src/locales/ja.json src/locales/zh.json src/locales/NEEDS_NATIVE_REVIEW.md src/locales/__tests__/recommendations-keys.test.ts
git commit -m "feat(recommendations): price comparison strings, and a disclosure that covers links" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

### Task 12: The "Compare prices" section

**Files:**
- Create: `src/features/recommendations/components/price-comparison.tsx`
- Create: `src/features/recommendations/components/trip-price-comparison.tsx`
- Create: `src/features/recommendations/__tests__/price-comparison.test.tsx`

- [ ] **Step 1: Write the failing tests**

Create `src/features/recommendations/__tests__/price-comparison.test.tsx`:

```tsx
import React from 'react';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderWithIntl } from '@/shared/testing/renderWithIntl';

vi.mock('@/i18n/navigation', () => ({
    Link: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
        <a href={href} {...rest}>{children}</a>
    ),
}));
vi.mock('@/shared/components/BrandProvider', () => ({ useBrandName: () => 'CheapestGo' }));
const post = vi.hoisted(() => vi.fn());
vi.mock('@/shared/lib/http', () => ({ http: { post } }));

import { PriceComparison } from '../components/price-comparison';
import { TripPriceComparison } from '../components/trip-price-comparison';
import type { ComparedOffer, CompareRequest } from '../api/compare.api';
import { DEAL_URL, ownFlightPick, ownHotelPick, partnerPick } from './fixtures';

const AVIASALES_URL = 'https://tp.media/r?u=https%3A%2F%2Fwww.aviasales.com%2Fsearch%2FMNL1001SEL17011';
const TRAVELOKA_URL = 'https://prf.hn/click/camref:1100lTest/pubref:grok_flight_search/destination:https%3A%2F%2Fwww.traveloka.com%2Fen-id%2Fflight';

const aviasales: ComparedOffer = {
    ...partnerPick({
        kind: 'flight', title: '5J MNL → SEL', brand: 'Aviasales',
        price: { amount: 182, currency: 'USD', basis: 'from' }, target: { type: 'external', url: AVIASALES_URL },
    }),
    rankPrice: { amount: 182, currency: 'USD', per: 'traveller' },
};
// ownFlightPick is $190 for the party; for two travellers that is $95 each
const ownFlight: ComparedOffer = { ...ownFlightPick, rankPrice: { amount: 95, currency: 'USD', per: 'traveller' } };
const ownHotel: ComparedOffer = { ...ownHotelPick, rankPrice: { amount: 60, currency: 'USD', per: 'night' } };
const traveloka = partnerPick({
    kind: 'flight', title: 'Traveloka', brand: 'Traveloka', target: { type: 'external', url: TRAVELOKA_URL },
});
const onFlightPick = vi.fn();
/** The ranked rows: list items of the ordered list, not of the links row. */
const rows = () => screen.getAllByRole('listitem').filter(li => li.closest('ol') !== null);

beforeEach(() => { post.mockReset(); onFlightPick.mockReset(); });

describe('PriceComparison', () => {
    it('renders nothing when only our own offer is there: the page already lists it', () => {
        const { container } = renderWithIntl(<PriceComparison offers={[ownFlight]} compare={[]} onFlightPick={onFlightPick} />);
        expect(container).toBeEmptyDOMElement();
    });

    it('lists the offers in the order ranked, and marks the first the cheapest', () => {
        renderWithIntl(<PriceComparison offers={[ownFlight, aviasales]} compare={[]} onFlightPick={onFlightPick} />);
        expect(screen.getByRole('heading', { name: 'Compare prices' })).toBeInTheDocument();
        const [first, second] = rows();
        expect(within(first).getByText('CheapestGo')).toBeInTheDocument();
        expect(within(first).getByText('Cheapest')).toBeInTheDocument();
        expect(within(second).getByText('Aviasales')).toBeInTheDocument();
        expect(within(second).queryByText('Cheapest')).not.toBeInTheDocument();
    });

    it("shows our fare per traveller with the party's total, and selects it through the page", () => {
        renderWithIntl(<PriceComparison offers={[ownFlight, aviasales]} compare={[]} onFlightPick={onFlightPick} />);
        const [ours] = rows();
        expect(within(ours).getByText('$95 per traveller')).toBeInTheDocument();
        expect(within(ours).getByText('$190 total')).toBeInTheDocument();
        fireEvent.click(within(ours).getByRole('button', { name: 'Select flight' }));
        expect(onFlightPick).toHaveBeenCalledWith('o11');
    });

    it("shows a partner's indicative fare, and links out as sponsored in a new tab", () => {
        renderWithIntl(<PriceComparison offers={[ownFlight, aviasales]} compare={[]} onFlightPick={onFlightPick} />);
        const [, theirs] = rows();
        expect(within(theirs).getByText('from $182 per traveller')).toBeInTheDocument();
        expect(within(theirs).getByText(/Indicative price/)).toBeInTheDocument();
        expect(within(theirs).getByText('Sponsored')).toBeInTheDocument();
        const link = within(theirs).getByRole('link', { name: /Open Aviasales/ });
        expect(link).toHaveAttribute('href', AVIASALES_URL);
        expect(link).toHaveAttribute('target', '_blank');
        expect(link).toHaveAttribute('rel', 'sponsored noopener');
    });

    it('gives a single priced row no Cheapest badge', () => {
        renderWithIntl(<PriceComparison offers={[ownHotel]} compare={[traveloka]} hotelHref={id => `/property/${id}`} />);
        expect(screen.queryByText('Cheapest')).not.toBeInTheDocument();
        expect(screen.getByText('$60 / night')).toBeInTheDocument();
        expect(screen.getByRole('link', { name: 'View stay' })).toHaveAttribute('href', '/property/h-cheap');
    });

    it('offers partners without a price as links to check, with the disclosure', () => {
        renderWithIntl(<PriceComparison offers={[ownFlight]} compare={[traveloka]} onFlightPick={onFlightPick} />);
        expect(screen.getByText('Also check prices on')).toBeInTheDocument();
        const link = screen.getByRole('link', { name: /Check Traveloka/ });
        expect(link).toHaveAttribute('href', TRAVELOKA_URL);
        expect(link).toHaveAttribute('rel', 'sponsored noopener');
        expect(screen.getByText(/may earn a commission/i)).toBeInTheDocument();
    });

    it("shows a deal's title, terms and code", () => {
        const deal = partnerPick({
            kind: 'flight', title: 'Seoul fares, 10% off', brand: 'Traveloka', target: { type: 'external', url: DEAL_URL },
            deal: { endsOn: null, code: 'CG10', terms: 'New users only' },
        });
        renderWithIntl(<PriceComparison offers={[]} compare={[deal]} />);
        expect(screen.getByText('Seoul fares, 10% off')).toBeInTheDocument();
        expect(screen.getByText('New users only')).toBeInTheDocument();
        expect(screen.getByText('CG10')).toBeInTheDocument();
        expect(screen.getByRole('link', { name: /Open Traveloka/ })).toHaveAttribute('href', DEAL_URL);
    });

    it('drops what the page cannot act on, and renders nothing when none is left', () => {
        // no hotelHref, so our stay links nowhere; and a link that is not https is never rendered
        const insecure = partnerPick({
            kind: 'hotel', title: 'Booking.com', brand: 'Booking.com', target: { type: 'external', url: 'http://booking.example' },
        });
        const { container } = renderWithIntl(<PriceComparison offers={[ownHotel]} compare={[insecure]} />);
        expect(container).toBeEmptyDOMElement();
    });
});

describe('TripPriceComparison', () => {
    it("shows the API's comparison for the page's request", async () => {
        post.mockResolvedValue({ requestId: 'r', kind: 'flight', offers: [ownFlight, aviasales], compare: [traveloka] });
        const request: CompareRequest = {
            surface: 'flight_search', trip: { destination: { city: 'Seoul' }, adults: 2, currency: 'USD', locale: 'en' },
        };
        renderWithIntl(<TripPriceComparison request={request} onFlightPick={onFlightPick} />);
        await waitFor(() => expect(screen.getByRole('heading', { name: 'Compare prices' })).toBeInTheDocument());
        expect(post).toHaveBeenCalledWith('/recommendations/compare', request);
    });
});
```

- [ ] **Step 2: Run them to make sure they fail**

Run: `npx vitest run src/features/recommendations/__tests__/price-comparison.test.tsx`
Expected: FAIL with `Failed to resolve import "../components/price-comparison"`.

- [ ] **Step 3: Write the section**

Create `src/features/recommendations/components/price-comparison.tsx`:

```tsx
'use client';

import React, { useId } from 'react';
import { useTranslations } from 'next-intl';
import { ArrowUpRight, Scale } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { cn } from '@/shared/lib/cn';
import { formatCurrency } from '@/shared/lib/format';
import { useBrandName } from '@/shared/components/BrandProvider';
import type { RecommendedPick } from '../api/recommendations.api';
import type { ComparedOffer } from '../api/compare.api';
import { DealCode, OWN_ACTION, PARTNER_ACTION, canShow, type PickActions } from './partner-actions';

const BADGE = 'rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide';

/** A partner's referral link: leaves the site in a new tab, marked sponsored. */
function PartnerLink({ pick, children }: { pick: RecommendedPick; children: React.ReactNode }) {
    const t = useTranslations('recommendations');
    if (pick.target.type !== 'external') return null;
    return (
        <a
            href={pick.target.url}
            target="_blank"
            rel={pick.sponsored ? 'sponsored noopener' : 'noopener'}
            className={PARTNER_ACTION}
        >
            {children}
            <ArrowUpRight aria-hidden className="h-3.5 w-3.5" />
            <span className="sr-only"> {t('opensNewTab')}</span>
        </a>
    );
}

/** A row's button: our own stay's page, our own fare's select (which re-checks it), or the partner's link. */
function OfferAction({ offer, hotelHref, onFlightPick }: PickActions & { offer: ComparedOffer }) {
    const t = useTranslations('recommendations');
    const { target } = offer;
    if (target.type === 'hotel' && hotelHref) {
        return <Link href={hotelHref(target.hotelId)} className={OWN_ACTION}>{t('cta.hotel')}</Link>;
    }
    if (target.type === 'flight_offer' && onFlightPick) {
        return (
            <button type="button" onClick={() => onFlightPick(target.offerId)} className={OWN_ACTION}>
                {t('cta.flight')}
            </button>
        );
    }
    return <PartnerLink pick={offer}>{t('cta.partner', { brand: offer.brand ?? offer.title })}</PartnerLink>;
}

/**
 * One provider's cheapest offer. Its figure is the one it was ranked on: a night's stay, or one
 * traveller's fare. Our own fare for several travellers also shows the total the list shows; an
 * Aviasales fare carries the note that it is indicative.
 */
function OfferRow({ offer, cheapest, ...actions }: PickActions & { offer: ComparedOffer; cheapest: boolean }) {
    const t = useTranslations('recommendations');
    const siteName = useBrandName();
    const provider = offer.source === 'cheapestgo' ? siteName : (offer.brand ?? offer.title);
    const shown = formatCurrency(offer.rankPrice.amount, offer.rankPrice.currency);
    const figure = offer.rankPrice.per === 'night'
        ? t('compare.perNight', { price: shown })
        : offer.price?.basis === 'from'
            ? t('compare.fromPerTraveller', { price: shown })
            : t('compare.perTraveller', { price: shown });
    const total = offer.price?.basis === 'total' && offer.price.amount !== offer.rankPrice.amount
        ? t('price.total', { price: formatCurrency(offer.price.amount, offer.price.currency) })
        : null;

    return (
        <li className="flex flex-wrap items-center gap-x-4 gap-y-2 p-3 sm:p-4">
            <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-sm font-semibold text-slate-900 dark:text-white">{provider}</span>
                    {cheapest && (
                        <span className={cn(BADGE, 'bg-emerald-100 text-emerald-800 dark:bg-emerald-400/15 dark:text-emerald-300')}>
                            {t('compare.cheapest')}
                        </span>
                    )}
                    {offer.sponsored && (
                        <span className={cn(BADGE, 'bg-amber-100 text-amber-800 dark:bg-amber-400/15 dark:text-amber-300')}>
                            {t('sponsored')}
                        </span>
                    )}
                </div>
                {offer.title !== provider && (
                    <p className="mt-0.5 truncate text-xs text-slate-600 dark:text-white/65">{offer.title}</p>
                )}
                {offer.price?.basis === 'from' && (
                    <p className="mt-0.5 text-[11px] text-slate-500 dark:text-white/45">{t('fromHint')}</p>
                )}
            </div>
            <div className="text-right">
                <p className="text-sm font-bold text-slate-900 dark:text-white">{figure}</p>
                {total && <p className="text-[11px] text-slate-500 dark:text-white/50">{total}</p>}
            </div>
            {/* On a phone the button takes the row's full width, under the figures. */}
            <div className="w-full sm:w-auto [&>*]:w-full sm:[&>*]:w-auto">
                <OfferAction offer={offer} {...actions} />
            </div>
        </li>
    );
}

/** A partner with no price: a link to check theirs. A deal shows its title, terms and code. */
function CompareItem({ pick }: { pick: RecommendedPick }) {
    const t = useTranslations('recommendations');
    const brand = pick.brand ?? pick.title;
    const deal = pick.deal ?? null;
    if (!deal) {
        return <li><PartnerLink pick={pick}>{t('compare.seePrice', { brand })}</PartnerLink></li>;
    }
    return (
        <li className="w-full rounded-xl border border-slate-200 p-3 sm:w-auto sm:max-w-xs dark:border-white/10">
            <p className="text-xs font-semibold text-slate-900 dark:text-white">{pick.title}</p>
            {deal.terms && <p className="mt-1 text-[11px] text-slate-500 dark:text-white/50">{deal.terms}</p>}
            {deal.code && <DealCode code={deal.code} />}
            <div className="mt-2">
                <PartnerLink pick={pick}>{t('cta.partner', { brand })}</PartnerLink>
            </div>
        </li>
    );
}

/**
 * The price comparison (spec: docs/superpowers/specs/2026-12-10-price-comparison-design.md): each
 * provider's cheapest offer in the order api-v2 ranked them, then the partners without a price as
 * links. Renders nothing unless a partner adds something: our own price alone is on the page
 * already. Rows and links the page cannot act on are dropped (`canShow`).
 */
export function PriceComparison({ offers, compare, className, ...actions }: PickActions & {
    offers: ComparedOffer[];
    compare: RecommendedPick[];
    className?: string;
}) {
    const t = useTranslations('recommendations');
    const headingId = useId();
    const rows = offers.filter(o => canShow(o, actions));
    const links = compare.filter(p => canShow(p, actions));
    if (!rows.some(o => o.sponsored) && links.length === 0) return null;

    return (
        <section aria-labelledby={headingId} className={cn('w-full', className)}>
            <div className="mb-3 flex items-center gap-2">
                <Scale aria-hidden className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                <h2 id={headingId} className="text-sm font-bold text-slate-900 dark:text-white">{t('compare.title')}</h2>
            </div>
            {rows.length > 0 && (
                <ol className="divide-y divide-slate-200 overflow-hidden rounded-2xl border border-slate-200 bg-white dark:divide-white/10 dark:border-white/10 dark:bg-slate-900">
                    {rows.map((offer, i) => (
                        <OfferRow
                            key={`${offer.source}:${offer.brand ?? ''}`}
                            offer={offer}
                            cheapest={i === 0 && rows.length > 1}
                            {...actions}
                        />
                    ))}
                </ol>
            )}
            {links.length > 0 && (
                <div className="mt-3">
                    <p className="mb-2 text-xs font-medium text-slate-600 dark:text-white/65">{t('compare.alsoCheck')}</p>
                    <ul className="flex flex-wrap gap-2">
                        {links.map((pick, i) => <CompareItem key={`${pick.brand ?? pick.title}-${i}`} pick={pick} />)}
                    </ul>
                </div>
            )}
            <p className="mt-2 text-[11px] leading-snug text-slate-500 dark:text-white/45">{t('disclosure')}</p>
        </section>
    );
}
```

Create `src/features/recommendations/components/trip-price-comparison.tsx`:

```tsx
'use client';

import React from 'react';
import type { CompareRequest } from '../api/compare.api';
import { usePriceComparison } from '../hooks/usePriceComparison';
import { PriceComparison } from './price-comparison';
import type { PickActions } from './partner-actions';

/**
 * What a search page renders: its comparison request in, the section out. Pages build the request
 * with `lib/build-request.ts` and pass `null` until their own results are in.
 */
export function TripPriceComparison({ request, ...rest }: PickActions & {
    request: CompareRequest | null;
    className?: string;
}) {
    const { offers, compare } = usePriceComparison(request);
    return <PriceComparison offers={offers} compare={compare} {...rest} />;
}
```

- [ ] **Step 4: Run the tests and make sure they pass**

Run: `npx vitest run src/features/recommendations`
Expected: PASS.

- [ ] **Step 5: Commit**

```
git add src/features/recommendations/components/price-comparison.tsx src/features/recommendations/components/trip-price-comparison.tsx src/features/recommendations/__tests__/price-comparison.test.tsx
git commit -m "feat(recommendations): Compare prices section" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

### Task 13: The comparison takes the strip's place on the two search pages

**Files:**
- Modify: `src/app/[locale]/flights/search/flight-search-client.tsx`
- Modify: `src/app/[locale]/search/page.tsx`
- Modify: `src/__tests__/flight-search-page.test.tsx`

- [ ] **Step 1: Mock the new section in the flight page test**

In `src/__tests__/flight-search-page.test.tsx`:

1. Replace `vi.mock('@/features/recommendations/components/trip-recommendations', () => ({ TripRecommendations: () => null }));` with `vi.mock('@/features/recommendations/components/trip-price-comparison', () => ({ TripPriceComparison: () => null }));`.
2. Replace `// currency and language menus, a price-alert subscription, Grokbot's picks and the partner` with `// currency and language menus, a price-alert subscription, the price comparison and the partner`.

- [ ] **Step 2: Flight search page**

In `src/app/[locale]/flights/search/flight-search-client.tsx`:

1. Replace `import { TripRecommendations } from '@/features/recommendations/components/trip-recommendations';` with `import { TripPriceComparison } from '@/features/recommendations/components/trip-price-comparison';`.
2. Replace

```ts
    /**
     * Grokbot's request, once the fares are in. Prices go in the currency the cards print
     * (`shownCurrency`); a fare the page cannot show in it yet is left out.
     */
    const recsRequest = useMemo(() => (state.status !== 'success' ? null : flightSearchRequest({
```

with

```ts
    /**
     * The price comparison's request, once the fares are in. Prices go in the currency the cards
     * print (`shownCurrency`); a fare the page cannot show in it yet is left out.
     */
    const compareRequest = useMemo(() => (state.status !== 'success' ? null : flightSearchRequest({
```

3. Replace `    /** An own flight picked from the strip goes through its card's select: the fare is re-checked first. */` with `    /** Our own fare picked in the price comparison goes through its card's select: the fare is re-checked first. */`.
4. Replace `<TripRecommendations request={recsRequest} onFlightPick={pickFlight} className="mb-4" />` with `<TripPriceComparison request={compareRequest} onFlightPick={pickFlight} className="mb-4" />`.

- [ ] **Step 3: Hotel search page**

In `src/app/[locale]/search/page.tsx`:

1. Replace `import { TripRecommendations } from '@/features/recommendations/components/trip-recommendations';` with `import { TripPriceComparison } from '@/features/recommendations/components/trip-price-comparison';`.
2. Replace

```ts
    /**
     * Grokbot's request, once the stream has finished: while it runs, the list (and so the
     * request) changes with every batch. The builder sends the cheapest ten priced stays, not
     * the order on screen, so re-sorting builds an equal body and asks nothing new.
     */
    const recsRequest = useMemo(() => (status !== 'done' ? null : hotelSearchRequest({
```

with

```ts
    /**
     * The price comparison's request, once the stream has finished: while it runs, the list (and
     * so the request) changes with every batch. The builder sends the cheapest ten priced stays,
     * not the order on screen, so re-sorting builds an equal body and asks nothing new.
     */
    const compareRequest = useMemo(() => (status !== 'done' ? null : hotelSearchRequest({
```

3. Replace

```tsx
                        <TripRecommendations
                            request={recsRequest}
```

with

```tsx
                        <TripPriceComparison
                            request={compareRequest}
```

Then check that nothing on either page still names the strip:

```
grep -n "recsRequest\|TripRecommendations\|Grokbot" "src/app/[locale]/flights/search/flight-search-client.tsx" "src/app/[locale]/search/page.tsx"
```

Expected: no output.

- [ ] **Step 4: Run the page test, the feature tests and the type check**

Run: `npx vitest run src/__tests__/flight-search-page.test.tsx src/features/recommendations`, then `npm run type-check`
Expected: the tests pass, and the type check reports no errors.

- [ ] **Step 5: Commit**

```
git add "src/app/[locale]/flights/search/flight-search-client.tsx" "src/app/[locale]/search/page.tsx" src/__tests__/flight-search-page.test.tsx
git commit -m "feat(search): the price comparison takes the strip's place on hotel and flight search" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

### Task 14: Remove the strip

Nothing on the search pages uses the strip any more. This task removes its last place, on the property page, along with everything only it used.

**Files:**
- Delete: `src/features/recommendations/components/recommendation-card.tsx`, `recommendations-strip.tsx`, `trip-recommendations.tsx`; `src/features/recommendations/hooks/useRecommendations.ts`; `src/features/recommendations/__tests__/recommendation-card.test.tsx`, `recommendations-strip.test.tsx`, `useRecommendations.test.tsx`
- Rewrite: `src/features/recommendations/api/recommendations.api.ts`, `src/features/recommendations/__tests__/fixtures.ts`, `src/locales/__tests__/recommendations-keys.test.ts`
- Modify: `src/features/hotels/components/property-view.tsx`, `src/features/recommendations/api/compare.api.ts`, `src/features/recommendations/lib/build-request.ts`, `src/features/recommendations/__tests__/build-request.test.ts`, `src/locales/{en,ko,ja,zh}.json`, `src/locales/NEEDS_NATIVE_REVIEW.md`, `CONTEXT.md`, `src/features/partners/api/banner.api.ts`, `docs/superpowers/specs/2026-12-04-grokbot-recommender-design.md`

- [ ] **Step 1: The property page**

In `src/features/hotels/components/property-view.tsx`:

1. Replace `import { useLocale, useTranslations } from 'next-intl';` with `import { useTranslations } from 'next-intl';`. The strip's request was the page's only use of the locale.
2. Delete these two imports:

```ts
import { TripRecommendations } from '@/features/recommendations/components/trip-recommendations';
import { propertyRequest } from '@/features/recommendations/lib/build-request';
```

3. Delete:

```ts
    const locale = useLocale();
    /**
     * What else the trip needs in this hotel's city. Never another hotel (build-request.ts).
     * Above the early returns below: a hook after them would change the hook count between renders.
     */
    const recsRequest = useMemo(() => propertyRequest({
        city: content?.city, countryCode: content?.country, checkIn, checkOut, adults, children, currency, locale,
    }), [content?.city, content?.country, checkIn, checkOut, adults, children, currency, locale]);
```

4. Delete the `{/* ── Grokbot ── … */}` comment ("Things to do, mobile data, transfers for this city…"), the `<TripRecommendations request={recsRequest} className="mt-14 sm:mt-16" />` line under it, and the blank line after them. The `{/* ── Guest reviews ── … */}` block now follows the block before it.

- [ ] **Step 2: Delete the strip and its tests**

```
git rm src/features/recommendations/components/recommendation-card.tsx src/features/recommendations/components/recommendations-strip.tsx src/features/recommendations/components/trip-recommendations.tsx src/features/recommendations/hooks/useRecommendations.ts src/features/recommendations/__tests__/recommendation-card.test.tsx src/features/recommendations/__tests__/recommendations-strip.test.tsx src/features/recommendations/__tests__/useRecommendations.test.tsx
```

- [ ] **Step 3: Trim the shared types**

Replace the whole of `src/features/recommendations/api/recommendations.api.ts` with:

```ts
/**
 * The shapes api-v2's recommendations module shares with the app: a trip and the page's own
 * results going in, own and partner offers coming out. They mirror api-v2
 * `src/lib/recommendations/types.ts`; keep the two in step. The price comparison
 * (compare.api.ts) is the one call that uses them.
 */

/** What an offer can be. */
export type PickKind = 'hotel' | 'flight';
/**
 * Where the asking page is. api-v2 turns it into the sub id of every partner link
 * (`grok_<surface>`: the Travelpayouts `sub_id`, the Partnerize `pubref`).
 */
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
}

export type PickTarget =
    | { type: 'hotel'; hotelId: string }
    | { type: 'flight_offer'; offerId: string }
    | { type: 'external'; url: string };

/**
 * A deal set in api-v2's env (a RECOMMENDATION_DEAL_* variable): what its row shows besides its
 * title. `endsOn` is the deal's last day, YYYY-MM-DD. All three are null on a plain tracking link.
 */
export interface PickDeal {
    endsOn: string | null;
    code: string | null;
    terms: string | null;
}

export interface RecommendedPick {
    kind: PickKind;
    source: 'cheapestgo' | 'partner';
    /** For a deal, the deal's own headline. */
    title: string;
    /** Partner brand; null for CheapestGo's own. */
    brand: string | null;
    price: { amount: number; currency: string; basis: 'nightly' | 'total' | 'from' } | null;
    target: PickTarget;
    /** True for every partner offer: show the disclosure, mark the link sponsored. */
    sponsored: boolean;
    /** Null unless the offer is a deal. */
    deal?: PickDeal | null;
}
```

In `src/features/recommendations/api/compare.api.ts`, replace `export type CompareRequest = Omit<RecommendationsRequest, 'surface' | 'want' | 'limit'> & {` with `export type CompareRequest = Omit<RecommendationsRequest, 'surface'> & {`.

- [ ] **Step 4: The builders lose the property page's request**

In `src/features/recommendations/lib/build-request.ts`:

1. Replace

```ts
import type {
    OwnFlight, OwnHotel, PickKind, RecLocale, RecommendationsRequest,
} from '../api/recommendations.api';
```

with

```ts
import type { OwnFlight, OwnHotel, RecLocale } from '../api/recommendations.api';
```

2. Replace

```ts
 * The bodies the pages send: the two search pages' to POST /api/v2/recommendations/compare (the
 * price comparison), the property page's to POST /api/v2/recommendations (the strip, until it is
 * removed).
```

with

```ts
 * The bodies the two search pages send to POST /api/v2/recommendations/compare (the price
 * comparison).
```

3. Delete:

```ts
/**
 * On a hotel's own page: what else the trip needs, a flight to get there included. Never another
 * hotel (spec decision 2).
 */
const PROPERTY_WANTS: PickKind[] = ['flight', 'activity', 'esim', 'insurance', 'transfer', 'airport_service'];

/** How many picks the property page's strip asks for (the API allows six). */
const PROPERTY_LIMIT = 4;

```

4. Delete everything from the line `// ── Property ──…` to the end of `propertyRequest`, and the blank line before that line. The file now ends with the closing `}` of `flightSearchRequest`.

In `src/features/recommendations/__tests__/build-request.test.ts`:

1. Replace

```ts
import {
    flightSearchRequest, hotelSearchRequest, propertyRequest, type ListedHotel,
} from '../lib/build-request';
```

with

```ts
import { flightSearchRequest, hotelSearchRequest, type ListedHotel } from '../lib/build-request';
```

2. Delete the whole `describe('propertyRequest', …)` block and the blank line before it.

- [ ] **Step 5: The test fixtures**

Replace the whole of `src/features/recommendations/__tests__/fixtures.ts` with:

```ts
import type { RecommendedPick } from '../api/recommendations.api';

/** A Booking.com search, as api-v2 answers it once Travelpayouts has converted it. */
export const PARTNER_URL = 'https://tp.media/r?marker=1&trs=2&p=3&u=https%3A%2F%2Fwww.booking.com%2Fsearchresults.html%3Fss%3DSeoul';

export const partnerPick = (extra: Partial<RecommendedPick> = {}): RecommendedPick => ({
    kind: 'hotel',
    source: 'partner',
    title: 'Booking.com',
    brand: 'Booking.com',
    price: null,
    target: { type: 'external', url: PARTNER_URL },
    sponsored: true,
    deal: null,
    ...extra,
});

/** A Traveloka page set as a RECOMMENDATION_DEAL_* variable, as api-v2 answers it. */
export const DEAL_URL = 'https://prf.hn/click/camref:1100lTest/pubref:grok_property/destination:https%3A%2F%2Fwww.traveloka.com%2Fen-id%2Factivities%2Fkorea%2Fproduct%2Flotte-world-1';

export const ownHotelPick: RecommendedPick = {
    kind: 'hotel',
    source: 'cheapestgo',
    title: 'Cheap Hotel',
    brand: null,
    price: { amount: 60, currency: 'USD', basis: 'nightly' },
    target: { type: 'hotel', hotelId: 'h-cheap' },
    sponsored: false,
    deal: null,
};

export const ownFlightPick: RecommendedPick = {
    kind: 'flight',
    source: 'cheapestgo',
    title: 'Cebu Pacific MNL → SEL',
    brand: null,
    price: { amount: 190, currency: 'USD', basis: 'total' },
    target: { type: 'flight_offer', offerId: 'o11' },
    sponsored: false,
    deal: null,
};
```

- [ ] **Step 6: The strip's strings**

Remove the strip-only keys from the four locale files. This script keeps each file's key order and its CRLF line endings. Run it in Git Bash from the app repo root:

```bash
node -e "
const fs = require('fs');
for (const lang of ['en', 'ko', 'ja', 'zh']) {
    const file = 'src/locales/' + lang + '.json';
    const messages = JSON.parse(fs.readFileSync(file, 'utf8'));
    const r = messages.recommendations;
    delete r.title; delete r.partnerLine; delete r.price.nightly; delete r.price.from; delete r.deal.ends;
    fs.writeFileSync(file, (JSON.stringify(messages, null, 2) + '\n').replace(/\n/g, '\r\n'));
}"
git diff --stat src/locales
```

Expected: each file loses about 14 lines and gains one: `"total"` loses its trailing comma, because it is now the only key in `price`. If a file shows more changes than that, look at the diff. Task 11's added block may have been written in a different layout, and the script normalises it.

In `src/locales/NEEDS_NATIVE_REVIEW.md`:

1. Delete the rows for the removed keys (Git Bash):

```bash
sed -i -E '/^\| `recommendations\.(title|price\.nightly|price\.from|partnerLine\.[a-z_]+|deal\.ends)` \|/d' src/locales/NEEDS_NATIVE_REVIEW.md
```

2. Replace

```md
## Grokbot picks

The strip of picks on the hotel search, flight search and property pages. The disclosure is the
line a reader relies on to tell our picks from paid ones. Review it first. Written by Claude (2026-12-07).
```

with

```md
## Partner offers — strings the price comparison shares

Written for the Grokbot strip (2026-12-07), which was removed on 2026-12-10; the price comparison
on the hotel and flight search pages uses these. The disclosure is the line a reader relies on to
tell our prices from paid ones. Review it first. Written by Claude.
```

Replace the whole of `src/locales/__tests__/recommendations-keys.test.ts` with:

```ts
import { describe, it, expect } from 'vitest';
import en from '../en.json';
import ko from '../ko.json';
import ja from '../ja.json';
import zh from '../zh.json';

/**
 * The price comparison and the partner banners, in every language the storefront serves.
 *
 * Every placeholder must survive translation: a Korean line that dropped `{brand}` would name
 * no partner at all, and one that dropped `{price}` would show no price.
 */

type Messages = Record<string, unknown>;
const LANGS: Array<[string, Messages]> = [['ko', ko], ['ja', ja], ['zh', zh]];

const read = (messages: Messages, path: string): unknown =>
    path.split('.').reduce<unknown>(
        (node, key) => (node && typeof node === 'object' ? (node as Record<string, unknown>)[key] : undefined),
        messages,
    );

const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort();

const USED = [
    'recommendations.disclosure',
    'recommendations.sponsored',
    'recommendations.price.total',
    'recommendations.fromHint',
    'recommendations.cta.hotel',
    'recommendations.cta.flight',
    'recommendations.cta.partner',
    'recommendations.opensNewTab',
    'recommendations.deal.code',
    'recommendations.deal.copy',
    'recommendations.deal.copied',
    'recommendations.compare.title',
    'recommendations.compare.cheapest',
    'recommendations.compare.perNight',
    'recommendations.compare.perTraveller',
    'recommendations.compare.fromPerTraveller',
    'recommendations.compare.alsoCheck',
    'recommendations.compare.seePrice',
    'partners.bannerLabel',
    'partners.bannerRegion',
];

describe('Price comparison and partner banner messages', () => {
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

- [ ] **Step 7: The glossary and the comments that named Grokbot**

In `CONTEXT.md`, replace the whole `## Grokbot` entry with the entry below: everything from the `## Grokbot` heading to the line `Constraint**.`, which ends it.

```md
## Price comparison
The "Compare prices" section on the hotel and flight search pages, served by
`POST /api/v2/recommendations/compare` in api-v2. For the trip on the page it ranks each
provider's cheapest price, per night for stays and per traveller for flights: CheapestGo's own,
from the results the page already has, and each affiliate partner's (Aviasales fares today).
Partners that publish no price (Traveloka, Booking.com, Trip.com) are listed as links to check.
Every partner row and link is a referral link. A plain function ranks them; no LLM is involved.
A compared offer is one provider's cheapest price for the trip, not an **Offer** in the Room
sense. It replaced **Grokbot**, the Grok-ranked "Picked for your trip" strip, removed 2026-12-10.
Spec: `docs/superpowers/specs/2026-12-10-price-comparison-design.md`.
_Avoid_: letting it run a hotel or flight search; it compares results the page already has, which
is what keeps it inside the **TGX Scheduling Constraint**.
```

In `src/features/partners/api/banner.api.ts`, replace `behind Grokbot's cards` with `behind the price comparison's links`.

In `docs/superpowers/specs/2026-12-04-grokbot-recommender-design.md`, directly after the `**Date:** 2026-12-04` line, add:

```md
**Superseded 2026-12-10:** the strip and its Grok ranker were removed. api-v2's recommendations module now serves the price comparison and the banners only ([2026-12-10-price-comparison-design.md](2026-12-10-price-comparison-design.md)).
```

Leave `src/features/partners/__tests__/drive-placement.test.ts` as it is. It cites decision 8 of that spec, which still holds and is still there to read.

- [ ] **Step 8: Run everything that changed**

Run (PowerShell, from `C:\Users\USER\Documents\GitHub\cheapestgo-app-v2-nearby`): `npx vitest run src/features/recommendations src/locales src/__tests__/flight-search-page.test.tsx`, then `npm run type-check`, then `npm run lint`
Expected:
- **Tests:** pass.
- **Type check and lint:** no errors.

If lint reports an unused variable in `property-view.tsx` (for example `children`), the strip's request was its only reader: delete it.

Then check that nothing still names the strip:

```
git grep -n "TripRecommendations\|RecommendationsStrip\|useRecommendations\|recommendation-card\|propertyRequest\|fetchRecommendations\|partnerLine\|Grokbot's" -- src
```

Expected: no output.

- [ ] **Step 9: Commit**

```
git add -A src CONTEXT.md docs/superpowers/specs/2026-12-04-grokbot-recommender-design.md
git commit -m "refactor(recommendations): remove the Picked for your trip strip" -m "The price comparison replaced it on the search pages; the property page shows nothing in its place. Spec: docs/superpowers/specs/2026-12-10-price-comparison-design.md" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

### Task 15: App checks and a look in the browser

- [ ] **Step 1: Full suite, types and lint**

Run (PowerShell, from `C:\Users\USER\Documents\GitHub\cheapestgo-app-v2-nearby`): `npm test`, then `npm run type-check`, then `npm run lint`
Expected: everything passes.

If a test fails that this change didn't touch:
- check that the vitest RUN header shows `C:/` before calling it a regression;
- if it is `use-auth` that fails, re-run it in a clean worktree, because the local `.env` is a known cause.

- [ ] **Step 2: Look at it**

1. **Start both servers:**
   - Run the API from `feat/price-comparison` on :4000, with at least one Traveloka camref set.
   - Restart the app dev server on :3001, which can keep serving old server-rendered pages after edits.
2. **Hotel search:** search **Manila** (the local mock catalogue only has Philippine cities) and switch to **List view**. Expect "Compare prices" above the hotel results, where the strip was:
   - one CheapestGo row, with no Cheapest badge; "View stay" opens the property page;
   - "Also check prices on" with Traveloka, plus Booking.com once Travelpayouts converts it;
   - no "Picked for your trip" strip.
3. **Flight search:** search a route, for example MNL → SIN. The local API has live Duffel/Mystifly keys, so this is a real search that counts against those accounts. Expect:
   - a CheapestGo row and, with the three `TRAVELPAYOUTS_*` values set, an Aviasales row, cheapest first;
   - "Select flight" on the CheapestGo row opens the page's fare check;
   - no strip.
4. **Property page:** open a stay from the hotel search. Expect nothing between the stay's details and the guest reviews, where the strip was.
5. **Phone width:** narrow the window to 390px. Each row's button should drop under its figures at full width, and the links should wrap.

- [ ] **Step 3: After both branches are deployed**

This step can't be done from code. In GitHub, under each of the environments `staging`, `production` and `production-airanggo`:
- delete the `XAI_API_KEY`, `XAI_MODEL` and `COMFORTPASS_REFERRAL_URL` secrets and variables;
- delete any `RECOMMENDATION_DEAL_*` variable whose `kind` isn't `hotel` or `flight`. The API now leaves such a deal out at boot and logs a warning.

---

## Self-review notes

- **Spec coverage:**

  | Spec item | Tasks |
  |---|---|
  | Decisions 1–5 | 4 (ranker), 5 (conversion before ranking) |
  | Decision 6 | 5, 6 (endpoint, gating, rate limit, market) |
  | Decision 7 | 12 (visibility, Cheapest badge rule) |
  | Decision 8 and "What is removed" | 1, 2 (API), 14 (app). The comparison takes the strip's place in 13 |
  | Decision 9 | 5 (`subIdFor`) |
  | Strings and disclosure | 11 (added), 14 (strip strings removed) |
  | Rollout | "Before you start" |
  | Manual GitHub cleanup | 15, step 3 |
  | Flight page test | 13 |
  | By-hand checks | 7, 15 |

- **Names used across tasks:**
  - **API:**
    - Task 1: `recommenderEnabled`, `toPick(c)` (one argument), `visitorMarket`, `partnerBanner`.
    - Task 3: `CompareRequest`, `COMPARE_SURFACES`, `CompareKind`, `RankPrice`, `ComparedOffer`, `CompareResponse`.
    - Task 4: `rankOffers`, `rankPrice`, `RankedOffer`, `BRAND_ORDER`, `MAX_OFFERS`, `MAX_COMPARE`.
    - Task 5: `compareOffers`.
  - **App:**
    - Task 8: `PickActions`, `canShow`, `OWN_ACTION`, `PARTNER_ACTION`, `DealCode` in `partner-actions.tsx`.
    - Task 9: `CompareRequest`, `ComparedOffer`, `RankPrice`, `CompareResponse`, `fetchComparison`, `usePriceComparison`.
    - Task 10: `hotelSearchRequest` and `flightSearchRequest`, which keep their names and return `CompareRequest`.
    - Task 12: `PriceComparison`, `TripPriceComparison`.
- **The order holds at every commit:**
  - **API:** between Tasks 1 and 6, `/compare` doesn't exist yet and `POST /` is gone. Only the banner route is served.
  - **App:** between Tasks 10 and 13, the pages still pass the narrowed requests to the strip. A `CompareRequest` is a valid strip request, so the type check passes.
