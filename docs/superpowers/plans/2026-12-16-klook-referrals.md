# Klook Referrals on Hotel Search Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Show Klook's offers (hotels, tours & things to do, transport) for the searched city in a dropdown on the hotel map's top bar and in a "Recommended Referrals" section under the hotel list, with every click credited through Travelpayouts.

**Architecture:** The app builds the plain Klook links from the search (`features/referrals/lib/klook.ts`); the dropdown and the section both draw from that one function. A click opens the existing `/go/[partner]` page, which asks api-v2's `POST /referrals/link` to turn the link into a Travelpayouts short link (the only kind that credits the booking). api-v2 learns Klook's hosts and paths and files each click under a sub id for where it was made.

**Tech Stack:** Next.js 15 App Router, React, next-intl 4, framer-motion, lucide-react, Tailwind, vitest + Testing Library (app-v2); Express 4, zod, vitest (api-v2).

**Spec:** `docs/superpowers/specs/2026-12-16-klook-referrals-design.md` (app-v2, commit `515b6de`).

---

## Before you start

Two repositories, both on branch `feat/referral-offers` (renamed from `feat/price-comparison` on 2026-12-16), both clean when this plan was written:

- **api** — `cheapestgo-api-v2` (on this machine: `c:\Users\USER\Documents\GitHub\cheapestgo-api-v2-nearby`)
- **app** — `cheapestgo-app-v2` (on this machine: `c:\Users\USER\Documents\GitHub\cheapestgo-app-v2-nearby`)

Run each task's commands from the root of the repository the task names. Tests: `npx vitest run <path>`; whole suite `npm test`; types `npm run type-check`.

Commit only the files a task lists (`git add <those files>`), never `git add -A`: other work may be in progress in these checkouts. Every commit message ends with:

```
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

Two facts the code below relies on:
- A plain klook.com link carries no affiliate id. Only a Travelpayouts short link credits the booking, so the conversion in api Task 1 is what earns.
- The account has joined Klook on Travelpayouts; its links already converted on 2026-12-11.

## File map

**api**
- Modify `src/lib/referrals/links.ts` — Klook's pages, the placement, the sub id per placement, Klook's fallback.
- Modify `src/routes/referrals.route.ts` — passes `partner` and `placement` on.
- Modify tests `src/__tests__/referrals.links.test.ts`, `src/__tests__/referrals.route.test.ts`.

**app**
- Modify `src/features/referrals/lib/partners.ts` — `klook`, an icon per partner, `ReferralPlacement`, `from` on the redirect link.
- Modify `src/features/referrals/api/referral-flights.api.ts` — `fetchReferralLink` for any partner, with a placement.
- Modify `src/features/referrals/components/partner-redirect.tsx` — the partner's icon; sends the placement.
- Modify `src/app/[locale]/go/[partner]/page.tsx` — reads `from`.
- Create `src/features/referrals/lib/klook.ts` — city list and `klookOffers`, `klookSearchFrom`, `placeKey`.
- Modify `src/locales/{en,ko,ja,zh}.json`, `src/locales/NEEDS_NATIVE_REVIEW.md` — `hotels.referrals.*`.
- Modify `src/features/referrals/lib/analytics.ts` — two events.
- Create `src/features/referrals/components/klook-items.ts` — `useKlookItems`, `stayDates` (shared by the menu and the section).
- Modify `src/features/search/components/search-chrome.ts`, `search-top-bar.tsx` — `barStyles` moves to `search-chrome.ts`; the bar's `klook` prop.
- Create `src/features/referrals/components/klook-menu.tsx` — the map bar's dropdown.
- Create `src/features/referrals/components/hotel-referrals.tsx` — the list view's section.
- Modify `src/app/[locale]/search/page.tsx` — wires both in.
- Tests: `src/features/referrals/__tests__/{partners,partner-redirect,klook,analytics,klook-items,klook-menu,hotel-referrals}.test.ts(x)`, `src/locales/__tests__/hotel-referrals-keys.test.ts`, `src/features/search/components/__tests__/search-top-bar-klook.test.tsx`.

---

### Task 1: api — the Links API converts Klook links, under a sub id per placement

**Repo:** api

**Files:**
- Modify: `src/lib/referrals/links.ts` (whole file)
- Test: `src/__tests__/referrals.links.test.ts`

- [ ] **Step 1: Write the failing tests**

In `src/__tests__/referrals.links.test.ts`:

(a) Change the import to:

```ts
import {
    FLIGHT_SEARCH_SUB_ID, LINKS_ENDPOINT, ReferralLinkRequest, referralLink, referralSubId, resetReferralLinkWarnings,
} from '@/lib/referrals/links';
```

(b) In the test `'goes on the fare link when the Links API fails or is slow'`, the log line now names the partner. Replace its last line with:

```ts
        expect(log.warn).toHaveBeenCalledWith('[referrals] links API failed', { partner: 'aviasales', err: expect.stringContaining('TimeoutError') });
```

(c) Append at the end of the file:

```ts
const KLOOK = 'https://www.klook.com/hotels/searchresult/?city_id=13&stype=city&svalue=13&check_in=2027-01-12&check_out=2027-01-15&room_num=1&adult_num=2&child_num=0';
const KLOOK_TRACKED = 'https://klook.tpo.li/AbCdEf12';

describe('referralLink for Klook', () => {
    it.each([
        ['map_menu', 'hotel_map_klook'],
        ['list_section', 'hotel_list_klook'],
        [undefined, 'hotel_klook'],
    ] as const)('converts a link clicked in %s under the sub id %s', async (placement, subId) => {
        fetchMock.mockResolvedValue(linksAnswer({ url: KLOOK, code: 'success', partner_url: KLOOK_TRACKED }));

        expect(await referralLink(KLOOK, { partner: 'klook', placement })).toEqual({ url: KLOOK_TRACKED, tracked: true });

        const [, init] = fetchMock.mock.calls[0];
        expect(JSON.parse(init.body).links).toEqual([{ url: KLOOK, sub_id: subId }]);
    });

    it("keeps each placement's link apart", async () => {
        fetchMock
            .mockResolvedValueOnce(linksAnswer({ url: KLOOK, code: 'success', partner_url: 'https://klook.tpo.li/map' }))
            .mockResolvedValueOnce(linksAnswer({ url: KLOOK, code: 'success', partner_url: 'https://klook.tpo.li/list' }));

        expect((await referralLink(KLOOK, { partner: 'klook', placement: 'map_menu' })).url).toBe('https://klook.tpo.li/map');
        expect((await referralLink(KLOOK, { partner: 'klook', placement: 'list_section' })).url).toBe('https://klook.tpo.li/list');
        expect((await referralLink(KLOOK, { partner: 'klook', placement: 'map_menu' })).url).toBe('https://klook.tpo.li/map');
        expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it('goes on the plain Klook link, with no marker, when the Links API cannot convert it', async () => {
        fetchMock.mockResolvedValue({ ok: false, status: 401, json: async () => ({}) });

        expect(await referralLink(KLOOK, { partner: 'klook', placement: 'map_menu' })).toEqual({ url: KLOOK, tracked: false });
        expect(log.warn).toHaveBeenCalledWith('[referrals] links API refused', { partner: 'klook', status: 401 });
    });

    it('asks nothing for Klook when running on made-up offers', async () => {
        cfg.REFERRAL_PROVIDER = 'mock';
        expect(await referralLink(KLOOK, { partner: 'klook' })).toEqual({ url: KLOOK, tracked: false });
        expect(fetchMock).not.toHaveBeenCalled();
    });
});

describe('referralSubId', () => {
    it("keeps Aviasales' sub id wherever it is clicked", () => {
        expect(referralSubId('aviasales')).toBe(FLIGHT_SEARCH_SUB_ID);
        expect(referralSubId('aviasales', 'map_menu')).toBe(FLIGHT_SEARCH_SUB_ID);
    });
});

describe('ReferralLinkRequest for Klook', () => {
    it.each([
        ['its hotel search', KLOOK],
        ['its site search', 'https://www.klook.com/search/result/?query=Seoul'],
        ["a city's transport page", 'https://www.klook.com/destination/c13-seoul/4-transport/'],
        ['its airport transfers', 'https://www.klook.com/airport-transfers/'],
        ['its hotel home page', 'https://www.klook.com/hotels/'],
        ['its home page', 'https://www.klook.com/'],
        ['its bare host', 'https://klook.com/hotels/'],
    ])('takes %s', (_, url) => {
        expect(ReferralLinkRequest.safeParse({ partner: 'klook', url, placement: 'map_menu' }).success).toBe(true);
    });

    it.each([
        ['plain http', 'http://www.klook.com/hotels/'],
        ['another host', 'https://evil.example/hotels/'],
        ['a host that only starts like it', 'https://www.klook.com.evil.example/hotels/'],
        ['a login in the address', 'https://www.klook.com@evil.example/hotels/'],
        ["another page of the partner's", 'https://www.klook.com/account/'],
        ['an Aviasales link', FARE],
    ])('refuses %s', (_, url) => {
        expect(ReferralLinkRequest.safeParse({ partner: 'klook', url }).success).toBe(false);
    });

    it("refuses a Klook link sent as Aviasales'", () => {
        expect(ReferralLinkRequest.safeParse({ url: KLOOK }).success).toBe(false);
    });

    it('refuses a placement it does not know', () => {
        expect(ReferralLinkRequest.safeParse({ partner: 'klook', url: KLOOK, placement: 'footer' }).success).toBe(false);
    });

    it('carries the placement through', () => {
        expect(ReferralLinkRequest.parse({ partner: 'klook', url: KLOOK, placement: 'list_section' }))
            .toEqual({ partner: 'klook', url: KLOOK, placement: 'list_section' });
    });
});
```

- [ ] **Step 2: Run the tests to see them fail**

Run: `npx vitest run src/__tests__/referrals.links.test.ts`
Expected: FAIL. `referralSubId` is not exported, Klook links are refused, and the timeout test's log line has no `partner`.

- [ ] **Step 3: Replace `src/lib/referrals/links.ts` with:**

```ts
import { z } from 'zod';
import { config } from '@/config';
import { logger } from '@/lib/logger';
import { cacheGetJson, cacheSetJson, sha256 } from '@/lib/referrals/cache';

/**
 * A referral click is counted on the Travelpayouts dashboard only when it goes through a link
 * Travelpayouts made: the Links API turns the partner's own link into one of its short links
 * (tp.st/…) under our project (`trs`), Partner ID (`marker`) and a sub id, and its redirect is what
 * records the click. An Aviasales link that only carries `marker=` goes straight to Aviasales and
 * the dashboard never sees the click; a plain Klook link carries nothing of ours at all, so a
 * booking made through it is not credited.
 *
 * Asked when someone clicks (POST /api/v2/referrals/link, from the "Taking you to …" page), not for
 * every offer a page shows: most are never clicked. Kept a week per link and sub id.
 */
export const LINKS_ENDPOINT = 'https://api.travelpayouts.com/links/v1/create';
export const LINK_TIMEOUT_MS = 4_000;
export const LINK_CACHE_TTL_SECONDS = 7 * 24 * 60 * 60;
/** The sub id the flight search page's partner links have always carried, so its statistics carry on. */
export const FLIGHT_SEARCH_SUB_ID = 'grok_flight_search';

/**
 * Each partner's own pages: the only links converted, so this cannot be used to make Travelpayouts
 * links to anywhere else. Aviasales: a fare's search page. Klook: the pages the hotel search's
 * Klook menu and section open (app-v2 features/referrals/lib/klook.ts) — its hotel search, its site
 * search, a city's own pages, its airport transfers — and its home page, for a search with no city.
 */
const PARTNER_PAGES = {
    aviasales: { hosts: ['www.aviasales.com', 'aviasales.com'], paths: /^\/search\// },
    klook: {
        hosts: ['www.klook.com', 'klook.com'],
        paths: /^\/(?:$|hotels\/|search\/result\/|destination\/|airport-transfers\/)/,
    },
} as const;
export type LinkPartner = keyof typeof PARTNER_PAGES;

/** Where on our pages the click was made; the sub id it is filed under says so (`referralSubId`). */
export const ReferralPlacement = z.enum(['map_menu', 'list_section']);
export type ReferralPlacement = z.infer<typeof ReferralPlacement>;

/** The link to convert: https, on one of its partner's own pages, with no login in it. Anything else is refused. */
export const ReferralLinkRequest = z.object({
    partner:   z.enum(['aviasales', 'klook']).default('aviasales'),
    url:       z.string().max(4096),
    placement: ReferralPlacement.optional(),
}).refine(r => isPartnerPage(r.partner, r.url), { message: "expected a link to one of the partner's own pages", path: ['url'] });
export type ReferralLinkRequest = z.infer<typeof ReferralLinkRequest>;

export interface ReferralLink {
    url: string;
    /** True when `url` is Travelpayouts' own link, which counts the click; false for the fallback. */
    tracked: boolean;
}

/**
 * The sub id a click is filed under on the Travelpayouts dashboard. Fixed here, never taken from
 * the request: Aviasales keeps the one its statistics have always had; Klook's says where on the
 * hotel search the click was made.
 */
export function referralSubId(partner: LinkPartner, placement?: ReferralPlacement): string {
    if (partner === 'aviasales') return FLIGHT_SEARCH_SUB_ID;
    if (placement === 'map_menu') return 'hotel_map_klook';
    if (placement === 'list_section') return 'hotel_list_klook';
    return 'hotel_klook';
}

function isPartnerPage(partner: LinkPartner, raw: string): boolean {
    try {
        const url = new URL(raw);
        const page = PARTNER_PAGES[partner];
        return url.protocol === 'https:' && !url.username && !url.password
            && (page.hosts as readonly string[]).includes(url.hostname) && page.paths.test(url.pathname);
    } catch {
        return false;
    }
}

const LinksCreated = z.object({
    result: z.object({
        links: z.array(z.object({ code: z.string(), partner_url: z.string().nullish(), message: z.string().nullish() })),
    }),
});

let warned = false;

/**
 * Travelpayouts' tracked link for a partner's link, or, when it cannot be had (the project ID is
 * unset, the Links API refuses, fails or is slow), the partner's own link: Aviasales' with our
 * Partner ID, Klook's as it is. The click still lands on the partner; it just is not counted.
 * Logged either way.
 */
export async function referralLink(
    raw: string,
    { partner = 'aviasales', placement }: { partner?: LinkPartner; placement?: ReferralPlacement } = {},
): Promise<ReferralLink> {
    const { TRAVELPAYOUTS_API_TOKEN: token, TRAVELPAYOUTS_MARKER: marker, TRAVELPAYOUTS_TRS: trs } = config;
    const subId = referralSubId(partner, placement);

    // The partner's own link, as the Links API wants it: whatever marker came with it is ours to set.
    const page = new URL(raw);
    page.searchParams.delete('marker');
    const partnerUrl = page.toString();
    // Aviasales reads our Partner ID off its own link; Klook has nothing like it.
    const direct = (): ReferralLink => {
        if (partner === 'aviasales' && marker) page.searchParams.set('marker', marker);
        return { url: page.toString(), tracked: false };
    };

    if (config.REFERRAL_PROVIDER === 'mock') return direct();
    if (!token || !marker || !trs) {
        if (!warned) {
            warned = true;
            logger.warn('[referrals] TRAVELPAYOUTS_TRS, _API_TOKEN or _MARKER is unset: referral clicks are not counted on the Travelpayouts dashboard');
        }
        return direct();
    }

    const key = `referrals:link:v1:${sha256(`${partnerUrl}|${subId}|${trs}|${marker}`)}`;
    const cached = await cacheGetJson<string>(key);
    if (cached) return { url: cached, tracked: true };

    try {
        const res = await fetch(LINKS_ENDPOINT, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-Access-Token': token },
            body: JSON.stringify({
                trs: Number(trs),
                marker: Number(marker),
                shorten: true,
                links: [{ url: partnerUrl, sub_id: subId }],
            }),
            signal: AbortSignal.timeout(LINK_TIMEOUT_MS),
        });
        if (!res.ok) {
            logger.warn('[referrals] links API refused', { partner, status: res.status });
            return direct();
        }
        const parsed = LinksCreated.safeParse(await res.json());
        const link = parsed.success ? parsed.data.result.links[0] : undefined;
        if (!link || link.code !== 'success' || !link.partner_url || !isHttps(link.partner_url)) {
            logger.warn('[referrals] links API did not convert the link', { partner, code: link?.code, message: link?.message });
            return direct();
        }
        await cacheSetJson(key, link.partner_url, LINK_CACHE_TTL_SECONDS);
        return { url: link.partner_url, tracked: true };
    } catch (err) {
        logger.warn('[referrals] links API failed', { partner, err: err instanceof Error ? `${err.name}: ${err.message}` : String(err) });
        return direct();
    }
}

function isHttps(raw: string): boolean {
    try {
        return new URL(raw).protocol === 'https:';
    } catch {
        return false;
    }
}

/** For tests. */
export function resetReferralLinkWarnings(): void {
    warned = false;
}
```

The cache key's format is unchanged (`v1`, link | sub id | trs | marker). An Aviasales link keeps its old key, so links cached before this change are still found.

- [ ] **Step 4: Run the tests to see them pass**

Run: `npx vitest run src/__tests__/referrals.links.test.ts`
Expected: PASS, every test including the existing Aviasales ones.

- [ ] **Step 5: Commit**

```bash
git add src/lib/referrals/links.ts src/__tests__/referrals.links.test.ts
git commit -m "feat(referrals): convert Klook links, filed under a sub id per placement

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 2: api — `POST /referrals/link` passes the partner and the placement on

**Repo:** api

**Files:**
- Modify: `src/routes/referrals.route.ts:30-46` (the `/link` handler, at line 38, and the comment above it)
- Test: `src/__tests__/referrals.route.test.ts`

- [ ] **Step 1: Write the failing tests**

In `src/__tests__/referrals.route.test.ts`, inside `describe('POST /referrals/link', …)`:

(a) In `"answers Travelpayouts' link for an offer's Aviasales link, never to be cached"`, replace `expect(referralLink).toHaveBeenCalledWith(FARE);` with:

```ts
        expect(referralLink).toHaveBeenCalledWith(FARE, { partner: 'aviasales' });
```

(b) Add after that test:

```ts
    it('passes a Klook link on with where it was clicked', async () => {
        const KLOOK = 'https://www.klook.com/destination/c13-seoul/4-transport/';
        referralLink.mockResolvedValue({ url: 'https://klook.tpo.li/AbCdEf12', tracked: true });

        const res = await postLink({ partner: 'klook', url: KLOOK, placement: 'map_menu' });

        expect(res.status).toBe(200);
        expect(await res.json()).toEqual({ url: 'https://klook.tpo.li/AbCdEf12', tracked: true });
        expect(referralLink).toHaveBeenCalledWith(KLOOK, { partner: 'klook', placement: 'map_menu' });
    });

    it('refuses a placement it does not know with a 422', async () => {
        const res = await postLink({ partner: 'klook', url: 'https://www.klook.com/hotels/', placement: 'footer' });
        expect(res.status).toBe(422);
        expect(referralLink).not.toHaveBeenCalled();
    });
```

- [ ] **Step 2: Run the tests to see them fail**

Run: `npx vitest run src/__tests__/referrals.route.test.ts`
Expected: FAIL. The route still calls `referralLink(url)` with one argument.

- [ ] **Step 3: Change the handler**

In `src/routes/referrals.route.ts`, replace the `/link` comment and handler with:

```ts
/**
 * POST /api/v2/referrals/link — the link a referral click goes to, asked by the "Taking you to
 * {partner}…" page as it opens. The body is `{ partner, url, placement? }`: the partner
 * (`aviasales`, the default, or `klook`), a link to one of its own pages (anything else is a 422),
 * and where on our pages it was clicked (`map_menu` or `list_section`). The answer is
 * `{ url, tracked }`: Travelpayouts' own link, which counts the click on its dashboard, or the
 * partner's link when that cannot be had.
 */
router.post('/link', referralsRateLimit, async (req: Request, res: Response, next: NextFunction) => {
    try {
        const { partner, url, placement } = ReferralLinkRequest.parse(req.body);
        res.set('Cache-Control', 'no-store');
        res.json(await referralLink(url, { partner, placement }));
    } catch (err) {
        next(err);
    }
});
```

- [ ] **Step 4: Run the referral tests and the type check**

Run: `npx vitest run src/__tests__/referrals.* && npm run type-check`
Expected: all referral tests PASS; `tsc` prints no errors.

- [ ] **Step 5: Commit**

```bash
git add src/routes/referrals.route.ts src/__tests__/referrals.route.test.ts
git commit -m "feat(referrals): /referrals/link takes Klook links and where they were clicked

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: app — Klook as a referral partner

**Repo:** app

**Files:**
- Modify: `src/features/referrals/lib/partners.ts` (whole file)
- Test: `src/features/referrals/__tests__/partners.test.ts`

- [ ] **Step 1: Write the failing tests**

In `src/features/referrals/__tests__/partners.test.ts`:

(a) Change the import to:

```ts
import { isReferralPartner, isReferralPlacement, partnerLink, partnerRedirectHref } from '../lib/partners';
```

(b) Replace the test `'knows Aviasales and nothing else'` with:

```ts
    it('knows Aviasales and Klook, and nothing else', () => {
        expect(isReferralPartner('aviasales')).toBe(true);
        expect(isReferralPartner('klook')).toBe(true);
        expect(isReferralPartner('traveloka')).toBe(false);
        expect(isReferralPartner('toString')).toBe(false);
    });
```

(c) Append at the end of the file:

```ts
const KLOOK = 'https://www.klook.com/hotels/searchresult/?city_id=13&stype=city&svalue=13&check_in=2027-01-12&check_out=2027-01-15&room_num=1&adult_num=2&child_num=0';

describe('partnerLink for Klook', () => {
    it.each([
        ['its hotel search', KLOOK],
        ['its site search', 'https://www.klook.com/search/result/?query=Seoul'],
        ["a city's transport page", 'https://www.klook.com/destination/c13-seoul/4-transport/'],
        ['its airport transfers', 'https://www.klook.com/airport-transfers/'],
        ['its hotel home page', 'https://www.klook.com/hotels/'],
        ['its home page', 'https://www.klook.com/'],
        ['its bare host', 'https://klook.com/hotels/'],
    ])('takes %s', (_, raw) => {
        expect(partnerLink('klook', raw)).toBe(raw);
    });

    it.each([
        ['plain http', 'http://www.klook.com/hotels/'],
        ['another host', 'https://evil.example/hotels/'],
        ['a host that only starts like it', 'https://www.klook.com.evil.example/hotels/'],
        ['a login in the address', 'https://www.klook.com@evil.example/hotels/'],
        ["another page of the partner's", 'https://www.klook.com/account/'],
        ['an Aviasales link', LINK],
    ])('refuses %s', (_, raw) => {
        expect(partnerLink('klook', raw)).toBeNull();
    });

    it("does not take a Klook link as Aviasales'", () => {
        expect(partnerLink('aviasales', KLOOK)).toBeNull();
    });
});

describe('partnerRedirectHref with a placement', () => {
    it('carries where the link was clicked', () => {
        const url = new URL(partnerRedirectHref('klook', KLOOK, 'en', 'map_menu'), 'https://cheapestgo.com');
        expect(url.pathname).toBe('/go/klook');
        expect(url.searchParams.get('to')).toBe(KLOOK);
        expect(url.searchParams.get('from')).toBe('map_menu');
    });
});

describe('isReferralPlacement', () => {
    it('knows the map menu and the list section, and nothing else', () => {
        expect(isReferralPlacement('map_menu')).toBe(true);
        expect(isReferralPlacement('list_section')).toBe(true);
        expect(isReferralPlacement('footer')).toBe(false);
        expect(isReferralPlacement(undefined)).toBe(false);
        expect(isReferralPlacement(['map_menu'])).toBe(false);
    });
});
```

- [ ] **Step 2: Run the tests to see them fail**

Run: `npx vitest run src/features/referrals/__tests__/partners.test.ts`
Expected: FAIL. `isReferralPlacement` is not exported, and `'klook'` is not a partner.

- [ ] **Step 3: Replace `src/features/referrals/lib/partners.ts` with:**

```ts
import { Plane, Ticket } from 'lucide-react';
import { getPathname } from '@/i18n/navigation';
import type { Locale } from '@/i18n/routing';

/**
 * The partners a referral offer can send someone to, and where each may send them. The redirect
 * page (`/go/[partner]`) opens only an https link on its partner's own hosts and pages, so the page
 * cannot be used to send anyone to an address of someone else's choosing. api-v2 holds the same
 * list (src/lib/referrals/links.ts) and converts nothing else.
 *
 * Klook's pages are the ones the hotel search's Klook menu and section open (klook.ts): its hotel
 * search, its site search, a city's own pages, its airport transfers, and its home page for a
 * search that names no city.
 */
export const REFERRAL_PARTNERS = {
    aviasales: { name: 'Aviasales', icon: Plane, hosts: ['www.aviasales.com', 'aviasales.com'], paths: /^\/search\// },
    klook: {
        name: 'Klook',
        icon: Ticket,
        hosts: ['www.klook.com', 'klook.com'],
        paths: /^\/(?:$|hotels\/|search\/result\/|destination\/|airport-transfers\/)/,
    },
} as const;

export type ReferralPartnerId = keyof typeof REFERRAL_PARTNERS;

export const isReferralPartner = (value: string): value is ReferralPartnerId =>
    Object.prototype.hasOwnProperty.call(REFERRAL_PARTNERS, value);

/** Where on our pages a referral link was clicked: api-v2 files the click under a sub id for it. */
export const REFERRAL_PLACEMENTS = ['map_menu', 'list_section'] as const;
export type ReferralPlacement = (typeof REFERRAL_PLACEMENTS)[number];

export const isReferralPlacement = (value: unknown): value is ReferralPlacement =>
    typeof value === 'string' && (REFERRAL_PLACEMENTS as readonly string[]).includes(value);

/** The link, if it is one the partner's redirect may open; otherwise null. */
export function partnerLink(partner: ReferralPartnerId, raw: string | null | undefined): string | null {
    if (!raw) return null;
    let url: URL;
    try {
        url = new URL(raw);
    } catch {
        return null;
    }
    const rules = REFERRAL_PARTNERS[partner];
    if (url.protocol !== 'https:' || url.username || url.password) return null;
    if (!(rules.hosts as readonly string[]).includes(url.hostname) || !rules.paths.test(url.pathname)) return null;
    return url.toString();
}

/**
 * Our "Taking you to …" page for a partner's link, in the page's language, with where on our pages
 * it was clicked when that is said.
 */
export function partnerRedirectHref(
    partner: ReferralPartnerId, deepLink: string, locale: Locale, placement?: ReferralPlacement,
): string {
    const path = getPathname({ href: `/go/${partner}`, locale });
    const query = new URLSearchParams({ to: deepLink });
    if (placement) query.set('from', placement);
    return `${path}?${query.toString()}`;
}
```

- [ ] **Step 4: Run the tests to see them pass**

Run: `npx vitest run src/features/referrals/__tests__/partners.test.ts`
Expected: PASS, including the existing Aviasales cases.

- [ ] **Step 5: Commit**

```bash
git add src/features/referrals/lib/partners.ts src/features/referrals/__tests__/partners.test.ts
git commit -m "feat(referrals): Klook as a referral partner, and where a link was clicked

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4: app — the redirect page takes Klook and sends the placement

**Repo:** app

**Files:**
- Modify: `src/features/referrals/api/referral-flights.api.ts` (`fetchReferralLink` and its comment, the last lines of the file)
- Modify: `src/features/referrals/components/partner-redirect.tsx`
- Modify: `src/app/[locale]/go/[partner]/page.tsx` (whole file)
- Test: `src/features/referrals/__tests__/partner-redirect.test.tsx`

- [ ] **Step 1: Write the failing tests**

Append to `src/features/referrals/__tests__/partner-redirect.test.tsx`. The file's `beforeEach`/`afterEach` already cover new `describe` blocks.

```tsx
describe('the partner redirect page for Klook', () => {
    const KLOOK = 'https://www.klook.com/destination/c13-seoul/4-transport/';
    const KLOOK_TRACKED = 'https://klook.tpo.li/AbCdEf12';

    it('names Klook, and asks for its link with where it was clicked', async () => {
        api.post.mockImplementation(answerAfter(300, { url: KLOOK_TRACKED, tracked: true }));
        renderWithIntl(<PartnerRedirect partner="klook" to={KLOOK} placement="map_menu" />);

        expect(screen.getByRole('heading', { name: 'Taking you to Klook…' })).toBeInTheDocument();
        expect(api.post).toHaveBeenCalledWith(
            '/referrals/link',
            { partner: 'klook', url: KLOOK, placement: 'map_menu' },
            expect.objectContaining({ signal: expect.any(AbortSignal) }),
        );

        await advance(REDIRECT_DELAY_MS);
        expect(replace).toHaveBeenCalledWith(KLOOK_TRACKED);
    });

    it("opens nothing for a link that is not Klook's", async () => {
        renderWithIntl(<PartnerRedirect partner="klook" to="https://www.aviasales.com/search/MNL1201ICN2" />);

        expect(screen.getByRole('heading', { name: 'This link can\'t be opened.' })).toBeInTheDocument();
        await advance(TRACKED_LINK_TIMEOUT_MS * 2);
        expect(api.post).not.toHaveBeenCalled();
    });
});
```

The existing Aviasales test expects the body `{ partner: 'aviasales', url: LINK }` exactly. With no placement, the body must stay exactly that.

- [ ] **Step 2: Run the tests to see them fail**

Run: `npx vitest run src/features/referrals/__tests__/partner-redirect.test.tsx`
Expected: FAIL. The body has no `placement` (the component takes no such prop yet).

- [ ] **Step 3: `fetchReferralLink` for any partner**

In `src/features/referrals/api/referral-flights.api.ts`, add at the top under the existing imports:

```ts
import type { ReferralPartnerId, ReferralPlacement } from '../lib/partners';
```

and replace the `fetchReferralLink` comment and function with:

```ts
/**
 * The link a referral click goes to (POST /referrals/link): the partner's own link, made into one
 * of Travelpayouts' by api-v2, which is what counts the click on the Travelpayouts dashboard and
 * credits the booking. Asked by the "Taking you to …" page as it opens. `placement` says where on
 * our pages the link was clicked; it is left out of the body when unknown.
 */
export function fetchReferralLink(
    partner: ReferralPartnerId,
    url: string,
    { placement, signal }: { placement?: ReferralPlacement; signal?: AbortSignal } = {},
): Promise<ReferralLinkResponse> {
    const body = placement ? { partner, url, placement } : { partner, url };
    return http.post<ReferralLinkResponse>('/referrals/link', body, { signal });
}
```

- [ ] **Step 4: The redirect component**

In `src/features/referrals/components/partner-redirect.tsx`:

(a) Change the imports:

```tsx
import { ArrowRight } from 'lucide-react';
```

(was `import { ArrowRight, Plane } from 'lucide-react';`) and

```tsx
import { REFERRAL_PARTNERS, partnerLink, type ReferralPartnerId, type ReferralPlacement } from '../lib/partners';
```

(b) Replace the component's signature and first lines up to `const name = …` with:

```tsx
export function PartnerRedirect({ partner, to, placement }: {
    partner: ReferralPartnerId;
    to: string | null;
    /** Where on our pages the link was clicked, from the page's `from`. */
    placement?: ReferralPlacement;
}) {
    const t = useTranslations('flights.referrals.redirect');
    const link = partnerLink(partner, to);
    const name = REFERRAL_PARTNERS[partner].name;
    const PartnerIcon = REFERRAL_PARTNERS[partner].icon;
```

(c) Replace `const tracked = fetchReferralLink(partner, link, controller.signal)` with:

```tsx
        const tracked = fetchReferralLink(partner, link, { placement, signal: controller.signal })
```

(d) Change the effect's dependency list from `[link, partner]` to `[link, partner, placement]`.

(e) Replace the partner chip's icon line `<Plane aria-hidden className="size-4 text-blue-600 dark:text-blue-400" />` with:

```tsx
                        <PartnerIcon aria-hidden className="size-4 text-blue-600 dark:text-blue-400" />
```

(f) In the component's doc comment, change the first line to `"Taking you to Aviasales…" (or Klook…): the tab a referral link opens. It says whose site the booking` and leave the rest unchanged.

- [ ] **Step 5: The page reads `from`**

Replace `src/app/[locale]/go/[partner]/page.tsx` with:

```tsx
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { PartnerRedirect } from '@/features/referrals/components/partner-redirect';
import { REFERRAL_PARTNERS, isReferralPartner, isReferralPlacement } from '@/features/referrals/lib/partners';

type Params = Promise<{ locale: string; partner: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
    const { partner } = await params;
    if (!isReferralPartner(partner)) return { robots: { index: false, follow: false } };
    const t = await getTranslations('flights.referrals.redirect');
    return {
        title:  t('title', { partner: REFERRAL_PARTNERS[partner].name }),
        robots: { index: false, follow: false },
    };
}

/**
 * /go/aviasales?to=<the fare on aviasales.com> or /go/klook?to=<a Klook page>&from=map_menu — the
 * "Taking you to …" tab a referral link opens (features/referrals). `from` says where on our pages
 * it was clicked; anything but a known placement is dropped. Not a page anyone lands on from a
 * search engine.
 */
export default async function PartnerRedirectPage({ params, searchParams }: {
    params: Params;
    searchParams: Promise<{ to?: string | string[]; from?: string | string[] }>;
}) {
    const { locale, partner } = await params;
    if (!isReferralPartner(partner)) notFound();
    setRequestLocale(locale);
    const { to, from } = await searchParams;
    return (
        <PartnerRedirect
            partner={partner}
            to={typeof to === 'string' ? to : null}
            placement={isReferralPlacement(from) ? from : undefined}
        />
    );
}
```

- [ ] **Step 6: Run the tests and the type check**

Run: `npx vitest run src/features/referrals && npm run type-check`
Expected: PASS; `tsc` prints no errors.

- [ ] **Step 7: Commit**

```bash
git add src/features/referrals/api/referral-flights.api.ts src/features/referrals/components/partner-redirect.tsx "src/app/[locale]/go/[partner]/page.tsx" src/features/referrals/__tests__/partner-redirect.test.tsx
git commit -m "feat(referrals): the redirect page opens Klook and says where the link was clicked

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 5: app — Klook's offers for a search

**Repo:** app

**Files:**
- Create: `src/features/referrals/lib/klook.ts`
- Test: `src/features/referrals/__tests__/klook.test.ts`

- [ ] **Step 1: Write the failing tests**

Create `src/features/referrals/__tests__/klook.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { KLOOK_CITIES, klookOffers, klookSearchFrom, placeKey, type KlookCity, type KlookSearch } from '../lib/klook';

/**
 * The Klook links the hotel search's menu and section open. Every one lands on a real Klook page:
 * the city's own when Klook's id for it is known, Klook's general page for that kind of thing
 * otherwise.
 */

const SEOUL: KlookSearch = { city: 'Seoul', countryCode: 'KR', checkIn: '2027-01-12', checkOut: '2027-01-15', adults: 2, rooms: 1 };
const urls = (search: KlookSearch, cities?: ReadonlyMap<string, KlookCity>) =>
    Object.fromEntries(klookOffers(search, cities).map(o => [o.category, o.url]));

describe('klookOffers', () => {
    it('lists hotels, things to do and transport, in that order', () => {
        expect(klookOffers(SEOUL).map(o => o.category)).toEqual(['hotels', 'things_to_do', 'transport']);
    });

    it("opens Klook's hotel search for a listed city, with the stay, the rooms and the adults", () => {
        const url = new URL(urls({ ...SEOUL, adults: 3, rooms: 2 }).hotels);
        expect(url.origin + url.pathname).toBe('https://www.klook.com/hotels/searchresult/');
        expect(Object.fromEntries(url.searchParams)).toEqual({
            city_id: '13', stype: 'city', svalue: '13',
            check_in: '2027-01-12', check_out: '2027-01-15',
            room_num: '2', adult_num: '3', child_num: '0',
        });
    });

    it('searches things to do by the city name', () => {
        expect(urls({ ...SEOUL, city: 'Kuala Lumpur', countryCode: 'MY' }).things_to_do)
            .toBe('https://www.klook.com/search/result/?query=Kuala+Lumpur');
    });

    it("opens a checked city's own transport page", () => {
        expect(urls(SEOUL).transport).toBe('https://www.klook.com/destination/c13-seoul/4-transport/');
    });

    it('sends a listed city whose transport page is unchecked to airport transfers', () => {
        const cities = new Map<string, KlookCity>([['SEOUL', { id: 13, country: 'KR' }]]);
        expect(urls(SEOUL, cities).transport).toBe('https://www.klook.com/airport-transfers/');
    });

    it('matches a listed city when the search names no country', () => {
        expect(new URL(urls({ ...SEOUL, countryCode: null }).hotels).searchParams.get('city_id')).toBe('13');
    });

    it('matches a city however it is written', () => {
        expect(new URL(urls({ ...SEOUL, city: 'hong kong', countryCode: 'hk' }).hotels).searchParams.get('city_id')).toBe('2');
    });

    it("sends a namesake in another country to Klook's general pages, and still searches its name", () => {
        expect(urls({ ...SEOUL, countryCode: 'US' })).toEqual({
            hotels: 'https://www.klook.com/hotels/',
            things_to_do: 'https://www.klook.com/search/result/?query=Seoul',
            transport: 'https://www.klook.com/airport-transfers/',
        });
    });

    it("sends an unlisted city to Klook's general pages, and still searches its name", () => {
        expect(urls({ ...SEOUL, city: 'Lisbon', countryCode: 'PT' })).toEqual({
            hotels: 'https://www.klook.com/hotels/',
            things_to_do: 'https://www.klook.com/search/result/?query=Lisbon',
            transport: 'https://www.klook.com/airport-transfers/',
        });
    });

    it("opens Klook's hotel home page when a date is missing", () => {
        expect(urls({ ...SEOUL, checkOut: null }).hotels).toBe('https://www.klook.com/hotels/');
    });

    it('opens home pages for a search that names no city', () => {
        expect(urls({ ...SEOUL, city: null, countryCode: null })).toEqual({
            hotels: 'https://www.klook.com/hotels/',
            things_to_do: 'https://www.klook.com/',
            transport: 'https://www.klook.com/airport-transfers/',
        });
    });
});

describe('KLOOK_CITIES', () => {
    it("holds the old list's cities, Cebu and Davao under two names each", () => {
        expect(KLOOK_CITIES.size).toBe(21);
        expect(KLOOK_CITIES.get('CEBU_CITY')).toEqual(KLOOK_CITIES.get('CEBU'));
        expect(KLOOK_CITIES.get('DAVAO_CITY')).toEqual(KLOOK_CITIES.get('DAVAO'));
    });
});

describe('placeKey', () => {
    it.each([
        ['Kuala Lumpur', 'KUALA_LUMPUR'],
        ['São Paulo', 'SAO_PAULO'],
        ['  cebu city ', 'CEBU_CITY'],
        ['Hong-Kong', 'HONG_KONG'],
    ])('%s → %s', (name, key) => {
        expect(placeKey(name)).toBe(key);
    });
});

describe('klookSearchFrom', () => {
    const PAGE = {
        destination: 'Seoul, South Korea', canonicalCity: '', countryCode: 'kr',
        checkIn: '2027-01-12', checkOut: '2027-01-15', adults: '2', rooms: '1',
    };

    it("takes the city from the destination's first part", () => {
        expect(klookSearchFrom(PAGE)).toEqual({
            city: 'Seoul', countryCode: 'KR', checkIn: '2027-01-12', checkOut: '2027-01-15', adults: 2, rooms: 1,
        });
    });

    it('prefers the canonical city', () => {
        expect(klookSearchFrom({ ...PAGE, destination: 'Myeongdong', canonicalCity: 'Seoul' }).city).toBe('Seoul');
    });

    it('has no city and no country for a map area', () => {
        expect(klookSearchFrom({ ...PAGE, destination: '', countryCode: '' })).toMatchObject({ city: null, countryCode: null });
    });

    it("reads counts that are not whole numbers above zero as the page's defaults", () => {
        expect(klookSearchFrom({ ...PAGE, adults: 'x', rooms: '0' })).toMatchObject({ adults: 2, rooms: 1 });
    });
});
```

- [ ] **Step 2: Run the tests to see them fail**

Run: `npx vitest run src/features/referrals/__tests__/klook.test.ts`
Expected: FAIL with "Failed to resolve import ../lib/klook".

- [ ] **Step 3: Create `src/features/referrals/lib/klook.ts`:**

```ts
/**
 * Klook's offers for a hotel search: its hotels, its tours and things to do, and its transport, for
 * the city being searched (CONTEXT.md, "Recommended Referrals"). Klook gives no prices, so each
 * offer is a link to a Klook page. The map bar's Klook menu and the list view's section both draw
 * from `klookOffers`, so they never disagree.
 *
 * These are Klook's plain links. A click opens our `/go/klook` page, which has api-v2 turn the link
 * into a Travelpayouts one: a plain Klook link carries nothing of ours, and a booking made through
 * it is not credited.
 *
 * No language in any path: Klook sends each visitor to their own country's site.
 */

const KLOOK = 'https://www.klook.com';

export type KlookCategory = 'hotels' | 'things_to_do' | 'transport';

/** The search, as the hotel search page holds it. */
export interface KlookSearch {
    /** The city searched, as the page names it; null for a map area. */
    city: string | null;
    countryCode: string | null;
    /** YYYY-MM-DD. */
    checkIn: string | null;
    checkOut: string | null;
    adults: number;
    rooms: number;
}

export interface KlookOffer {
    category: KlookCategory;
    /** The plain Klook link. */
    url: string;
}

export interface KlookCity {
    /** Klook's own id for the city. */
    id: number;
    /** The country it is in, so a namesake elsewhere is not sent to it. */
    country: string;
    /**
     * Klook's path for the city's own pages (`c13-seoul`). Set only once
     * https://www.klook.com/destination/<this>/4-transport/ has been opened and seen to be that
     * city's transport page; without it, transport opens Klook's airport transfers.
     */
    destination?: string;
}

/**
 * Klook's city ids, by `placeKey` of the city's name. Klook names a place by its own id and
 * publishes no list. To add a city, search "<city> hotels klook" and take the number from the
 * page's address: klook.com/hotels/city/13-seoul-hotels/ and klook.com/destination/c13-seoul/ both
 * say 13. The same for every visitor, and no secret. Ported from api-v2's
 * src/lib/recommendations/klookCities.ts (removed in 2026-12; in git at b1bf341).
 */
export const KLOOK_CITIES: ReadonlyMap<string, KlookCity> = new Map(Object.entries({
    MANILA:          { id: 96,     country: 'PH' },
    MAKATI:          { id: 10908,  country: 'PH' },
    CEBU:            { id: 97,     country: 'PH' },
    CEBU_CITY:       { id: 97,     country: 'PH' },
    BORACAY:         { id: 701053, country: 'PH' },
    DAVAO:           { id: 331,    country: 'PH' },
    DAVAO_CITY:      { id: 331,    country: 'PH' },
    PUERTO_PRINCESA: { id: 88695,  country: 'PH' },
    BAGUIO:          { id: 365498, country: 'PH' },
    SEOUL:           { id: 13,     country: 'KR', destination: 'c13-seoul' },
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

/** 'Kuala Lumpur' → 'KUALA_LUMPUR', 'São Paulo' → 'SAO_PAULO': a city as the list keys it. */
export function placeKey(name: string): string {
    return name.normalize('NFD').replace(/\p{M}/gu, '')   // the accents NFD splits off
        .toUpperCase()
        .replace(/[^A-Z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '');
}

function cityOf(search: KlookSearch, cities: ReadonlyMap<string, KlookCity>): KlookCity | null {
    if (!search.city) return null;
    const known = cities.get(placeKey(search.city));
    if (!known) return null;
    if (search.countryCode && search.countryCode.toUpperCase() !== known.country) return null;
    return known;
}

function hotelsUrl(city: KlookCity | null, search: KlookSearch): string {
    if (!city || !search.checkIn || !search.checkOut) return `${KLOOK}/hotels/`;
    const url = new URL(`${KLOOK}/hotels/searchresult/`);
    url.searchParams.set('city_id', String(city.id));
    url.searchParams.set('stype', 'city');
    url.searchParams.set('svalue', String(city.id));
    url.searchParams.set('check_in', search.checkIn);
    url.searchParams.set('check_out', search.checkOut);
    url.searchParams.set('room_num', String(search.rooms));
    url.searchParams.set('adult_num', String(search.adults));
    // Klook asks for each child's age, which the search does not carry.
    url.searchParams.set('child_num', '0');
    return url.toString();
}

/** Klook's own search, by the city's name: it works for any city, listed or not (checked 2026-12-11). */
function thingsToDoUrl(search: KlookSearch): string {
    if (!search.city) return `${KLOOK}/`;
    const url = new URL(`${KLOOK}/search/result/`);
    url.searchParams.set('query', search.city);
    return url.toString();
}

/** A city's transport page carries its airport transfers, rail and car rentals (Seoul's, checked 2026-12-16). */
function transportUrl(city: KlookCity | null): string {
    return city?.destination ? `${KLOOK}/destination/${city.destination}/4-transport/` : `${KLOOK}/airport-transfers/`;
}

/** Klook's three offers for the search: hotels, then things to do, then transport. */
export function klookOffers(search: KlookSearch, cities: ReadonlyMap<string, KlookCity> = KLOOK_CITIES): KlookOffer[] {
    const city = cityOf(search, cities);
    return [
        { category: 'hotels',       url: hotelsUrl(city, search) },
        { category: 'things_to_do', url: thingsToDoUrl(search) },
        { category: 'transport',    url: transportUrl(city) },
    ];
}

/**
 * The hotel search page's own values (its URL's, with the stay it resolved) as a Klook search. The
 * city is the canonical city when the picker gave one, else the destination up to its first comma.
 * Counts that are not whole numbers above zero are the page's own defaults: 2 adults, 1 room.
 */
export function klookSearchFrom(page: {
    destination: string;
    canonicalCity: string;
    countryCode: string;
    checkIn: string | null;
    checkOut: string | null;
    adults: string;
    rooms: string;
}): KlookSearch {
    const city = page.canonicalCity.trim() || page.destination.split(',')[0].trim();
    const count = (raw: string, fallback: number) => {
        const n = Number.parseInt(raw, 10);
        return Number.isFinite(n) && n >= 1 ? n : fallback;
    };
    return {
        city:        city || null,
        countryCode: page.countryCode.trim().toUpperCase() || null,
        checkIn:     page.checkIn || null,
        checkOut:    page.checkOut || null,
        adults:      count(page.adults, 2),
        rooms:       count(page.rooms, 1),
    };
}
```

- [ ] **Step 4: Run the tests to see them pass**

Run: `npx vitest run src/features/referrals/__tests__/klook.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/features/referrals/lib/klook.ts src/features/referrals/__tests__/klook.test.ts
git commit -m "feat(referrals): Klook's hotels, things to do and transport links for a search

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 6: app — the copy, in four languages

**Repo:** app

**Files:**
- Modify: `src/locales/en.json`, `src/locales/ko.json`, `src/locales/ja.json`, `src/locales/zh.json`
- Modify: `src/locales/NEEDS_NATIVE_REVIEW.md`
- Test: `src/locales/__tests__/hotel-referrals-keys.test.ts`

The partner's name is a `{partner}` placeholder, as the flight strings have it. The components pass `REFERRAL_PARTNERS.klook.name`.

- [ ] **Step 1: Write the failing test**

Create `src/locales/__tests__/hotel-referrals-keys.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { createTranslator } from 'next-intl';
import en from '../en.json';
import ko from '../ko.json';
import ja from '../ja.json';
import zh from '../zh.json';

/**
 * The Klook menu on the hotel map and the "Recommended Referrals" section under the hotel list, in
 * every language the storefront serves. A missing key falls back to English mid-page; a translation
 * that drops `{partner}` names no one, where the point is to say whose site the booking is on.
 * Wording not yet checked by a speaker is listed in NEEDS_NATIVE_REVIEW.md.
 */

type Messages = Record<string, unknown>;
const LANGS: Array<[string, Messages]> = [['en', en], ['ko', ko], ['ja', ja], ['zh', zh]];

const read = (messages: Messages, path: string): unknown =>
    path.split('.').reduce<unknown>(
        (node, key) => (node && typeof node === 'object' ? (node as Record<string, unknown>)[key] : undefined),
        messages,
    );

/** Every key the menu and the section ask for, but the stay line, with its placeholders. */
const USED: Record<string, string[]> = {
    'hotels.referrals.menuLabel': ['partner'],
    'hotels.referrals.menuTitle': ['city', 'partner'],
    'hotels.referrals.menuTitleNoCity': ['partner'],
    'hotels.referrals.sectionTitle': [],
    'hotels.referrals.hotels': [],
    'hotels.referrals.thingsToDo': [],
    'hotels.referrals.transport': [],
    'hotels.referrals.disclaimer': ['partner'],
};

const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort();

describe.each(LANGS)('the hotel referral strings in %s', (locale, messages) => {
    it.each(Object.entries(USED))('has %s, with its placeholders', (key, wanted) => {
        const text = read(messages, key);
        expect(typeof text, key).toBe('string');
        expect((text as string).trim(), key).not.toBe('');
        expect(placeholders(text as string), key).toEqual([...wanted].sort());
    });

    it('says the stay with its dates and how many guests', () => {
        const t = createTranslator({ locale, messages: messages as typeof en, namespace: 'hotels.referrals' });
        const said = t('stay', { dates: 'DATES', count: 3 });
        expect(said).toContain('DATES');
        expect(said).toContain('3');
    });
});

describe('the hotel referral strings in English', () => {
    it('count one guest and several', () => {
        const t = createTranslator({ locale: 'en', messages: en, namespace: 'hotels.referrals' });
        expect(t('stay', { dates: 'Jan 12 – 15', count: 1 })).toBe('Jan 12 – 15 · 1 guest');
        expect(t('stay', { dates: 'Jan 12 – 15', count: 2 })).toBe('Jan 12 – 15 · 2 guests');
        expect(t('menuTitle', { city: 'Seoul', partner: 'Klook' })).toBe('Seoul on Klook');
    });
});
```

- [ ] **Step 2: Run the test to see it fail**

Run: `npx vitest run src/locales/__tests__/hotel-referrals-keys.test.ts`
Expected: FAIL. `hotels.referrals.*` is undefined.

- [ ] **Step 3: Add the strings**

In each locale file, inside the top-level `"hotels": { … }` object, after its last entry (`"rooms": { … }`), add a comma and the block below. Keep the file's existing indentation.

`src/locales/en.json`:

```json
"referrals": {
    "menuLabel": "Offers on {partner}",
    "menuTitle": "{city} on {partner}",
    "menuTitleNoCity": "Explore on {partner}",
    "sectionTitle": "Recommended Referrals",
    "hotels": "Hotels",
    "thingsToDo": "Tours & things to do",
    "transport": "Transport & airport transfers",
    "stay": "{dates} · {count, plural, one {# guest} other {# guests}}",
    "disclaimer": "Booked and paid on {partner}. Prices are confirmed there."
}
```

`src/locales/ko.json`:

```json
"referrals": {
    "menuLabel": "{partner} 상품 보기",
    "menuTitle": "{partner}에서 보는 {city}",
    "menuTitleNoCity": "{partner}에서 둘러보기",
    "sectionTitle": "추천 제휴 상품",
    "hotels": "호텔",
    "thingsToDo": "투어 & 액티비티",
    "transport": "교통 & 공항 이동",
    "stay": "{dates} · 투숙객 {count}명",
    "disclaimer": "예약과 결제는 {partner}에서 진행되며, 요금은 해당 사이트에서 확정됩니다."
}
```

`src/locales/ja.json`:

```json
"referrals": {
    "menuLabel": "{partner}のおすすめを見る",
    "menuTitle": "{partner}で見る{city}",
    "menuTitleNoCity": "{partner}で探す",
    "sectionTitle": "おすすめの提携サービス",
    "hotels": "ホテル",
    "thingsToDo": "ツアー・アクティビティ",
    "transport": "交通・空港送迎",
    "stay": "{dates}・{count}名",
    "disclaimer": "ご予約とお支払いは{partner}で行います。料金はそちらで確定します。"
}
```

`src/locales/zh.json`:

```json
"referrals": {
    "menuLabel": "查看 {partner} 优惠",
    "menuTitle": "在 {partner} 探索{city}",
    "menuTitleNoCity": "在 {partner} 探索",
    "sectionTitle": "推荐合作服务",
    "hotels": "酒店",
    "thingsToDo": "旅游和活动",
    "transport": "交通和机场接送",
    "stay": "{dates} · {count} 位客人",
    "disclaimer": "在 {partner} 完成预订和付款，价格以该网站确认为准。"
}
```

- [ ] **Step 4: List the new translations for review**

In `src/locales/NEEDS_NATIVE_REVIEW.md`, insert this section directly before the line `## Booking emails and PDF receipts (api-v2)`:

```markdown
## Recommended Referrals — hotel search (Klook)

The Klook menu on the hotel map's top bar and the section under the hotel list (2026-12-16). Written
by Claude. The disclaimer is what tells a reader the booking happens on Klook: review it first.

| Key | English | 한국어 | 日本語 | 中文 |
|-----|---------|--------|--------|------|
| `hotels.referrals.menuLabel` | Offers on {partner} | {partner} 상품 보기 | {partner}のおすすめを見る | 查看 {partner} 优惠 |
| `hotels.referrals.menuTitle` | {city} on {partner} | {partner}에서 보는 {city} | {partner}で見る{city} | 在 {partner} 探索{city} |
| `hotels.referrals.menuTitleNoCity` | Explore on {partner} | {partner}에서 둘러보기 | {partner}で探す | 在 {partner} 探索 |
| `hotels.referrals.sectionTitle` | Recommended Referrals | 추천 제휴 상품 | おすすめの提携サービス | 推荐合作服务 |
| `hotels.referrals.hotels` | Hotels | 호텔 | ホテル | 酒店 |
| `hotels.referrals.thingsToDo` | Tours & things to do | 투어 & 액티비티 | ツアー・アクティビティ | 旅游和活动 |
| `hotels.referrals.transport` | Transport & airport transfers | 교통 & 공항 이동 | 交通・空港送迎 | 交通和机场接送 |
| `hotels.referrals.stay` | {dates} · {count} guest(s) | {dates} · 투숙객 {count}명 | {dates}・{count}名 | {dates} · {count} 位客人 |
| `hotels.referrals.disclaimer` | Booked and paid on {partner}. Prices are confirmed there. | 예약과 결제는 {partner}에서 진행되며, 요금은 해당 사이트에서 확정됩니다. | ご予約とお支払いは{partner}で行います。料金はそちらで確定します。 | 在 {partner} 完成预订和付款，价格以该网站确认为准。 |

```

- [ ] **Step 5: Run the locale tests**

Run: `npx vitest run src/locales`
Expected: PASS, the new file and every existing locale test.

- [ ] **Step 6: Commit**

```bash
git add src/locales/en.json src/locales/ko.json src/locales/ja.json src/locales/zh.json src/locales/NEEDS_NATIVE_REVIEW.md src/locales/__tests__/hotel-referrals-keys.test.ts
git commit -m "feat(referrals): copy for Klook on the hotel search, in four languages

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 7: app — the two analytics events

**Repo:** app

**Files:**
- Modify: `src/features/referrals/lib/analytics.ts`
- Test: `src/features/referrals/__tests__/analytics.test.ts`

- [ ] **Step 1: Write the failing test**

Create `src/features/referrals/__tests__/analytics.test.ts`:

```ts
import { describe, it, expect, beforeEach } from 'vitest';
import { trackReferralLinkClicked, trackReferralMenuOpened } from '../lib/analytics';

/** The Klook menu and links report to the tag manager through `window.dataLayer`. */

beforeEach(() => { window.dataLayer = []; });

describe('the Klook events', () => {
    it('push the menu opening, with the city', () => {
        trackReferralMenuOpened({ partner: 'klook', city: 'Seoul' });
        expect(window.dataLayer).toEqual([{ event: 'referral_menu_opened', referral_partner: 'klook', city: 'Seoul' }]);
    });

    it('push a link click, leaving out what is not known', () => {
        trackReferralLinkClicked({
            partner: 'klook', category: 'hotels', placement: 'map_menu', city: null, checkIn: '2027-01-12', checkOut: null,
        });
        expect(window.dataLayer).toEqual([{
            event: 'referral_link_clicked', referral_partner: 'klook', category: 'hotels', placement: 'map_menu', check_in: '2027-01-12',
        }]);
    });
});
```

- [ ] **Step 2: Run it to see it fail**

Run: `npx vitest run src/features/referrals/__tests__/analytics.test.ts`
Expected: FAIL. `trackReferralMenuOpened` is not exported.

- [ ] **Step 3: Add the events**

In `src/features/referrals/lib/analytics.ts`:

(a) Replace the top comment and the `ReferralEventName` type with:

```ts
/**
 * The referral events, pushed to `window.dataLayer` for whatever tag manager the site loads (Google
 * Tag Manager reads it as is). With none loaded the array fills and is dropped with the page. The
 * flight search's own (Duffel) offers and our own hotels send none of these.
 *
 *   referral_section_shown  the flight "Recommended Referrals" section came into view with offers
 *                           in it, once per search
 *   referral_clicked        "Book on …" on one of its offers
 *   referral_menu_opened    the Klook menu on the hotel map's top bar was opened
 *   referral_link_clicked   one of Klook's links was clicked, in that menu or in the section under
 *                           the hotel list
 */
export type ReferralEventName = 'referral_section_shown' | 'referral_clicked' | 'referral_menu_opened' | 'referral_link_clicked';
```

(b) Add these types after `ReferralClicked`:

```ts
/** The Klook menu opened: the city it was opened for (none for a map area). */
export interface ReferralMenuOpened {
    partner: string;
    city: string | null;
}

/** A Klook link clicked: which kind of thing, where on the page, and the search it was for. */
export interface ReferralLinkClicked {
    partner: string;
    category: string;
    placement: string;
    city: string | null;
    checkIn: string | null;
    checkOut: string | null;
}
```

(c) Add these functions after `trackReferralClicked`:

```ts
export function trackReferralMenuOpened(e: ReferralMenuOpened): void {
    push('referral_menu_opened', { referral_partner: e.partner, city: e.city ?? undefined });
}

export function trackReferralLinkClicked(e: ReferralLinkClicked): void {
    push('referral_link_clicked', {
        referral_partner: e.partner,
        category: e.category,
        placement: e.placement,
        city: e.city ?? undefined,
        check_in: e.checkIn ?? undefined,
        check_out: e.checkOut ?? undefined,
    });
}
```

- [ ] **Step 4: Run it to see it pass**

Run: `npx vitest run src/features/referrals/__tests__/analytics.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/features/referrals/lib/analytics.ts src/features/referrals/__tests__/analytics.test.ts
git commit -m "feat(referrals): analytics for the Klook menu and links

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 8: app — the items the menu and the section draw

**Repo:** app

**Files:**
- Create: `src/features/referrals/components/klook-items.ts`
- Test: `src/features/referrals/__tests__/klook-items.test.tsx`

- [ ] **Step 1: Write the failing test**

Create `src/features/referrals/__tests__/klook-items.test.tsx`:

```tsx
import React from 'react';
import { describe, it, expect, beforeEach } from 'vitest';
import { renderWithIntl } from '@/shared/testing/renderWithIntl';
import { stayDates, useKlookItems, type KlookItem } from '../components/klook-items';
import type { KlookSearch } from '../lib/klook';

const SEOUL: KlookSearch = { city: 'Seoul', countryCode: 'KR', checkIn: '2027-01-12', checkOut: '2027-01-15', adults: 2, rooms: 1 };

/** Renders the hook and hands back what it returned. */
function itemsFor(search: KlookSearch, placement: 'map_menu' | 'list_section'): KlookItem[] {
    let items: KlookItem[] = [];
    function Probe() {
        items = useKlookItems(search, placement);
        return null;
    }
    renderWithIntl(<Probe />);
    return items;
}

beforeEach(() => { window.dataLayer = []; });

describe('stayDates', () => {
    it('says the stay in the page language', () => {
        const said = stayDates('2027-01-12', '2027-01-15', 'en');
        expect(said).toMatch(/Jan/);
        expect(said).toMatch(/12/);
        expect(said).toMatch(/15/);
    });

    it('says nothing without both dates, or with one that is not a date', () => {
        expect(stayDates(null, '2027-01-15', 'en')).toBeNull();
        expect(stayDates('2027-01-12', null, 'en')).toBeNull();
        expect(stayDates('soon', '2027-01-15', 'en')).toBeNull();
    });
});

describe('useKlookItems', () => {
    it('labels the three offers, with the stay under Hotels only', () => {
        const items = itemsFor(SEOUL, 'map_menu');
        expect(items.map(i => i.label)).toEqual(['Hotels', 'Tours & things to do', 'Transport & airport transfers']);
        expect(items[0].detail).toMatch(/2 guests$/);
        expect(items[1].detail).toBeNull();
        expect(items[2].detail).toBeNull();
    });

    it("sends each through our redirect page, saying where it was clicked", () => {
        for (const item of itemsFor(SEOUL, 'list_section')) {
            const url = new URL(item.href, 'https://cheapestgo.com');
            expect(url.pathname).toBe('/go/klook');
            expect(url.searchParams.get('from')).toBe('list_section');
            expect(url.searchParams.get('to')).toMatch(/^https:\/\/www\.klook\.com\//);
        }
    });

    it('reports a click with its category and placement', () => {
        itemsFor(SEOUL, 'map_menu')[2].onClick();
        expect(window.dataLayer).toEqual([{
            event: 'referral_link_clicked', referral_partner: 'klook', category: 'transport', placement: 'map_menu',
            city: 'Seoul', check_in: '2027-01-12', check_out: '2027-01-15',
        }]);
    });
});
```

- [ ] **Step 2: Run it to see it fail**

Run: `npx vitest run src/features/referrals/__tests__/klook-items.test.tsx`
Expected: FAIL with "Failed to resolve import ../components/klook-items".

- [ ] **Step 3: Create `src/features/referrals/components/klook-items.ts`:**

```ts
'use client';

import { useLocale, useTranslations } from 'next-intl';
import type { Locale } from '@/i18n/routing';
import { trackReferralLinkClicked } from '../lib/analytics';
import { klookOffers, type KlookCategory, type KlookSearch } from '../lib/klook';
import { REFERRAL_PARTNERS, partnerRedirectHref, type ReferralPlacement } from '../lib/partners';

/** One of Klook's offers as the menu and the section draw it. */
export interface KlookItem {
    category: KlookCategory;
    label: string;
    /** The stay ("Jan 12 – 15 · 2 guests"), under Hotels only. */
    detail: string | null;
    /** Our "Taking you to Klook…" page for the offer, saying where it was clicked. */
    href: string;
    /** Reports the click; the link itself does the going. */
    onClick: () => void;
}

const LABEL = { hotels: 'hotels', things_to_do: 'thingsToDo', transport: 'transport' } as const;

/** The stay's dates as a short range in the page language, or null without two real dates. */
export function stayDates(checkIn: string | null, checkOut: string | null, locale: string): string | null {
    if (!checkIn || !checkOut) return null;
    const from = new Date(`${checkIn}T00:00:00Z`);
    const to = new Date(`${checkOut}T00:00:00Z`);
    if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) return null;
    return new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric', timeZone: 'UTC' }).formatRange(from, to);
}

/**
 * Klook's three offers for the search, labelled in the page language. The menu (`map_menu`) and
 * the section (`list_section`) both draw these, so the two never disagree. The guest count is the
 * adults: the Klook link carries no children (klook.ts).
 */
export function useKlookItems(search: KlookSearch, placement: ReferralPlacement): KlookItem[] {
    const t = useTranslations('hotels.referrals');
    const locale = useLocale() as Locale;
    const dates = stayDates(search.checkIn, search.checkOut, locale);
    const partner = REFERRAL_PARTNERS.klook.name.toLowerCase();
    return klookOffers(search).map(offer => ({
        category: offer.category,
        label: t(LABEL[offer.category]),
        detail: offer.category === 'hotels' && dates ? t('stay', { dates, count: search.adults }) : null,
        href: partnerRedirectHref('klook', offer.url, locale, placement),
        onClick: () => trackReferralLinkClicked({
            partner,
            category: offer.category,
            placement,
            city: search.city,
            checkIn: search.checkIn,
            checkOut: search.checkOut,
        }),
    }));
}
```

- [ ] **Step 4: Run it to see it pass**

Run: `npx vitest run src/features/referrals/__tests__/klook-items.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/features/referrals/components/klook-items.ts src/features/referrals/__tests__/klook-items.test.tsx
git commit -m "feat(referrals): Klook's offers as labelled links, shared by the menu and the section

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 9: app — the Klook menu

**Repo:** app

**Files:**
- Modify: `src/features/search/components/search-chrome.ts` (add `barStyles`)
- Modify: `src/features/search/components/search-top-bar.tsx:14` and `:243-257` (`barStyles` moves out, re-exported)
- Create: `src/features/referrals/components/klook-menu.tsx`
- Test: `src/features/referrals/__tests__/klook-menu.test.tsx`

`barStyles` moves to `search-chrome.ts`. The menu can then take the bar's tokens without importing `search-top-bar.tsx`, which will import the menu (Task 11). `search-top-bar.tsx` re-exports it, so `flight-search-top-bar.tsx` and anything else importing it from there keep working.

- [ ] **Step 1: Move `barStyles`**

In `src/features/search/components/search-chrome.ts`, add after the `export const ACCENT = BRAND.gradient;` line:

```ts

/**
 * The palette, plus the two looks a bar control takes: at rest, and the inverted chip a toggle
 * takes while it is on. Here rather than in search-top-bar.tsx so a control the bar draws from
 * another feature (the Klook menu, features/referrals) takes the same tokens without importing
 * the bar that imports it. The bar re-exports it for the flight results bar.
 */
export function barStyles(tone: 'light' | 'dark') {
    const chrome = sortPalette(tone);
    const rest = { background: chrome.surface, border: `1px solid ${chrome.border}`, color: chrome.text };
    // "On" is the brand gradient, the same as a selected sort or a card's price chip.
    const lit  = { background: ACCENT, border: '1px solid transparent', color: '#FFFFFF' };
    return { chrome, rest, lit };
}
```

In `src/features/search/components/search-top-bar.tsx`:
- change line 14 `import { ACCENT, ICON_BTN, sortPalette } from './search-chrome';` to:

```tsx
import { ACCENT, ICON_BTN, barStyles } from './search-chrome';
```

- replace the `barStyles` doc comment and function (the block under `// ─── Parts shared with the flight results bar ───`, from `/**` through the function's closing `}`) with:

```tsx
/**
 * The palette and the two looks a bar control takes (search-chrome.ts), exported from here with
 * the controls below so the flight results bar (`flight-search-top-bar.tsx`) draws from the same
 * tokens rather than a copy of them.
 */
export { barStyles };
```

Run: `npx vitest run src/features/search && npm run type-check`
Expected: PASS; no type errors. Nothing has changed in behaviour.

- [ ] **Step 2: Write the failing test**

Create `src/features/referrals/__tests__/klook-menu.test.tsx`:

```tsx
import React from 'react';
import { describe, it, expect, beforeEach } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { renderWithIntl } from '@/shared/testing/renderWithIntl';
import { KlookMenu } from '../components/klook-menu';
import type { KlookSearch } from '../lib/klook';

/**
 * The Klook menu on the hotel map's top bar: closed until pressed, then Klook's three offers for
 * the city, each through our "Taking you to Klook…" page in a new tab.
 */

const SEOUL: KlookSearch = { city: 'Seoul', countryCode: 'KR', checkIn: '2027-01-12', checkOut: '2027-01-15', adults: 2, rooms: 1 };

const open = () => {
    const button = screen.getByRole('button', { name: 'Offers on Klook' });
    fireEvent.click(button);
    return button;
};

beforeEach(() => { window.dataLayer = []; });

describe('the Klook menu', () => {
    it("is closed until pressed, then lists Klook's three offers for the city", () => {
        renderWithIntl(<KlookMenu search={SEOUL} tone="dark" />);
        const button = screen.getByRole('button', { name: 'Offers on Klook' });
        expect(button).toHaveAttribute('aria-expanded', 'false');
        expect(screen.queryByText('Seoul on Klook')).not.toBeInTheDocument();

        fireEvent.click(button);

        expect(button).toHaveAttribute('aria-expanded', 'true');
        expect(screen.getByText('Seoul on Klook')).toBeInTheDocument();
        expect(screen.getAllByRole('link').map(l => l.textContent)).toEqual([
            expect.stringContaining('Hotels'),
            expect.stringContaining('Tours & things to do'),
            expect.stringContaining('Transport & airport transfers'),
        ]);
        expect(screen.getByText(/2 guests/)).toBeInTheDocument();
        expect(screen.getByText('Booked and paid on Klook. Prices are confirmed there.')).toBeInTheDocument();
    });

    it('sends each offer through our redirect page, from the map menu, in a new tab', () => {
        renderWithIntl(<KlookMenu search={SEOUL} tone="dark" />);
        open();
        for (const link of screen.getAllByRole('link')) {
            const url = new URL(link.getAttribute('href')!, 'https://cheapestgo.com');
            expect(url.pathname).toBe('/go/klook');
            expect(url.searchParams.get('from')).toBe('map_menu');
            expect(url.searchParams.get('to')).toMatch(/^https:\/\/www\.klook\.com\//);
            expect(link).toHaveAttribute('target', '_blank');
            expect(link).toHaveAttribute('rel', 'sponsored noopener');
        }
    });

    it('reports its opening', () => {
        renderWithIntl(<KlookMenu search={SEOUL} tone="dark" />);
        open();
        expect(window.dataLayer).toEqual([{ event: 'referral_menu_opened', referral_partner: 'klook', city: 'Seoul' }]);
    });

    it('closes on Esc, handing focus back to its button', async () => {
        renderWithIntl(<KlookMenu search={SEOUL} tone="dark" />);
        const button = open();

        fireEvent.keyDown(document, { key: 'Escape' });

        expect(button).toHaveAttribute('aria-expanded', 'false');
        expect(button).toHaveFocus();
        await waitFor(() => expect(screen.queryByText('Seoul on Klook')).not.toBeInTheDocument());
    });

    it('closes on a press outside it', async () => {
        renderWithIntl(<KlookMenu search={SEOUL} tone="dark" />);
        const button = open();

        fireEvent.mouseDown(document.body);

        expect(button).toHaveAttribute('aria-expanded', 'false');
        await waitFor(() => expect(screen.queryByText('Seoul on Klook')).not.toBeInTheDocument());
    });

    it('closes when an offer is chosen, and reports which', () => {
        renderWithIntl(<KlookMenu search={SEOUL} tone="dark" />);
        const button = open();

        fireEvent.click(screen.getByRole('link', { name: /Tours & things to do/ }));

        expect(button).toHaveAttribute('aria-expanded', 'false');
        expect(window.dataLayer).toContainEqual({
            event: 'referral_link_clicked', referral_partner: 'klook', category: 'things_to_do', placement: 'map_menu',
            city: 'Seoul', check_in: '2027-01-12', check_out: '2027-01-15',
        });
    });

    it('names no city for a map area', () => {
        renderWithIntl(<KlookMenu search={{ ...SEOUL, city: null, countryCode: null }} tone="light" />);
        open();
        expect(screen.getByText('Explore on Klook')).toBeInTheDocument();
    });
});
```

- [ ] **Step 3: Run it to see it fail**

Run: `npx vitest run src/features/referrals/__tests__/klook-menu.test.tsx`
Expected: FAIL with "Failed to resolve import ../components/klook-menu".

- [ ] **Step 4: Create `src/features/referrals/components/klook-menu.tsx`:**

```tsx
'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import { barStyles } from '@/features/search/components/search-chrome';
import { trackReferralMenuOpened } from '../lib/analytics';
import type { KlookSearch } from '../lib/klook';
import { REFERRAL_PARTNERS } from '../lib/partners';
import { useKlookItems } from './klook-items';

/**
 * Klook's offers for the city on the map: a button on the map's top bar (search-top-bar.tsx, the
 * `klook` prop) and the panel it opens, hanging under it as the filters panel does.
 *
 * A circle on a phone, as its neighbours are; from `md` a pill naming Klook. The panel is a
 * disclosure, not an ARIA menu: a list of ordinary links, each opening our "Taking you to Klook…"
 * page in a new tab. It closes on a press outside it, on Esc (handing focus back to the button) and
 * when a link is chosen. It draws in the bar's palette, not the app theme: over the map the bar is
 * the theme inverted (`uiTone` in the search page).
 */
export function KlookMenu({ search, tone }: { search: KlookSearch; tone: 'light' | 'dark' }) {
    const t = useTranslations('hotels.referrals');
    const tAll = useTranslations();
    const { chrome, rest, lit } = barStyles(tone);
    const items = useKlookItems(search, 'map_menu');
    const partner = REFERRAL_PARTNERS.klook.name;
    const PartnerIcon = REFERRAL_PARTNERS.klook.icon;

    const [open, setOpen] = useState(false);
    const panelId = useId();
    const rootRef = useRef<HTMLDivElement>(null);
    const buttonRef = useRef<HTMLButtonElement>(null);

    useEffect(() => {
        if (!open) return;
        const onPress = (e: MouseEvent) => {
            if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
        };
        const onKey = (e: KeyboardEvent) => {
            if (e.key !== 'Escape') return;
            setOpen(false);
            buttonRef.current?.focus();
        };
        document.addEventListener('mousedown', onPress);
        document.addEventListener('keydown', onKey);
        return () => {
            document.removeEventListener('mousedown', onPress);
            document.removeEventListener('keydown', onKey);
        };
    }, [open]);

    const toggle = () => {
        if (!open) trackReferralMenuOpened({ partner: partner.toLowerCase(), city: search.city });
        setOpen(v => !v);
    };

    return (
        <div ref={rootRef} className="relative shrink-0">
            <button
                ref={buttonRef}
                type="button"
                onClick={toggle}
                aria-expanded={open}
                aria-controls={open ? panelId : undefined}
                aria-label={t('menuLabel', { partner })}
                title={t('menuLabel', { partner })}
                className="flex h-9 w-9 shrink-0 items-center justify-center gap-1.5 rounded-full cursor-pointer transition-opacity hover:opacity-80 md:h-10 md:w-auto md:px-4"
                style={{ ...(open ? lit : rest), fontSize: 13, fontWeight: 600 }}>
                <PartnerIcon size={16} aria-hidden className="md:size-[15px]" />
                <span className="hidden md:inline">{partner}</span>
                <ChevronDown size={14} aria-hidden className={cn('hidden transition-transform md:inline', open && 'rotate-180')} />
            </button>

            <AnimatePresence>
                {open && (
                    <motion.div
                        id={panelId}
                        initial={{ opacity: 0, y: -10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -10 }}
                        transition={{ duration: 0.18, ease: [0.32, 0.72, 0, 1] }}
                        className="absolute left-0 top-[calc(100%+8px)] z-[1001] w-[min(300px,calc(100vw-32px))] overflow-hidden rounded-2xl"
                        style={{ background: chrome.menu, border: `1px solid ${chrome.border}`, boxShadow: chrome.shadow, color: chrome.text }}
                    >
                        <p className="px-4 pt-3.5 pb-2 text-[13px] font-bold">
                            {search.city ? t('menuTitle', { city: search.city, partner }) : t('menuTitleNoCity', { partner })}
                        </p>
                        <ul className="pb-1.5">
                            {items.map(item => (
                                <li key={item.category}>
                                    <a
                                        href={item.href}
                                        target="_blank"
                                        rel="sponsored noopener"
                                        onClick={() => { item.onClick(); setOpen(false); }}
                                        className="flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-[var(--klook-hover)]"
                                        style={{ '--klook-hover': chrome.hover } as React.CSSProperties}
                                    >
                                        <span className="min-w-0 flex-1">
                                            <span className="block text-[14px] font-semibold">{item.label}</span>
                                            {item.detail && <span className="block text-[12px] opacity-70">{item.detail}</span>}
                                        </span>
                                        <ChevronRight size={16} aria-hidden className="shrink-0 opacity-60" />
                                        {/* The space keeps a screen reader from running the two together. */}
                                        <span className="sr-only">{' '}{tAll('flights.referrals.opensNewTab')}</span>
                                    </a>
                                </li>
                            ))}
                        </ul>
                        <p className="border-t px-4 py-2.5 text-[11px] opacity-70" style={{ borderColor: chrome.border }}>
                            {t('disclaimer', { partner })}
                        </p>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}
```

- [ ] **Step 5: Run it to see it pass**

Run: `npx vitest run src/features/referrals/__tests__/klook-menu.test.tsx`
Expected: PASS. jsdom may print "Not implemented: navigation" for the clicked link. That is jsdom declining to open a tab, not a failure.

- [ ] **Step 6: Commit**

```bash
git add src/features/search/components/search-chrome.ts src/features/search/components/search-top-bar.tsx src/features/referrals/components/klook-menu.tsx src/features/referrals/__tests__/klook-menu.test.tsx
git commit -m "feat(referrals): the Klook menu for the hotel map's top bar

barStyles moves to search-chrome.ts so the menu can take the bar's
tokens without importing the bar; search-top-bar re-exports it.

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 10: app — the section under the hotel list

**Repo:** app

**Files:**
- Create: `src/features/referrals/components/hotel-referrals.tsx`
- Test: `src/features/referrals/__tests__/hotel-referrals.test.tsx`

- [ ] **Step 1: Write the failing test**

Create `src/features/referrals/__tests__/hotel-referrals.test.tsx`:

```tsx
import React from 'react';
import { describe, it, expect, beforeEach } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import { renderWithIntl } from '@/shared/testing/renderWithIntl';
import { HotelReferrals } from '../components/hotel-referrals';
import type { KlookSearch } from '../lib/klook';

/** "Recommended Referrals" under the hotel list: the same three Klook offers as the map's menu. */

const SEOUL: KlookSearch = { city: 'Seoul', countryCode: 'KR', checkIn: '2027-01-12', checkOut: '2027-01-15', adults: 2, rooms: 1 };

beforeEach(() => { window.dataLayer = []; });

describe('the hotel Recommended Referrals section', () => {
    it("is headed, says where the booking happens, and lists Klook's three offers", () => {
        renderWithIntl(<HotelReferrals search={SEOUL} />);
        expect(screen.getByRole('region', { name: 'Recommended Referrals' })).toBeInTheDocument();
        expect(screen.getByText('Booked and paid on Klook. Prices are confirmed there.')).toBeInTheDocument();
        expect(screen.getAllByRole('link').map(l => l.textContent)).toEqual([
            expect.stringContaining('Hotels'),
            expect.stringContaining('Tours & things to do'),
            expect.stringContaining('Transport & airport transfers'),
        ]);
        expect(screen.getByText(/2 guests/)).toBeInTheDocument();
    });

    it('sends each offer through our redirect page, from the list section, in a new tab', () => {
        renderWithIntl(<HotelReferrals search={SEOUL} />);
        for (const link of screen.getAllByRole('link')) {
            const url = new URL(link.getAttribute('href')!, 'https://cheapestgo.com');
            expect(url.pathname).toBe('/go/klook');
            expect(url.searchParams.get('from')).toBe('list_section');
            expect(link).toHaveAttribute('target', '_blank');
            expect(link).toHaveAttribute('rel', 'sponsored noopener');
        }
    });

    it('reports a click', () => {
        renderWithIntl(<HotelReferrals search={SEOUL} />);
        fireEvent.click(screen.getByRole('link', { name: /Hotels/ }));
        expect(window.dataLayer).toContainEqual(expect.objectContaining({
            event: 'referral_link_clicked', category: 'hotels', placement: 'list_section',
        }));
    });
});
```

- [ ] **Step 2: Run it to see it fail**

Run: `npx vitest run src/features/referrals/__tests__/hotel-referrals.test.tsx`
Expected: FAIL with "Failed to resolve import ../components/hotel-referrals".

- [ ] **Step 3: Create `src/features/referrals/components/hotel-referrals.tsx`:**

```tsx
'use client';

import React, { useId } from 'react';
import { useTranslations } from 'next-intl';
import { ExternalLink } from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import type { KlookSearch } from '../lib/klook';
import { REFERRAL_PARTNERS } from '../lib/partners';
import { useKlookItems } from './klook-items';

/**
 * "Recommended Referrals" under the hotel list: Klook's offers for the city, the same three the
 * map's Klook menu lists (klook-items.ts). Outside the list's sorting, filters and "Show more", as
 * the flight section is outside Duffel's. Shown for every search, including one that failed or
 * found nothing: Klook's links do not depend on our results.
 */
export function HotelReferrals({ search, className }: { search: KlookSearch; className?: string }) {
    const t = useTranslations('hotels.referrals');
    const tAll = useTranslations();
    const headingId = useId();
    const items = useKlookItems(search, 'list_section');
    const partner = REFERRAL_PARTNERS.klook.name;

    return (
        <section aria-labelledby={headingId} className={cn('w-full', className)}>
            {/* The flight section's heading, at the same sizes. */}
            <div className="mb-4 md:mb-5">
                <h2 id={headingId} className="text-base font-bold text-slate-900 md:text-2xl dark:text-slate-50">{t('sectionTitle')}</h2>
                <p className="mt-0.5 text-[11px] text-slate-500 md:text-sm dark:text-white/55">{t('disclaimer', { partner })}</p>
            </div>
            <ul className="grid gap-3 sm:grid-cols-3">
                {items.map(item => (
                    <li key={item.category}>
                        <a
                            href={item.href}
                            target="_blank"
                            rel="sponsored noopener"
                            onClick={item.onClick}
                            className="flex h-full items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 transition-shadow hover:shadow-md dark:border-white/10 dark:bg-slate-900"
                        >
                            <span className="min-w-0 flex-1">
                                <span className="block text-[15px] font-semibold text-slate-900 dark:text-slate-50">{item.label}</span>
                                <span className="mt-0.5 block text-[12px] text-slate-500 dark:text-white/60">{item.detail ?? partner}</span>
                            </span>
                            <ExternalLink aria-hidden className="size-4 shrink-0 text-slate-400 dark:text-white/40" />
                            {/* The space keeps a screen reader from running the two together. */}
                            <span className="sr-only">{' '}{tAll('flights.referrals.opensNewTab')}</span>
                        </a>
                    </li>
                ))}
            </ul>
        </section>
    );
}
```

- [ ] **Step 4: Run it to see it pass**

Run: `npx vitest run src/features/referrals/__tests__/hotel-referrals.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/features/referrals/components/hotel-referrals.tsx src/features/referrals/__tests__/hotel-referrals.test.tsx
git commit -m "feat(referrals): Recommended Referrals section for the hotel list

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 11: app — the search bar draws the menu when given a search

**Repo:** app

**Files:**
- Modify: `src/features/search/components/search-top-bar.tsx` (imports; `SearchTopBarProps`; destructuring; the cluster after the nearby-places button)
- Test: `src/features/search/components/__tests__/search-top-bar-klook.test.tsx`

- [ ] **Step 1: Write the failing test**

Create `src/features/search/components/__tests__/search-top-bar-klook.test.tsx`:

```tsx
import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { screen } from '@testing-library/react';
import { renderWithIntl } from '@/shared/testing/renderWithIntl';

/** The Klook menu is the map view's: the bar draws it only when the page hands it a search. */

vi.mock('next/navigation', async (importOriginal) => ({
    ...(await importOriginal<typeof import('next/navigation')>()),
    useSearchParams: () => new URLSearchParams(),
}));
vi.mock('@/i18n/navigation', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/i18n/navigation')>()),
    usePathname: () => '/search',
}));
// The field has its own tests and its own data; the bar's cluster is what is under test here.
vi.mock('../search-bar', () => ({ SearchBar: () => null }));

import { SearchTopBar } from '../search-top-bar';

const BAR = {
    tone: 'dark', onBack: vi.fn(), summary: 'Seoul', searching: false, onSearchSubmit: vi.fn(),
    theme: 'light', onToggleTheme: vi.fn(), view: 'map', onViewChange: vi.fn(),
} as const;
const SEOUL = { city: 'Seoul', countryCode: 'KR', checkIn: '2027-01-12', checkOut: '2027-01-15', adults: 2, rooms: 1 };

describe('SearchTopBar and the Klook menu', () => {
    it('draws the menu when given a search', () => {
        renderWithIntl(<SearchTopBar {...BAR} klook={SEOUL} />);
        expect(screen.getByRole('button', { name: 'Offers on Klook' })).toBeInTheDocument();
    });

    it('draws none without one', () => {
        renderWithIntl(<SearchTopBar {...BAR} />);
        expect(screen.queryByRole('button', { name: 'Offers on Klook' })).not.toBeInTheDocument();
    });
});
```

- [ ] **Step 2: Run it to see it fail**

Run: `npx vitest run src/features/search/components/__tests__/search-top-bar-klook.test.tsx`
Expected: FAIL. `klook` is not a prop (a type error at most at runtime) and no "Offers on Klook" button is drawn.

- [ ] **Step 3: Add the prop and draw the menu**

In `src/features/search/components/search-top-bar.tsx`:

(a) Add to the imports:

```tsx
import { KlookMenu } from '@/features/referrals/components/klook-menu';
import type { KlookSearch } from '@/features/referrals/lib/klook';
```

(b) In `SearchTopBarProps`, after `pois?: { on: boolean; onToggle: () => void };`, add:

```tsx

    /**
     * The search as Klook's offers are built from it. Present → the Klook menu is drawn beside
     * nearby places, as `pois` is: the map view passes it, the list view shows the same offers
     * in a section under its results instead (features/referrals).
     */
    klook?: KlookSearch;
```

(c) In the component's destructuring, change `filters, pois,` to `filters, pois, klook,`.

(d) In the controls cluster, directly after the nearby-places block (the `{pois && ( … )}` that ends with `</button>` and `)}`), add:

```tsx

                {/* Klook's offers for the city: the map's own, beside its other tools. */}
                {klook && <KlookMenu search={klook} tone={tone} />}
```

(e) In the cluster's comment, change "the map's own tools — filters, nearby places — on" to "the map's own tools — filters, nearby places, Klook — on".

- [ ] **Step 4: Run it to see it pass, with the search tests**

Run: `npx vitest run src/features/search src/features/referrals && npm run type-check`
Expected: PASS; no type errors.

- [ ] **Step 5: Commit**

```bash
git add src/features/search/components/search-top-bar.tsx src/features/search/components/__tests__/search-top-bar-klook.test.tsx
git commit -m "feat(search): the search bar draws the Klook menu when given a search

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 12: app — the hotel search page wires both in

**Repo:** app

**Files:**
- Modify: `src/app/[locale]/search/page.tsx` (imports; after line 615 `const searchQs = …`; the map view's `SearchTopBar` near line 1757; the list view after `<HotelResults … />` near line 1692)

The page is 2,000+ lines, and its existing test (`src/__tests__/named-hotel-search.test.tsx`) replaces `SearchTopBar` with a stub. The wiring is checked by the type check here and by hand in Task 13. The parts it wires are tested in Tasks 5–11.

- [ ] **Step 1: Imports**

Add with the other `@/features/…` imports:

```tsx
import { HotelReferrals } from '@/features/referrals/components/hotel-referrals';
import { klookSearchFrom } from '@/features/referrals/lib/klook';
```

- [ ] **Step 2: Build the Klook search from the page's own values**

Directly after `const searchQs    = searchParams.toString();` (line 615), add:

```tsx
    // Klook's offers for this search (features/referrals): the map bar's menu and the list's
    // section. The stay is the one the page resolved, the same dates it is quoting.
    const klookSearch = useMemo(
        () => klookSearchFrom({ destination, canonicalCity, countryCode, checkIn, checkOut, adults, rooms }),
        [destination, canonicalCity, countryCode, checkIn, checkOut, adults, rooms],
    );
```

- [ ] **Step 3: The map view's bar**

In the map view's `<SearchTopBar …>` (the one with `view="map"`), after the line `pois={{ on: showPois, onToggle: () => setShowPois(v => !v) }}`, add:

```tsx
                        klook={klookSearch}
```

Do not add it to the list view's bar (`view="list"`): the list shows the section instead.

- [ ] **Step 4: The list view's section**

In the list view, inside `<div className={cn('w-full', SHELL_CAP)}>`, directly after the closing `/>` of `<HotelResults … />`, add:

```tsx
                        {/* Klook's offers for the city, apart from our own results, their sort and filters. */}
                        <HotelReferrals search={klookSearch} className="mt-10" />
```

- [ ] **Step 5: Type check, lint and the whole suite**

Run: `npm run type-check && npm run lint && npm test`
Expected: no type errors; lint clean; every test PASS.

- [ ] **Step 6: Commit**

```bash
git add "src/app/[locale]/search/page.tsx"
git commit -m "feat(search): Klook menu on the hotel map, Recommended Referrals under the list

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 13: Check Klook's city pages, then the whole thing, by hand

**Repo:** app (then both, running)

**Files:**
- Modify: `src/features/referrals/lib/klook.ts` (`destination` on the cities whose pages check out)

- [ ] **Step 1: Check each city's transport page**

Open each URL below in a browser. Where the page is that city's Klook transport page (transfers, rail or car rentals for that city), add `destination: '<the path between /destination/ and /4-transport/>'` to the city's entry in `KLOOK_CITIES`, as Seoul has. Where it 404s, redirects to another city, or shows Klook's home page, leave the entry as it is: its transport link stays Klook's airport transfers page.

| Entry | URL to open |
|---|---|
| MANILA | https://www.klook.com/destination/c96-manila/4-transport/ |
| MAKATI | https://www.klook.com/destination/c10908-makati/4-transport/ |
| CEBU, CEBU_CITY | https://www.klook.com/destination/c97-cebu/4-transport/ |
| BORACAY | https://www.klook.com/destination/c701053-boracay/4-transport/ |
| DAVAO, DAVAO_CITY | https://www.klook.com/destination/c331-davao/4-transport/ |
| PUERTO_PRINCESA | https://www.klook.com/destination/c88695-puerto-princesa/4-transport/ |
| BAGUIO | https://www.klook.com/destination/c365498-baguio/4-transport/ |
| BUSAN | https://www.klook.com/destination/c46-busan/4-transport/ |
| JEJU | https://www.klook.com/destination/c20544-jeju/4-transport/ |
| TOKYO | https://www.klook.com/destination/c28-tokyo/4-transport/ |
| OSAKA | https://www.klook.com/destination/c29-osaka/4-transport/ |
| BANGKOK | https://www.klook.com/destination/c4-bangkok/4-transport/ |
| SINGAPORE | https://www.klook.com/destination/c6-singapore/4-transport/ |
| HONG_KONG | https://www.klook.com/destination/c2-hong-kong/4-transport/ |
| TAIPEI | https://www.klook.com/destination/c19-taipei/4-transport/ |
| KUALA_LUMPUR | https://www.klook.com/destination/c49-kuala-lumpur/4-transport/ |
| BALI | https://www.klook.com/destination/c8-bali/4-transport/ |
| DUBAI | https://www.klook.com/destination/c78-dubai/4-transport/ |

Klook may redirect to a slightly different path for the same city (another slug). If it does and the page is right, use the path it landed on.

- [ ] **Step 2: Run the Klook tests**

Run: `npx vitest run src/features/referrals/__tests__/klook.test.ts`
Expected: PASS. The tests use Seoul and their own map for the unchecked case, so added cities do not change them.

- [ ] **Step 3: Commit**

```bash
git add src/features/referrals/lib/klook.ts
git commit -m "chore(referrals): Klook transport pages for the cities checked by hand

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

- [ ] **Step 4: Run both apps**

- api: in `.env`, set `REFERRAL_PROVIDER=aviasales` and the three `TRAVELPAYOUTS_API_TOKEN`, `TRAVELPAYOUTS_MARKER` and `TRAVELPAYOUTS_TRS` values, then `npm run dev`. With `REFERRAL_PROVIDER=mock` or any of the three unset, the clicks below land on the plain Klook link instead (expected, not a fault).
- app: `npm run dev` (http://localhost:3002).

- [ ] **Step 5: The map menu**

Open http://localhost:3002/search?destination=Seoul&countryCode=KR&checkIn=2027-01-12&checkOut=2027-01-15&adults=2&rooms=1 and switch to the map view.
- The bar shows a Klook pill (a ticket circle below `md`), beside the filters and nearby-places buttons.
- Pressing it opens "Seoul on Klook" with Hotels ("Jan 12 – 15 · 2 guests"), Tours & things to do, and Transport & airport transfers. A press elsewhere, Esc, or choosing a link closes it.
- Each link opens a new tab, "Taking you to Klook…", which goes on to a `klook.tpo.li` (or other Travelpayouts) link and lands on Klook's Seoul hotel search for those dates, its search for "Seoul", and Seoul's transport page.
- Both themes: the panel reads clearly in the bar's palette over a light map and over a dark one.

- [ ] **Step 6: The list section**

Switch to the list view.
- There is no Klook button on the bar.
- "Recommended Referrals" sits under the hotel results with the same three cards. Each opens the same pages as in Step 5.

- [ ] **Step 7: The edges**

- http://localhost:3002/search?destination=Lisbon&countryCode=PT&checkIn=2027-01-12&checkOut=2027-01-15&adults=2&rooms=1: Hotels opens https://www.klook.com/hotels/, Tours searches "Lisbon", Transport opens airport transfers.
- On a phone-width window (375px): the Klook circle fits on the bar's second row and its panel stays on screen.

- [ ] **Step 8: On the Travelpayouts dashboard**

The next day (statistics are not live), the clicks from Steps 5–6 show under the Klook program with sub ids `hotel_map_klook` and `hotel_list_klook`.

Pushing the branches and opening pull requests is not part of this plan: ask the user.
