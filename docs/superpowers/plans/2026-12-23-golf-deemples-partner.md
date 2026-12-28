# Golf: Deemples partner courses — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Show Deemples' golf courses, open days, tee times and prices beside our own golf courses (CheapestGo only), with **Book on Deemples** sending the golfer to the course's page on deemples.com with our utm tags.

**Architecture:** api-v2 asks Deemples' read API as pages need it (`src/lib/golf/partner/*` client, mapping and pricing; `src/services/golfPartner.service.ts` caching), and `GolfService` / `GolfTeeTimesService` merge partner courses into the existing storefront answers, which gain `venue`, `partner`, `openDates` and per-offer `partner` details. app-v2 shows them through the existing golf components, with a partner branch in the tee-time picker and a `deemples` entry on the `/go/[partner]` redirect page, which adds the tags.

**Tech Stack:** api-v2: Express, TypeScript, zod 3, ioredis, vitest. app-v2: Next.js (App Router), React, next-intl, Tailwind, vitest + Testing Library, pnpm.

**Spec:** `docs/superpowers/specs/2026-12-23-golf-deemples-partner-design.md` (app-v2). Section numbers below (§) refer to it.

**Rules that hold for every task**
- The Deemples Partner API guide is confidential: never commit it, never copy its text or examples. Fixtures below are invented in the documented shape.
- Never print, log or commit `DEEMPLES_PUBLIC_KEY` / `DEEMPLES_SECRET_KEY` or a token.
- Never open a real deemples.com page with our utm tags while testing (it would log a referral click). The sandbox site is fine.
- app-v2: build in the new worktree only. `cheapestgo-app-v2-nearby` has the user's uncommitted lounge work: never touch, stash or commit it.
- Commit after each task, adding only the task's files by path.

---

## File map

### api-v2 (`c:\Users\USER\Documents\GitHub\cheapestgo-api-v2-nearby`, branch `feat/golf-deemples`)

| File | Status | Responsibility |
|---|---|---|
| `src/config.ts` | modify | `GOLF_PARTNER`, `DEEMPLES_*` settings |
| `.env.example` | modify | the new setting names |
| `src/lib/brand.ts` | modify | `currentBrandName()` |
| `src/lib/golf/partner/types.ts` | create | our partner shapes, `StorefrontCourse`, `PartnerUnavailableError` |
| `src/lib/golf/partner/normalize.ts` | create | Deemples' raw shapes (zod) → ours: courses, slugs, Book address, open days, tee times |
| `src/lib/golf/partner/pricing.ts` | create | a tee time's price for a party (§6.8) |
| `src/lib/golf/partner/deemples.ts` | create | the HTTP client: signing, calls, pauses, parsing item by item |
| `src/lib/golf/partner/mock.ts` | create | made-up partner (GOLF_PARTNER=mock) |
| `src/lib/golf/partner/provider.ts` | create | `golfPartner()`: off / mock / deemples, brand rule, warn once |
| `src/lib/golf/partner/budget.ts` | create | shared per-minute call budget in Redis |
| `src/lib/golf/partner/merge.ts` | create | which partner courses hide behind ours (§6.5 rule 5) |
| `src/services/golfPartner.service.ts` | create | course list copy (memory + Redis), open days and day caches, single flight, logs |
| `src/services/golf.service.ts` | modify | merge partner courses into list and course answers |
| `src/services/golfTeeTimes.service.ts` | modify | partner availability path; `openDates`, offer `partner` |
| `src/controllers/golf.controller.ts` | modify | 503 `PARTNER_UNAVAILABLE` |
| `src/__tests__/golfPartner.fixtures.ts` | create | invented Deemples-shaped fixtures (not a test file) |
| `src/__tests__/golfPartner.*.test.ts` | create | tests per unit |
| `src/__tests__/golf.service.test.ts`, `golfTeeTimes.service.test.ts`, `golf.routes.test.ts` | modify | partner cases; fakes for the new dependency |
| `CONTEXT.md`, `docs/adr/0007-partner-golf-courses-are-cheapestgo-only.md` | modify / create | Partner Course; the brand decision |
| `src/routes/golf.route.ts`, `package.json`, `package-lock.json` | modify, **only if** Task 21 Step 2 finds the deployed list uncompressed | `compression` on the course list |

### app-v2 (new worktree `c:\Users\USER\Documents\GitHub\cheapestgo-app-v2-golf-deemples`, branch `feat/golf-deemples`)

| File | Status | Responsibility |
|---|---|---|
| `src/features/golf/types.ts` | modify | `CoursePartner`, `venue`, `partner`, nullable `holes`, `openDates`, `PartnerOfferDetails` |
| `src/features/golf/lib/place.ts` | create | `coursePlace()` |
| `src/features/golf/lib/partner.ts` | create | `isOpenDay`, `minPlayers`, `fits`, `mixedHoles` |
| `src/features/golf/lib/selection.ts` | create | `teeTimeSelection()`: the tee time read from the course page's address, `dm-` ids included |
| `src/features/golf/components/golf-course-card.tsx` | modify | place line, holes / Indoor chips, partner line |
| `src/features/golf/components/golf-course-view.tsx` | modify | place line, facts, partner line |
| `src/features/golf/components/golf-sentence.tsx` | modify | place line |
| `src/features/golf/components/partner-booking.tsx` | create | `BookOnPartner`, `PartnerOfferSummary` |
| `src/features/golf/components/tee-time-picker.tsx` | modify | partner branch |
| `src/app/[locale]/golf/[slug]/page.tsx` | modify | reads the address through `teeTimeSelection()` |
| `src/features/referrals/lib/partners.ts` | modify | `deemples` partner, `utm` tracking, `course_page` placement |
| `src/features/referrals/lib/deemples.ts` | create | `withDeemplesTags()` |
| `src/features/referrals/components/partner-redirect.tsx` | modify | add the tags, go after the delay |
| `src/locales/{en,ko,ja,zh}.json`, `src/locales/NEEDS_NATIVE_REVIEW.md` | modify | new strings |
| `CONTEXT.md` | modify | On Sale: the partner exception |
| tests under `src/features/golf/__tests__/`, `src/features/referrals/__tests__/` | create / modify | per unit |

---

## Task 0: Branches, worktree, baseline

- [ ] **Step 1: api-v2 branch** (the checkout is clean; the branch starts from `feat/airport-lounges`, which has nothing golf-partner yet)

```powershell
git -C "c:\Users\USER\Documents\GitHub\cheapestgo-api-v2-nearby" status --porcelain
git -C "c:\Users\USER\Documents\GitHub\cheapestgo-api-v2-nearby" switch -c feat/golf-deemples
```
Expected: no status lines; `Switched to a new branch 'feat/golf-deemples'`.

- [ ] **Step 2: app-v2 worktree** from the committed `feat/airport-lounges` (spec and plan included; the user's uncommitted lounge files stay behind in `-nearby`)

```powershell
git -C "c:\Users\USER\Documents\GitHub\cheapestgo-app-v2-nearby" worktree add "c:\Users\USER\Documents\GitHub\cheapestgo-app-v2-golf-deemples" -b feat/golf-deemples feat/airport-lounges
Set-Location "c:\Users\USER\Documents\GitHub\cheapestgo-app-v2-golf-deemples"; pnpm install --frozen-lockfile
```
If `-nearby` has a `.env.local`, copy it for the manual QA in Task 21: `Copy-Item ..\cheapestgo-app-v2-nearby\.env.local .env.local` (gitignored).

- [ ] **Step 3: Baseline** — record what already fails so it is not blamed on this work

```powershell
Set-Location "c:\Users\USER\Documents\GitHub\cheapestgo-api-v2-nearby"; npx vitest run src/__tests__/golf.service.test.ts src/__tests__/golfTeeTimes.service.test.ts src/__tests__/golf.routes.test.ts src/__tests__/lounges.provider.test.ts
Set-Location "c:\Users\USER\Documents\GitHub\cheapestgo-app-v2-golf-deemples"; pnpm vitest run src/features/golf src/features/referrals
```
Expected: all pass. Note any failure as pre-existing.

---

## Task 1: api-v2 settings and the brand helper

**Files:**
- Modify: `src/config.ts` (after `LOUNGEPAIR_CLIENT_SECRET`)
- Modify: `.env.example` (after the lounge block)
- Modify: `src/lib/brand.ts`

- [ ] **Step 1: Add the settings to `src/config.ts`**, right after `LOUNGEPAIR_CLIENT_SECRET: z.string().optional(),`:

```ts
    // Deemples' golf courses, tee times and prices, shown beside our own and booked on deemples.com
    // (lib/golf/partner; app-v2 spec 2026-12-23-golf-deemples-partner): `off`, none; `deemples`, its
    // partner API (lib/golf/partner/deemples.ts); `mock`, made up (lib/golf/partner/mock.ts). On any
    // brand but CheapestGo it stays off (ADR-0007). Plain strings below, checked where they are used:
    // an empty line in .env must not stop the server.
    GOLF_PARTNER: z.enum(['off', 'deemples', 'mock']).default('off'),
    // The sandbox address from Deemples' email, or https://api.deemples.com once live keys arrive.
    DEEMPLES_API_URL: z.string().optional(),
    // The site "Book on Deemples" opens: the sandbox's copy of it now, https://deemples.com live.
    DEEMPLES_SITE_URL: z.string().optional(),
    // The origin Deemples registered for our keys, as a host name: v2.cheapestgo.com for the sandbox.
    DEEMPLES_ORIGIN: z.string().optional(),
    // Deemples' keys. The secret signs each call's token: servers only, never logged, never in app code.
    DEEMPLES_PUBLIC_KEY: z.string().optional(),
    DEEMPLES_SECRET_KEY: z.string().optional(),
```

- [ ] **Step 2: Add the names to `.env.example`**, right after `LOUNGEPAIR_CLIENT_SECRET=`:

```
# ── Golf partner (Deemples' courses beside our own) ─────────────────
# off | deemples | mock. `deemples` asks Deemples' partner API with the settings below. `mock` serves
# made-up courses (lib/golf/partner/mock.ts) and calls no one, but needs DEEMPLES_SITE_URL for its
# Book links. CheapestGo only: on AirangGo it stays off (docs/adr/0007).
GOLF_PARTNER=off
# The sandbox address from Deemples' email; https://api.deemples.com once live keys arrive.
DEEMPLES_API_URL=
# The site Book opens: the sandbox's copy (the same address as its API) now; https://deemples.com live.
DEEMPLES_SITE_URL=
# The origin registered with Deemples for these keys, host only.
DEEMPLES_ORIGIN=v2.cheapestgo.com
# The secret signs every call's token. Servers only: never in app code, a commit, an email or a chat.
DEEMPLES_PUBLIC_KEY=
DEEMPLES_SECRET_KEY=
```

- [ ] **Step 3: `currentBrandName()` in `src/lib/brand.ts`** — add after `canonicalBrandName`, and use it in `fromNoReply`:

```ts
/** The brand this process serves, as it is called now: BRAND_NAME, else NEXT_PUBLIC_BRAND_NAME; CheapestGo when unset. */
export function currentBrandName(): string {
    return canonicalBrandName(process.env.BRAND_NAME ?? process.env.NEXT_PUBLIC_BRAND_NAME);
}
```
and in `fromNoReply` replace
`const name = canonicalBrandName(process.env.BRAND_NAME ?? process.env.NEXT_PUBLIC_BRAND_NAME);`
with
`const name = currentBrandName();`

- [ ] **Step 4: Check it compiles and the brand's tests still pass**

Run: `npx tsc --noEmit -p .` then `npx vitest run src/__tests__ -t "brand"`
Expected: no type errors; brand tests (if any match) pass.

- [ ] **Step 5: Commit**

```powershell
git add src/config.ts .env.example src/lib/brand.ts
git commit -m "feat(golf): settings for Deemples partner courses" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

## Task 2: Partner types and Deemples mapping

**Files:**
- Create: `src/lib/golf/partner/types.ts`
- Create: `src/lib/golf/partner/normalize.ts`
- Create: `src/__tests__/golfPartner.fixtures.ts`
- Test: `src/__tests__/golfPartner.normalize.test.ts`

- [ ] **Step 1: Write `src/lib/golf/partner/types.ts`**

```ts
import type { GolfCourse } from '@/repositories/golf.repository';

/**
 * A partner's golf courses (CONTEXT.md, "Partner Course"; ADR-0007): theirs to sell, ours to show.
 * Nothing here is Deemples' own shape: normalize.ts reads that and answers in these.
 */

/** Who sells a partner's course, and the page it is booked on. */
export interface CoursePartner {
    id:      'deemples';
    name:    string;
    /** The course's page on the partner's site, without our tags: app-v2's redirect page adds them. */
    bookUrl: string;
}

/** A golf course, or a building of simulator bays. */
export type CourseVenue = 'course' | 'indoor';

/** A course as the storefront answers it: one of ours, or a partner's. */
export type StorefrontCourse = Omit<GolfCourse, 'holes'> & {
    /** Null when a partner does not say; ours always have a number. */
    holes:   number | null;
    venue:   CourseVenue;
    /** Null for our own courses. */
    partner: CoursePartner | null;
};

/**
 * A partner's course: always published and bookable, on the partner's site, and always on a known
 * clock (normalize.ts drops one whose offset it cannot read). Its id is `deemples:<theirs>`.
 */
export type PartnerCourse = StorefrontCourse & { partner: CoursePartner; timezone: string };

export const PARTNER_ID_PREFIX = 'deemples:';

/** The partner's own id for one of its courses. */
export const partnerCourseId = (course: Pick<PartnerCourse, 'id'>): string => course.id.slice(PARTNER_ID_PREFIX.length);

/** A day the partner has tee times, and its price per player that day, in the course's currency. */
export interface PartnerOpenDay {
    date:  string;
    price: number | null;
}

/** Something sold with a tee time: a cart, a caddie, insurance. */
export interface PartnerAddOn {
    label:    string;
    /** `included` in the tier's price; `online`, paid with the tee time; `at_course`, paid there on the day. */
    payment:  'included' | 'online' | 'at_course';
    required: boolean;
    /** For one of it, in the course's currency. */
    amount:   number;
    /** Players one of it serves: 2 for a cart shared by two, 1 when each has their own. */
    sharedBy: number;
}

/** One of a tee time's prices per player: "Green Fee", or residents' and visitors' apart. */
export interface PartnerTier {
    label:  string;
    amount: number;
}

/** One tee time on the partner's sheet, priced in the course's currency. */
export interface PartnerTeeTime {
    id:         string;
    /** "07:30" on the course's clock. */
    time:       string;
    /** 0 for a simulator bay. */
    holes:      number;
    spotsLeft:  number;
    minPlayers: number;
    tiers:      PartnerTier[];
    addOns:     PartnerAddOn[];
    /** What an odd-sized party pays on top, for the player alone on a shared cart; null when nothing. */
    oddPlayerSurcharge: number | null;
    note:       string | null;
}

/** A course's tee times on one day. */
export interface PartnerDay {
    currency: string;
    teeTimes: PartnerTeeTime[];
}

/** Something the partner sent that we could not use, and why: logged, never shown. */
export interface DroppedItem {
    id:      string | null;
    name:    string | null;
    reason:  string;
    detail?: string;
}

/** Where partner courses come from: Deemples, or the made-up one (provider.ts picks). */
export interface GolfPartnerProvider {
    readonly partner: 'deemples';
    readonly mode:    'live' | 'mock';
    /** The site its Book links open. A kept copy of the list made for another site is not used. */
    readonly siteUrl: string;
    courses(signal: AbortSignal): Promise<{ courses: PartnerCourse[]; dropped: DroppedItem[] }>;
    /** `courseId` is the partner's own; `month` is "2027-01". */
    openDays(courseId: string, month: string, signal: AbortSignal): Promise<PartnerOpenDay[]>;
    day(courseId: string, date: string, signal: AbortSignal): Promise<{ day: PartnerDay; dropped: DroppedItem[] }>;
}

/** A partner's tee times could not be had: the course page offers Retry, and Book on the partner's site. */
export class PartnerUnavailableError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'PartnerUnavailableError';
    }
}
```

- [ ] **Step 2: Write the fixtures `src/__tests__/golfPartner.fixtures.ts`** (vitest runs only `*.test.ts`, so this is not run as a test)

```ts
import type { PartnerCourse, PartnerTeeTime } from '@/lib/golf/partner/types';

/**
 * Made-up answers in the shape Deemples' partner API gives (spec §4). Its guide is confidential, so
 * none of its examples are copied here, and no real answer is saved.
 */

export const img = (slug: string, n = 1) => `https://img.example/courses/${slug}-170000000${n}.webp`;

export const deemplesCourse = (over: Record<string, unknown> = {}) => ({
    id: 'c-1', name: 'Palm Ridge Golf Club', location: '1 Fairway Road, Kuala Lumpur', long: '101.68', lat: '3.05',
    postcode: '57000', city: 'Kuala Lumpur', country: 'Malaysia', country_code: 'MY', currency: 'MYR',
    approximate_price: '230', course_time_zone: '+8', course_type: 'standard', course_rating: '4.00',
    course_rating_count: 12, website: 'https://palm-ridge.example', phone_number_1: '+60 3-0000 0000',
    image: [img('palm-ridge-golf-club', 1), img('palm-ridge-golf-club', 2)],
    course_facilities: {
        caddies: { label: 'Caddies', value: true },
        buggies: { label: 'Buggies', value: true },
        lockers: { label: 'Lockers', value: true },
        night_golf: { label: 'Night Golf', value: false },
    },
    ...over,
});

export const deemplesTeeTime = (over: Record<string, unknown> = {}) => ({
    id: 101, title: 'Morning', date: '2026-12-24', time: '08:50:00', no_of_holes: 18, total_capacity: 4,
    available_pax: 4, min_number_players: 2, is_public_holiday: false,
    note: 'Green fee, buggy and insurance included.',
    prices: [{ id: 1, key: 'green_fee', label: 'Green Fee', value: 230 }],
    add_ons: [
        { id: 1, name: 'Buggy', icon: 'golf_cart', payment_method: 'included_in_price', is_required: true, is_shared: true, shared_capacity: 2, price_per_unit: 200 },
        { id: 2, name: 'Insurance', icon: 'insurance', payment_method: 'included_in_price', is_required: true, is_shared: false, shared_capacity: 1, price_per_unit: 0 },
        { id: 3, name: 'Caddy', icon: 'caddy', payment_method: 'at_the_counter', is_required: true, is_shared: true, shared_capacity: 2, price_per_unit: 90 },
    ],
    ...over,
});

export const oddPlayerSurcharge = (over: Record<string, unknown> = {}) => ({
    no_of_holes: 18, amount_per_odd_player: 100, components: [{ course_add_on_id: 1, name: 'Buggy', contribution: 100 }], ...over,
});

/** A partner course as normalize.ts makes one, for the services' tests. */
export const partnerCourse = (over: Partial<PartnerCourse> = {}): PartnerCourse => ({
    id: 'deemples:c-1', slug: 'palm-ridge-golf-club', name: 'Palm Ridge Golf Club', country: 'Malaysia',
    city: 'Kuala Lumpur', address: '1 Fairway Road, Kuala Lumpur', description: '', holes: null, par: null,
    greenFeeFrom: 230, currency: 'MYR', imageUrls: [img('palm-ridge-golf-club', 1), img('palm-ridge-golf-club', 2)],
    amenities: ['caddie', 'cart'], status: 'published', createdAt: '2026-12-23T00:00:00.000Z',
    updatedAt: '2026-12-23T00:00:00.000Z', timezone: 'Etc/GMT-8', bookingWindowDays: 60, freeCancelHours: 0,
    scheduleCount: 0, bookable: true, venue: 'course',
    partner: { id: 'deemples', name: 'Deemples', bookUrl: 'https://site.example/my/course/palm-ridge-golf-club' },
    ...over,
});

/** A tee time as normalize.ts makes one: 230 a player, a cart for two in the price, a caddie paid at the course. */
export const partnerTeeTime = (over: Partial<PartnerTeeTime> = {}): PartnerTeeTime => ({
    id: '101', time: '08:50', holes: 18, spotsLeft: 4, minPlayers: 2,
    tiers: [{ label: 'Green Fee', amount: 230 }],
    addOns: [
        { label: 'Buggy', payment: 'included', required: true, amount: 200, sharedBy: 2 },
        { label: 'Insurance', payment: 'included', required: true, amount: 0, sharedBy: 1 },
        { label: 'Caddy', payment: 'at_course', required: true, amount: 90, sharedBy: 2 },
    ],
    oddPlayerSurcharge: 100, note: 'Green fee, buggy and insurance included.',
    ...over,
});
```

- [ ] **Step 3: Write the failing test `src/__tests__/golfPartner.normalize.test.ts`**

```ts
import { describe, it, expect } from 'vitest';
import {
    DeemplesCourse, DeemplesOddPlayerSurcharge, DeemplesOpenDay, DeemplesTeeTime,
    bookUrl, countryName, deemplesSlug, offsetZone, priceOf, toOpenDay, toPartnerCourse, toPartnerTeeTime, withUniqueSlugs,
} from '@/lib/golf/partner/normalize';
import { localTime } from '@/lib/golf/time';
import { deemplesCourse, deemplesTeeTime, img, oddPlayerSurcharge, partnerCourse } from './golfPartner.fixtures';

/**
 * Deemples' answers read into ours (spec §4, §6.4–6.5): what it sends that we use, what we make of
 * what it leaves out, and what we drop rather than show wrong.
 */

const SITE = 'https://site.example';
const AT = '2026-12-23T00:00:00.000Z';
const read = (raw: Record<string, unknown>) => toPartnerCourse(DeemplesCourse.parse(raw), SITE, AT);

describe('offsetZone', () => {
    it.each([['+8', 'Etc/GMT-8'], ['+7', 'Etc/GMT-7'], ['8', 'Etc/GMT-8'], ['-5', 'Etc/GMT+5'], ['0', 'Etc/GMT'], ['+08:00', 'Etc/GMT-8']])(
        'reads %s as %s', (raw, zone) => expect(offsetZone(raw)).toBe(zone),
    );

    it.each(['+5:30', 'Asia/Manila', '', '+15'])('refuses %j, which is not a whole-hour offset', (raw) => {
        expect(offsetZone(raw)).toBeNull();
    });

    it('names a zone the course clock works in: 00:50 UTC is 08:50 at +8', () => {
        expect(localTime(new Date('2026-12-24T00:50:00Z'), offsetZone('+8')!)).toBe('08:50');
    });
});

describe('deemplesSlug', () => {
    it("is the slug in the photo's file name", () => {
        expect(deemplesSlug(img('palm-ridge-golf-club'))).toBe('palm-ridge-golf-club');
        expect(deemplesSlug('https://img.example/courses/Palm-Ridge-1700000000.WEBP')).toBe('palm-ridge');
    });

    it.each([
        ['no photo', undefined],
        ['not an address', 'not a url'],
        ['a file without the number', 'https://img.example/courses/palm-ridge.webp'],
        ['a file with other characters', 'https://img.example/courses/palm_ridge-1700000000.webp'],
    ])('is null for %s', (_, url) => expect(deemplesSlug(url)).toBeNull());
});

describe('bookUrl', () => {
    it.each([
        ['MY', 'https://site.example/my/course/palm-ridge'],
        ['TH', 'https://site.example/th-en/course/palm-ridge'],
        ['VN', 'https://site.example/vn-en/course/palm-ridge'],
        ['BRN', 'https://site.example/brn-en/course/palm-ridge'],
    ])("links a %s course's own page directly", (code, url) => {
        expect(bookUrl(SITE, code, 'palm-ridge')).toBe(url);
    });

    it("is the country's home page without a slug, and drops a trailing slash on the site", () => {
        expect(bookUrl('https://site.example/', 'TH', null)).toBe('https://site.example/th-en');
    });
});

describe('countryName', () => {
    it('goes by the code, which Deemples keeps reliably', () => {
        expect(countryName('ID', 'Bintan')).toBe('Indonesia');
        expect(countryName('BRN', null)).toBe('Brunei');
        expect(countryName('my', 'Malaysia')).toBe('Malaysia');
    });

    it("falls back to Deemples' own words for a code we do not know, else none", () => {
        expect(countryName('PH', 'Philippines')).toBe('Philippines');
        expect(countryName('PH', ' ')).toBeNull();
    });
});

describe('priceOf', () => {
    it.each([['230', 230], ['5,800', 5800], [223.5, 223.5], [' 2,200,000 ', 2200000]])('reads %j', (raw, n) => expect(priceOf(raw)).toBe(n));
    it.each([['', null], ['0', null], ['free', null], [null, null], [-5, null]])('is null for %j', (raw, n) => expect(priceOf(raw)).toBe(n));
});

describe('toPartnerCourse', () => {
    it('makes one of ours: published, bookable, booked on its own Deemples page', () => {
        expect(read(deemplesCourse())).toEqual({ ok: true, value: partnerCourse() });
    });

    it('uses the photo slug for the page and the Book link when it differs from the name', () => {
        const out = read(deemplesCourse({ image: [img('palm-ridge-golf-country-club')] }));
        expect(out.ok && out.value.slug).toBe('palm-ridge-golf-country-club');
        expect(out.ok && out.value.partner.bookUrl).toBe('https://site.example/my/course/palm-ridge-golf-country-club');
    });

    it("makes the slug from the name without a photo, and sends Book to the country's home page", () => {
        const out = read(deemplesCourse({ image: [], country_code: 'TH', currency: 'THB', course_time_zone: '+7' }));
        expect(out).toMatchObject({ ok: true, value: { slug: 'palm-ridge-golf-club', imageUrls: [], country: 'Thailand', timezone: 'Etc/GMT-7' } });
        expect(out.ok && out.value.partner.bookUrl).toBe('https://site.example/th-en');
    });

    it('shows an indoor venue with no city as an indoor venue in its country', () => {
        const out = read(deemplesCourse({ course_type: 'indoorGolf', city: null, location: null }));
        expect(out).toMatchObject({ ok: true, value: { venue: 'indoor', city: '', address: null, holes: null } });
    });

    it('keeps only https photos, and no price that is not one', () => {
        const out = read(deemplesCourse({ image: ['http://img.example/a.webp', img('palm-ridge-golf-club')], approximate_price: '0' }));
        expect(out).toMatchObject({ ok: true, value: { imageUrls: [img('palm-ridge-golf-club')], greenFeeFrom: null } });
    });

    it('drops a course whose clock it cannot read, and says why', () => {
        expect(read(deemplesCourse({ course_time_zone: '+5:30' }))).toEqual({
            ok: false, dropped: { id: 'c-1', name: 'Palm Ridge Golf Club', reason: 'unreadable_time_zone', detail: '+5:30' },
        });
    });

    it('drops a course in a country it cannot name', () => {
        expect(read(deemplesCourse({ country_code: 'PH', country: null }))).toMatchObject({ ok: false, dropped: { reason: 'no_country' } });
    });

    it('reads facilities sent as an empty list as none', () => {
        expect(read(deemplesCourse({ course_facilities: [] }))).toMatchObject({ ok: true, value: { amenities: [] } });
    });

    it("refuses to read a course without a currency (the client drops it as 'unreadable')", () => {
        expect(DeemplesCourse.safeParse(deemplesCourse({ currency: null })).success).toBe(false);
    });
});

describe('withUniqueSlugs', () => {
    it("keeps the slug for the first by Deemples' id and numbers the rest", () => {
        const out = withUniqueSlugs([
            partnerCourse({ id: 'deemples:b', slug: 'royal' }),
            partnerCourse({ id: 'deemples:a', slug: 'royal' }),
            partnerCourse({ id: 'deemples:c', slug: 'other' }),
        ]);
        expect(out.map((c) => [c.id, c.slug])).toEqual([['deemples:a', 'royal'], ['deemples:b', 'royal-2'], ['deemples:c', 'other']]);
    });
});

describe('toOpenDay', () => {
    it("reads a day and that day's price", () => {
        expect(toOpenDay(DeemplesOpenDay.parse({ date: '2026-12-24', price: '5,800', currency: 'THB', is_public_holiday: 0 })))
            .toEqual({ date: '2026-12-24', price: 5800 });
    });

    it('is null for a date that is not one', () => {
        expect(toOpenDay(DeemplesOpenDay.parse({ date: '2026-02-30', price: '1' }))).toBeNull();
    });
});

describe('toPartnerTeeTime', () => {
    const surcharges = [DeemplesOddPlayerSurcharge.parse(oddPlayerSurcharge())];
    const teeTime = (over: Record<string, unknown> = {}) => toPartnerTeeTime(DeemplesTeeTime.parse(deemplesTeeTime(over)), surcharges);

    it('reads its time, holes, spots, minimum, prices, add-ons, note and the odd-player surcharge for its holes', () => {
        expect(teeTime()).toEqual({
            ok: true,
            value: {
                id: '101', time: '08:50', holes: 18, spotsLeft: 4, minPlayers: 2,
                tiers: [{ label: 'Green Fee', amount: 230 }],
                addOns: [
                    { label: 'Buggy', payment: 'included', required: true, amount: 200, sharedBy: 2 },
                    { label: 'Insurance', payment: 'included', required: true, amount: 0, sharedBy: 1 },
                    { label: 'Caddy', payment: 'at_course', required: true, amount: 90, sharedBy: 2 },
                ],
                oddPlayerSurcharge: 100, note: 'Green fee, buggy and insurance included.',
            },
        });
    });

    it('has no surcharge for a hole count the course sets none for, and a minimum of one when none is said', () => {
        expect(teeTime({ no_of_holes: 9, min_number_players: null })).toMatchObject({ ok: true, value: { oddPlayerSurcharge: null, minPlayers: 1 } });
    });

    it('drops a tee time with no price', () => {
        expect(teeTime({ prices: [{ id: 1, key: 'green_fee', label: 'Green Fee', value: '0' }] }))
            .toEqual({ ok: false, dropped: { id: '101', name: '08:50', reason: 'no_price' } });
    });

    it('drops a tee time with a required add-on it cannot read, since its price would be wrong', () => {
        const addOn = { id: 9, name: 'Fee', icon: 'x', payment_method: 'by_magic', is_required: true, is_shared: false, shared_capacity: 1, price_per_unit: 10 };
        expect(teeTime({ add_ons: [addOn] })).toMatchObject({ ok: false, dropped: { reason: 'unreadable_add_on', detail: 'Fee: by_magic' } });
    });

    it('leaves out an optional add-on it cannot read: the golfer can add it on Deemples', () => {
        const addOn = { id: 9, name: 'Towel', icon: 'x', payment_method: 'by_magic', is_required: false, is_shared: false, shared_capacity: 1, price_per_unit: 10 };
        expect(teeTime({ add_ons: [addOn] })).toMatchObject({ ok: true, value: { addOns: [] } });
    });
});
```

- [ ] **Step 4: Run it to see it fail**

Run: `npx vitest run src/__tests__/golfPartner.normalize.test.ts`
Expected: FAIL — `Cannot find module '@/lib/golf/partner/normalize'`.

- [ ] **Step 5: Write `src/lib/golf/partner/normalize.ts`**

```ts
import { z } from 'zod';
import { GOLF_AMENITIES, slugify, type GolfAmenity } from '@/lib/golf/courseInput';
import { isIsoDate, isValidTimeZone } from '@/lib/golf/time';
import {
    PARTNER_ID_PREFIX,
    type DroppedItem, type PartnerAddOn, type PartnerCourse, type PartnerOpenDay, type PartnerTeeTime,
} from '@/lib/golf/partner/types';

/**
 * Deemples' answers read into ours (app-v2 spec 2026-12-23-golf-deemples-partner §4, §6.4–6.5). Only
 * the fields we use are named; the rest is ignored. Each course and each tee time is read on its own,
 * so one we cannot use is dropped with a reason and the others are kept.
 */

/** How far ahead a partner's tee times are shown, in days from today. */
export const PARTNER_WINDOW_DAYS = 60;

const Amount = z.union([z.number(), z.string()]);

export const DeemplesCourse = z.object({
    id:                z.string().trim().min(1),
    name:              z.string().trim().min(1),
    location:          z.string().nullish(),
    city:              z.string().nullish(),
    country:           z.string().nullish(),
    country_code:      z.string().trim().regex(/^[A-Za-z]{2,3}$/),
    currency:          z.string().regex(/^[A-Z]{3}$/),
    approximate_price: Amount.nullish(),
    course_time_zone:  z.string(),
    course_type:       z.string().nullish(),
    image:             z.array(z.string()).nullish(),
    // A PHP backend sends an empty map as [], which would otherwise drop the whole course.
    course_facilities: z.preprocess(
        (v) => (Array.isArray(v) ? {} : v),
        z.record(z.string(), z.object({ value: z.boolean().nullish() })).nullish(),
    ),
});
export type DeemplesCourse = z.infer<typeof DeemplesCourse>;

export const DeemplesOpenDay = z.object({ date: z.string(), price: Amount.nullish() });
export type DeemplesOpenDay = z.infer<typeof DeemplesOpenDay>;

const DeemplesTier = z.object({ label: z.string().trim().min(1), value: Amount });

const DeemplesAddOn = z.object({
    name:            z.string().trim().min(1),
    payment_method:  z.string(),
    is_required:     z.boolean(),
    is_shared:       z.boolean().nullish(),
    shared_capacity: z.number().int().positive().nullish(),
    price_per_unit:  Amount,
});

export const DeemplesTeeTime = z.object({
    id:                 z.union([z.number(), z.string()]),
    time:               z.string().regex(/^\d{2}:\d{2}(?::\d{2})?$/),
    no_of_holes:        z.number().int().min(0),
    available_pax:      z.number().int().min(0),
    min_number_players: z.number().int().min(1).nullish(),
    note:               z.string().nullish(),
    prices:             z.array(DeemplesTier),
    add_ons:            z.array(DeemplesAddOn).nullish(),
});
export type DeemplesTeeTime = z.infer<typeof DeemplesTeeTime>;

/** What an odd-sized party pays on top, for one hole count. */
export const DeemplesOddPlayerSurcharge = z.object({
    no_of_holes:           z.number().int(),
    amount_per_odd_player: Amount,
});
export type DeemplesOddPlayerSurcharge = z.infer<typeof DeemplesOddPlayerSurcharge>;

/** Read, or why not. */
export type Read<T> = { ok: true; value: T } | { ok: false; dropped: DroppedItem };

/** A figure Deemples may send as text with separators ("5,800"). */
function toNumber(raw: number | string | null | undefined): number | null {
    if (raw == null) return null;
    const n = typeof raw === 'number' ? raw : Number(raw.replace(/,/g, '').trim() || Number.NaN);
    return Number.isFinite(n) ? n : null;
}

/** A price, or null for one that is missing, unreadable or nothing. */
export function priceOf(raw: number | string | null | undefined): number | null {
    const n = toNumber(raw);
    return n != null && n > 0 ? n : null;
}

const COUNTRIES: Record<string, string> = {
    MY: 'Malaysia', TH: 'Thailand', VN: 'Vietnam', SG: 'Singapore', ID: 'Indonesia', BN: 'Brunei', BRN: 'Brunei',
};

/** The country by its code, which Deemples keeps reliably (its `country` text can be an island's name). */
export function countryName(code: string, given: string | null | undefined): string | null {
    return COUNTRIES[code.toUpperCase()] ?? (given?.trim() || null);
}

/** Malaysia's pages are under /my; every other country's under /<code>-en: /th-en, /brn-en. */
export function countryPath(code: string): string {
    const c = code.toLowerCase();
    return c === 'my' ? 'my' : `${c}-en`;
}

/** "+8" as an IANA zone. Etc/GMT-8 is eight hours ahead of UTC: the sign is the other way round. Whole hours only. */
export function offsetZone(raw: string): string | null {
    const m = /^([+-])?(\d{1,2})(?::?00)?$/.exec(raw.trim());
    if (!m) return null;
    const hours = Number(m[2]);
    const zone = hours === 0 ? 'Etc/GMT' : `Etc/GMT${m[1] === '-' ? '+' : '-'}${hours}`;
    return isValidTimeZone(zone) ? zone : null;
}

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * The slug Deemples' own course pages use. The API does not give it; the course's photo file names do
 * (…/courses/<slug>-<digits>.webp), and it differs from the name made into a slug for about one course
 * in ten (spec §4). Null when the cover photo is not named that way.
 */
export function deemplesSlug(imageUrl: string | undefined): string | null {
    if (!imageUrl) return null;
    let file: string;
    try {
        file = new URL(imageUrl).pathname.split('/').pop() ?? '';
    } catch {
        return null;
    }
    const slug = /^(.+)-\d+\.[a-z0-9]+$/i.exec(file)?.[1].toLowerCase() ?? null;
    return slug && SLUG.test(slug) ? slug : null;
}

/**
 * The course's page on Deemples, linked directly: /my/course/<slug> for another country's course does
 * redirect to the right page, but drops our tags on the way. Without the slug we cannot be sure of the
 * page, so the country's home page.
 */
export function bookUrl(siteUrl: string, code: string, slug: string | null): string {
    const home = `${siteUrl.replace(/\/+$/, '')}/${countryPath(code)}`;
    return slug ? `${home}/course/${slug}` : home;
}

const AMENITIES: Record<string, GolfAmenity> = {
    caddies: 'caddie', buggies: 'cart', coaches: 'lessons', driving_range: 'driving_range',
    putting_green: 'putting_green', restaurant: 'restaurant', pro_shop: 'pro_shop', night_golf: 'night_golf',
};

/** The facilities a course has that we have words for, in our order. ("Golf Club" is too unclear to name.) */
function amenitiesOf(facilities: DeemplesCourse['course_facilities']): GolfAmenity[] {
    const has = new Set(Object.entries(facilities ?? {}).filter(([, f]) => f.value).map(([key]) => AMENITIES[key]));
    return GOLF_AMENITIES.filter((a) => has.has(a));
}

const isHttps = (url: string) => {
    try {
        return new URL(url).protocol === 'https:';
    } catch {
        return false;
    }
};

/** One of Deemples' courses as ours, or why it cannot be shown. */
export function toPartnerCourse(raw: DeemplesCourse, siteUrl: string, fetchedAt: string): Read<PartnerCourse> {
    const named = { id: raw.id, name: raw.name };
    const timezone = offsetZone(raw.course_time_zone);
    if (!timezone) return { ok: false, dropped: { ...named, reason: 'unreadable_time_zone', detail: raw.course_time_zone } };
    const country = countryName(raw.country_code, raw.country);
    if (!country) return { ok: false, dropped: { ...named, reason: 'no_country', detail: raw.country_code } };

    const imageUrls = (raw.image ?? []).filter(isHttps);
    const theirs = deemplesSlug(imageUrls[0]);
    const slug = theirs ?? slugify(raw.name);
    if (!slug) return { ok: false, dropped: { ...named, reason: 'no_slug' } };

    return {
        ok: true,
        value: {
            id:                `${PARTNER_ID_PREFIX}${raw.id}`,
            slug,
            name:              raw.name,
            country,
            city:              raw.city?.trim() ?? '',
            address:           raw.location?.trim() || null,
            description:       '',
            holes:             null,
            par:               null,
            greenFeeFrom:      priceOf(raw.approximate_price),
            currency:          raw.currency,
            imageUrls,
            amenities:         amenitiesOf(raw.course_facilities),
            status:            'published',
            createdAt:         fetchedAt,
            updatedAt:         fetchedAt,
            timezone,
            bookingWindowDays: PARTNER_WINDOW_DAYS,
            freeCancelHours:   0,
            scheduleCount:     0,
            bookable:          true,
            venue:             raw.course_type === 'indoorGolf' ? 'indoor' : 'course',
            partner:           { id: 'deemples', name: 'Deemples', bookUrl: bookUrl(siteUrl, raw.country_code, theirs) },
        },
    };
}

/** Two of Deemples' courses with one slug: the first by Deemples' id keeps it, the next are -2, -3 (on our pages only). */
export function withUniqueSlugs(courses: PartnerCourse[]): PartnerCourse[] {
    const seen = new Map<string, number>();
    return [...courses].sort((a, b) => a.id.localeCompare(b.id)).map((c) => {
        const n = (seen.get(c.slug) ?? 0) + 1;
        seen.set(c.slug, n);
        return n === 1 ? c : { ...c, slug: `${c.slug}-${n}` };
    });
}

export function toOpenDay(raw: DeemplesOpenDay): PartnerOpenDay | null {
    return isIsoDate(raw.date) ? { date: raw.date, price: priceOf(raw.price) } : null;
}

const PAYMENTS: Record<string, PartnerAddOn['payment']> = {
    included_in_price: 'included', online: 'online', at_the_counter: 'at_course',
};

/** One of Deemples' tee times as ours, or why not: no price, or a required add-on we cannot read. */
export function toPartnerTeeTime(raw: DeemplesTeeTime, surcharges: DeemplesOddPlayerSurcharge[]): Read<PartnerTeeTime> {
    const time = raw.time.slice(0, 5);
    const named = { id: String(raw.id), name: time };
    const tiers = raw.prices.flatMap((p) => {
        const amount = priceOf(p.value);
        return amount ? [{ label: p.label, amount }] : [];
    });
    if (tiers.length === 0) return { ok: false, dropped: { ...named, reason: 'no_price' } };

    const addOns: PartnerAddOn[] = [];
    for (const a of raw.add_ons ?? []) {
        const payment = PAYMENTS[a.payment_method];
        const amount = toNumber(a.price_per_unit);
        if (!payment || amount == null || amount < 0) {
            // An optional one is the golfer's to add on Deemples; a required one we cannot read would make our price wrong.
            if (a.is_required) return { ok: false, dropped: { ...named, reason: 'unreadable_add_on', detail: `${a.name}: ${a.payment_method}` } };
            continue;
        }
        addOns.push({ label: a.name, payment, required: a.is_required, amount, sharedBy: a.is_shared ? (a.shared_capacity ?? 1) : 1 });
    }

    const surcharge = surcharges.find((s) => s.no_of_holes === raw.no_of_holes);
    return {
        ok: true,
        value: {
            id:                 String(raw.id),
            time,
            holes:              raw.no_of_holes,
            spotsLeft:          raw.available_pax,
            minPlayers:         raw.min_number_players ?? 1,
            tiers,
            addOns,
            oddPlayerSurcharge: surcharge ? priceOf(surcharge.amount_per_odd_player) : null,
            note:               raw.note?.trim() || null,
        },
    };
}
```

- [ ] **Step 6: Run the test to see it pass**

Run: `npx vitest run src/__tests__/golfPartner.normalize.test.ts`
Expected: PASS.

- [ ] **Step 7: Commit**

```powershell
git add src/lib/golf/partner/types.ts src/lib/golf/partner/normalize.ts src/__tests__/golfPartner.fixtures.ts src/__tests__/golfPartner.normalize.test.ts
git commit -m "feat(golf): read Deemples courses, open days and tee times into ours" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

## Task 3: A partner tee time's price

**Files:**
- Create: `src/lib/golf/partner/pricing.ts`
- Test: `src/__tests__/golfPartner.pricing.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, it, expect } from 'vitest';
import { partnerPrice } from '@/lib/golf/partner/pricing';
import { partnerTeeTime } from './golfPartner.fixtures';

/**
 * What a party pays the partner (spec §6.8): the dearest tier, plus each required add-on paid online
 * (a shared one by its share), plus the odd player's surcharge; what is paid at the course is listed,
 * not added. No fee of ours.
 */

describe('partnerPrice', () => {
    it('is the tier alone when the cart is in it, with the caddie paid at the course listed apart', () => {
        expect(partnerPrice(partnerTeeTime(), 2, 'MYR')).toEqual({
            perPlayer: 230, partyTotal: 460, priceGroups: [],
            payAtCourse: [{ label: 'Caddy', amount: 90, sharedBy: 2 }],
        });
    });

    it("adds the odd player's surcharge for an odd-sized party", () => {
        expect(partnerPrice(partnerTeeTime(), 3, 'MYR').partyTotal).toBe(790);
        expect(partnerPrice(partnerTeeTime(), 1, 'MYR').partyTotal).toBe(330);
        expect(partnerPrice(partnerTeeTime({ oddPlayerSurcharge: null }), 3, 'MYR').partyTotal).toBe(690);
    });

    it('adds each required add-on paid online, per player', () => {
        const teeTime = partnerTeeTime({
            tiers: [{ label: 'Green Fee', amount: 3400 }],
            addOns: [
                { label: 'Golf Cart', payment: 'online', required: true, amount: 700, sharedBy: 1 },
                { label: 'Caddy', payment: 'online', required: true, amount: 350, sharedBy: 1 },
            ],
            oddPlayerSurcharge: null,
        });
        expect(partnerPrice(teeTime, 2, 'THB')).toMatchObject({ perPlayer: 4450, partyTotal: 8900, payAtCourse: [] });
    });

    it('counts a shared online add-on by its share', () => {
        const teeTime = partnerTeeTime({
            addOns: [{ label: 'Buggy', payment: 'online', required: true, amount: 200, sharedBy: 2 }],
            oddPlayerSurcharge: 100,
        });
        expect(partnerPrice(teeTime, 3, 'MYR')).toMatchObject({ perPlayer: 330, partyTotal: 1090 });
    });

    it('leaves out optional add-ons, and what costs nothing at the course', () => {
        const teeTime = partnerTeeTime({
            addOns: [
                { label: 'Range balls', payment: 'online', required: false, amount: 30, sharedBy: 1 },
                { label: 'Locker', payment: 'at_course', required: true, amount: 0, sharedBy: 1 },
            ],
        });
        expect(partnerPrice(teeTime, 2, 'MYR')).toMatchObject({ perPlayer: 230, payAtCourse: [] });
    });

    it("quotes the dearest of several prices — a visitor's — and lists them all", () => {
        const teeTime = partnerTeeTime({
            tiers: [{ label: 'Resident', amount: 3000 }, { label: 'Visitor', amount: 3400 }],
            addOns: [{ label: 'Golf Cart', payment: 'online', required: true, amount: 700, sharedBy: 1 }],
        });
        expect(partnerPrice(teeTime, 2, 'THB')).toMatchObject({
            perPlayer: 4100,
            priceGroups: [{ label: 'Resident', perPlayer: 3700 }, { label: 'Visitor', perPlayer: 4100 }],
        });
    });

    it("rounds to the currency's own unit", () => {
        const teeTime = partnerTeeTime({
            tiers: [{ label: 'Green Fee', amount: 2200000 }],
            addOns: [{ label: 'Buggy', payment: 'online', required: true, amount: 333333, sharedBy: 2 }],
            oddPlayerSurcharge: null,
        });
        expect(partnerPrice(teeTime, 2, 'VND').perPlayer).toBe(2366667);
    });
});
```

- [ ] **Step 2: Run it to see it fail**

Run: `npx vitest run src/__tests__/golfPartner.pricing.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Write `src/lib/golf/partner/pricing.ts`**

```ts
import { roundToCurrency } from '@/lib/pricing';
import type { PartnerTeeTime } from '@/lib/golf/partner/types';

/** A party's price for a partner's tee time, in the course's currency. */
export interface PartnerPrice {
    perPlayer:   number;
    partyTotal:  number;
    /** Every tier, when there is more than one (residents and visitors). Empty otherwise. */
    priceGroups: { label: string; perPlayer: number }[];
    /** Required, paid at the course on the day: listed, never added. */
    payAtCourse: { label: string; amount: number; sharedBy: number | null }[];
}

/**
 * What a party pays the partner for a tee time (spec §6.8). Per player: the dearest tier — where
 * residents pay less, a visitor pays the most, and every tier is listed — plus each required add-on
 * paid online, a shared one (a cart for two) counting its share. The party pays that per player, plus
 * the course's surcharge for an odd-sized party's player alone on a shared cart. Included add-ons are in
 * the tier already; optional ones are the golfer's to add on the partner's site; those paid at the
 * course are listed. Nothing of ours is added: this is the partner's price.
 */
export function partnerPrice(teeTime: PartnerTeeTime, players: number, currency: string): PartnerPrice {
    const online = teeTime.addOns
        .filter((a) => a.required && a.payment === 'online')
        .reduce((sum, a) => sum + a.amount / a.sharedBy, 0);
    const perPlayer = roundToCurrency(Math.max(...teeTime.tiers.map((t) => t.amount)) + online, currency);
    const odd = players % 2 === 1 && teeTime.oddPlayerSurcharge ? teeTime.oddPlayerSurcharge : 0;
    return {
        perPlayer,
        partyTotal:  roundToCurrency(perPlayer * players + odd, currency),
        priceGroups: teeTime.tiers.length > 1
            ? teeTime.tiers.map((t) => ({ label: t.label, perPlayer: roundToCurrency(t.amount + online, currency) }))
            : [],
        payAtCourse: teeTime.addOns
            .filter((a) => a.required && a.payment === 'at_course' && a.amount > 0)
            .map((a) => ({ label: a.label, amount: a.amount, sharedBy: a.sharedBy > 1 ? a.sharedBy : null })),
    };
}
```

- [ ] **Step 4: Run the test to see it pass**

Run: `npx vitest run src/__tests__/golfPartner.pricing.test.ts`
Expected: PASS. (If the VND case fails, check `ZERO_DECIMAL_CURRENCIES` in `src/lib/pricing.ts` includes `vnd`; adjust the test's currency to one it lists, e.g. `KRW`, rather than the rule.)

- [ ] **Step 5: Commit**

```powershell
git add src/lib/golf/partner/pricing.ts src/__tests__/golfPartner.pricing.test.ts
git commit -m "feat(golf): price a partner's tee time for a party" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

## Task 4: The Deemples client

**Files:**
- Create: `src/lib/golf/partner/deemples.ts`
- Test: `src/__tests__/golfPartner.deemples.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const log = vi.hoisted(() => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn() }));
vi.mock('@/lib/logger', () => ({ logger: log }));

import { DeemplesProvider, PAUSE_MS, deemplesToken } from '@/lib/golf/partner/deemples';
import { deemplesCourse, deemplesTeeTime, oddPlayerSurcharge, partnerCourse } from './golfPartner.fixtures';

/**
 * Deemples' partner API, read only (spec §4, §6.3): every call signed for the UTC day, answers read
 * item by item, one 401 retried, refusals paused. Made-up keys and answers throughout.
 */

const SETTINGS = { apiUrl: 'https://api.example/', siteUrl: 'https://site.example', origin: 'v2.cheapestgo.com', publicKey: 'public-1', secretKey: 'secret-1' };
// HMAC-SHA256 under 'secret-1' of 'public-1-23-12-2026' and of 'public-1-24-12-2026', in hex.
const TOKEN_23 = 'da98eb49e3364e261c3dc0c85d9770b6836cacce68bc17125063e59624e82c1b';
const TOKEN_24 = 'b43cbc8cda1626d20ce4b2309877829cc20383365c146448f394c65860c52a36';

const json = (body: unknown, init: ResponseInit = {}) => new Response(JSON.stringify(body), init);
const ok = (data: unknown) => json({ status: true, message: 'Success!', status_code: 200, data });
const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>();
const signal = new AbortController().signal;

let provider: DeemplesProvider;
beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-23T10:00:00Z'));
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
    provider = new DeemplesProvider(SETTINGS);
});
afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
});

describe('deemplesToken', () => {
    it("signs the public key and today's date in UTC, in hex", () => {
        expect(deemplesToken('public-1', 'secret-1', new Date('2026-12-23T00:00:00Z'))).toBe(TOKEN_23);
        expect(deemplesToken('public-1', 'secret-1', new Date('2026-12-24T00:00:00Z'))).toBe(TOKEN_24);
    });

    it('goes by the UTC date: 07:30 on 24 December in Manila is still the 23rd', () => {
        expect(deemplesToken('public-1', 'secret-1', new Date('2026-12-23T23:30:00Z'))).toBe(TOKEN_23);
    });
});

describe('asking Deemples', () => {
    it('signs each call and says where it comes from', async () => {
        fetchMock.mockResolvedValue(ok({ courses: [] }));
        await provider.courses(signal);
        const [url, init] = fetchMock.mock.calls[0];
        expect(url).toBe('https://api.example/api/partners/v1/courses');
        expect(init?.headers).toEqual({ accept: 'application/json', origin: 'v2.cheapestgo.com', 'access-token': TOKEN_23 });
        expect(init?.signal).toBe(signal);
    });

    it('reads every course it can, and says why it dropped the others', async () => {
        fetchMock.mockResolvedValue(ok({ courses: [
            deemplesCourse(),
            deemplesCourse({ id: 'c-2', name: 'No Currency', currency: null }),
            deemplesCourse({ id: 'c-3', name: 'Half Hour Club', course_time_zone: '+5:30' }),
        ] }));
        const out = await provider.courses(signal);
        expect(out.courses).toEqual([partnerCourse({ createdAt: '2026-12-23T10:00:00.000Z', updatedAt: '2026-12-23T10:00:00.000Z' })]);
        expect(out.dropped).toEqual([
            { id: 'c-2', name: 'No Currency', reason: 'unreadable', detail: 'currency' },
            { id: 'c-3', name: 'Half Hour Club', reason: 'unreadable_time_zone', detail: '+5:30' },
        ]);
    });

    it("asks for a month's open days and keeps the readable ones", async () => {
        fetchMock.mockResolvedValue(ok({
            course: { course_id: 'c-1', course_name: 'Palm Ridge Golf Club' },
            available_dates: [
                { price: '230', currency: 'MYR', date: '2026-12-24', is_public_holiday: 0 },
                { price: '1,030', currency: 'MYR', date: '2026-12-26', is_public_holiday: 1 },
                { price: '230', currency: 'MYR', date: 'soon' },
            ],
        }));
        expect(await provider.openDays('c-1', '2026-12', signal)).toEqual([{ date: '2026-12-24', price: 230 }, { date: '2026-12-26', price: 1030 }]);
        expect(fetchMock.mock.calls[0][0]).toBe('https://api.example/api/partners/v1/courses/c-1/tee-times/available-dates?month=2026-12');
    });

    it("asks for a day's tee times, in time order, with the surcharge for their holes", async () => {
        fetchMock.mockResolvedValue(ok({
            course: { course_id: 'c-1', course_name: 'Palm Ridge Golf Club', currency: 'MYR' },
            tee_times: [
                deemplesTeeTime({ id: 102, time: '13:50:00' }),
                deemplesTeeTime({ id: 101, time: '08:50:00' }),
                deemplesTeeTime({ id: 103, prices: [] }),
            ],
            single_rider_surcharges: [oddPlayerSurcharge()],
        }));
        const out = await provider.day('c-1', '2026-12-24', signal);
        expect(fetchMock.mock.calls[0][0]).toBe('https://api.example/api/partners/v2/courses/c-1/tee-times?date=2026-12-24');
        expect(out.day.currency).toBe('MYR');
        expect(out.day.teeTimes.map((t) => [t.id, t.time, t.oddPlayerSurcharge])).toEqual([['101', '08:50', 100], ['102', '13:50', 100]]);
        expect(out.dropped).toEqual([{ id: '103', name: '08:50', reason: 'no_price' }]);
    });

    it('fails on an answer that says it failed', async () => {
        fetchMock.mockResolvedValue(json({ status: false, message: 'Request not found.', data: [] }));
        await expect(provider.courses(signal)).rejects.toThrow('Request not found.');
    });
});

describe('when Deemples refuses', () => {
    it('signs again and retries once after a 401: a token made just before UTC midnight', async () => {
        fetchMock.mockResolvedValueOnce(json({}, { status: 401 })).mockResolvedValueOnce(ok({ courses: [] }));
        await expect(provider.courses(signal)).resolves.toEqual({ courses: [], dropped: [] });
        expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it.each([[[401, 401]], [[403]], [[429]]])('stops asking for a minute after %j, and says so', async (statuses) => {
        log.warn.mockClear();
        for (const status of statuses) fetchMock.mockResolvedValueOnce(json({}, { status }));
        await expect(provider.courses(signal)).rejects.toThrow(`answered ${statuses[statuses.length - 1]}`);
        expect(provider.pausedUntilDate()).toEqual(new Date(Date.now() + PAUSE_MS));
        expect(log.warn).toHaveBeenCalledWith('[golf-partner] paused', expect.objectContaining({ status: statuses[statuses.length - 1] }));
        expect(JSON.stringify(log.warn.mock.calls)).not.toMatch(/secret-1|public-1|[0-9a-f]{64}/);

        fetchMock.mockClear();
        await expect(provider.courses(signal)).rejects.toThrow('not asking yet');
        expect(fetchMock).not.toHaveBeenCalled();

        vi.setSystemTime(Date.now() + PAUSE_MS);
        fetchMock.mockResolvedValue(ok({ courses: [] }));
        await expect(provider.courses(signal)).resolves.toEqual({ courses: [], dropped: [] });
    });

    it('does not pause for a server error', async () => {
        fetchMock.mockResolvedValueOnce(json({}, { status: 502 }));
        await expect(provider.courses(signal)).rejects.toThrow('answered 502');
        expect(provider.pausedUntilDate()).toBeNull();
    });
});
```

- [ ] **Step 2: Run it to see it fail**

Run: `npx vitest run src/__tests__/golfPartner.deemples.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Write `src/lib/golf/partner/deemples.ts`**

```ts
import { createHmac } from 'node:crypto';
import { z } from 'zod';
import { logger } from '@/lib/logger';
import {
    DeemplesCourse, DeemplesOddPlayerSurcharge, DeemplesOpenDay, DeemplesTeeTime,
    toOpenDay, toPartnerCourse, toPartnerTeeTime, withUniqueSlugs,
} from '@/lib/golf/partner/normalize';
import type { DroppedItem, GolfPartnerProvider, PartnerCourse, PartnerDay, PartnerOpenDay } from '@/lib/golf/partner/types';

/**
 * Deemples' partner API (GOLF_PARTNER=deemples), read calls only: the golfer books and pays on
 * deemples.com (app-v2 spec 2026-12-23-golf-deemples-partner §4). Server to server: the secret key
 * signs each call's token and neither ever leaves this process or reaches a log.
 *
 *   GET /api/partners/v1/courses
 *   GET /api/partners/v1/courses/{id}/tee-times/available-dates?month=YYYY-MM
 *   GET /api/partners/v2/courses/{id}/tee-times?date=YYYY-MM-DD
 *
 * Every call carries `origin`, the host Deemples registered for our keys, and `access-token`: an
 * HMAC-SHA256 in hex of "{public key}-{DD-MM-YYYY}" under the secret key, the date being today's in UTC.
 * It changes at UTC midnight, so a call signed just before may be refused just after: one 401 is tried
 * again with a fresh token. A refusal after that (401, 403, 429) pauses every call for PAUSE_MS.
 * Answers come as { status, message, data }; `status: false` is a failure.
 */
export const PAUSE_MS = 60_000;

export interface DeemplesSettings {
    apiUrl:    string;
    siteUrl:   string;
    origin:    string;
    publicKey: string;
    secretKey: string;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** The day's token: hex HMAC-SHA256 of "{public}-{DD-MM-YYYY}" (UTC) under the secret key. */
export function deemplesToken(publicKey: string, secretKey: string, now: Date): string {
    const day = `${pad(now.getUTCDate())}-${pad(now.getUTCMonth() + 1)}-${now.getUTCFullYear()}`;
    return createHmac('sha256', secretKey).update(`${publicKey}-${day}`).digest('hex');
}

const Envelope = z.object({ status: z.boolean(), message: z.string().nullish(), data: z.unknown() });
const CoursesData = z.object({ courses: z.array(z.unknown()) });
const OpenDaysData = z.object({ available_dates: z.array(z.unknown()) });
const DayData = z.object({
    course:                  z.object({ currency: z.string().regex(/^[A-Z]{3}$/) }),
    tee_times:               z.array(z.unknown()),
    single_rider_surcharges: z.array(z.unknown()).nullish(),
});

export class DeemplesProvider implements GolfPartnerProvider {
    readonly partner = 'deemples' as const;
    readonly mode = 'live' as const;

    private pausedUntil = 0;

    constructor(private readonly settings: DeemplesSettings) {}

    get siteUrl(): string {
        return this.settings.siteUrl;
    }

    async courses(signal: AbortSignal): Promise<{ courses: PartnerCourse[]; dropped: DroppedItem[] }> {
        const { courses: entries } = CoursesData.parse(await this.get('/api/partners/v1/courses', signal));
        const fetchedAt = new Date().toISOString();
        const courses: PartnerCourse[] = [];
        const dropped: DroppedItem[] = [];
        for (const entry of entries) {
            const parsed = DeemplesCourse.safeParse(entry);
            if (!parsed.success) {
                dropped.push({ ...namedIn(entry), reason: 'unreadable', detail: issuePaths(parsed.error) });
                continue;
            }
            const read = toPartnerCourse(parsed.data, this.settings.siteUrl, fetchedAt);
            if (read.ok) courses.push(read.value);
            else dropped.push(read.dropped);
        }
        return { courses: withUniqueSlugs(courses), dropped };
    }

    async openDays(courseId: string, month: string, signal: AbortSignal): Promise<PartnerOpenDay[]> {
        const path = `/api/partners/v1/courses/${encodeURIComponent(courseId)}/tee-times/available-dates?month=${month}`;
        const { available_dates: entries } = OpenDaysData.parse(await this.get(path, signal));
        return entries.flatMap((entry) => {
            const parsed = DeemplesOpenDay.safeParse(entry);
            const day = parsed.success ? toOpenDay(parsed.data) : null;
            return day ? [day] : [];
        });
    }

    async day(courseId: string, date: string, signal: AbortSignal): Promise<{ day: PartnerDay; dropped: DroppedItem[] }> {
        const path = `/api/partners/v2/courses/${encodeURIComponent(courseId)}/tee-times?date=${date}`;
        const data = DayData.parse(await this.get(path, signal));
        const surcharges = (data.single_rider_surcharges ?? []).flatMap((s) => {
            const parsed = DeemplesOddPlayerSurcharge.safeParse(s);
            return parsed.success ? [parsed.data] : [];
        });
        const day: PartnerDay = { currency: data.course.currency, teeTimes: [] };
        const dropped: DroppedItem[] = [];
        for (const entry of data.tee_times) {
            const parsed = DeemplesTeeTime.safeParse(entry);
            if (!parsed.success) {
                dropped.push({ ...namedIn(entry), reason: 'unreadable', detail: issuePaths(parsed.error) });
                continue;
            }
            const read = toPartnerTeeTime(parsed.data, surcharges);
            if (read.ok) day.teeTimes.push(read.value);
            else dropped.push(read.dropped);
        }
        day.teeTimes.sort((a, b) => a.time.localeCompare(b.time));
        return { day, dropped };
    }

    /** When Deemples last refused us, the time it may be asked again; null when it may be now. */
    pausedUntilDate(): Date | null {
        return Date.now() < this.pausedUntil ? new Date(this.pausedUntil) : null;
    }

    private async get(path: string, signal: AbortSignal): Promise<unknown> {
        const what = path.split('?')[0];
        if (Date.now() < this.pausedUntil) throw new Error('Deemples refused us a moment ago; not asking yet');
        let res = await this.ask(path, signal);
        if (res.status === 401) res = await this.ask(path, signal);
        if (!res.ok) {
            if ([401, 403, 429].includes(res.status)) {
                this.pausedUntil = Date.now() + PAUSE_MS;
                logger.warn('[golf-partner] paused', { status: res.status, call: what, seconds: PAUSE_MS / 1000 });
            }
            throw new Error(`Deemples ${what} answered ${res.status}`);
        }
        const body = Envelope.parse(await res.json());
        if (!body.status) throw new Error(`Deemples ${what} said: ${body.message ?? 'no'}`);
        return body.data;
    }

    private ask(path: string, signal: AbortSignal): Promise<Response> {
        const { apiUrl, origin, publicKey, secretKey } = this.settings;
        return fetch(`${apiUrl.replace(/\/+$/, '')}${path}`, {
            headers: { accept: 'application/json', origin, 'access-token': deemplesToken(publicKey, secretKey, new Date()) },
            signal,
        });
    }
}

/** The id and name of an entry we could not read, when it has them as words. */
function namedIn(entry: unknown): Pick<DroppedItem, 'id' | 'name'> {
    const fields = (typeof entry === 'object' && entry !== null ? entry : {}) as Record<string, unknown>;
    const text = (v: unknown) => ((typeof v === 'string' || typeof v === 'number') && String(v).trim() !== '' ? String(v).trim() : null);
    return { id: text(fields.id), name: text(fields.name) ?? text(fields.time) };
}

const issuePaths = (err: z.ZodError) => err.issues.map((i) => i.path.join('.')).join(', ');
```

Note the dropped tee time's name in the test: `namedIn` is only used for entries that fail to parse. The fixture's `prices: []` parses and is dropped by `toPartnerTeeTime` as `no_price`, named by its time — so the test expects `{ id: '103', name: '08:50', reason: 'no_price' }`.

- [ ] **Step 4: Run the test to see it pass**

Run: `npx vitest run src/__tests__/golfPartner.deemples.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```powershell
git add src/lib/golf/partner/deemples.ts src/__tests__/golfPartner.deemples.test.ts
git commit -m "feat(golf): Deemples partner API client, signed per UTC day" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

## Task 5: The made-up partner, and picking a provider

**Files:**
- Create: `src/lib/golf/partner/mock.ts`
- Create: `src/lib/golf/partner/provider.ts`
- Test: `src/__tests__/golfPartner.provider.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const cfg = vi.hoisted(() => ({
    NODE_ENV: 'development' as string,
    GOLF_PARTNER: 'off' as 'off' | 'deemples' | 'mock',
    DEEMPLES_API_URL: undefined as string | undefined,
    DEEMPLES_SITE_URL: undefined as string | undefined,
    DEEMPLES_ORIGIN: undefined as string | undefined,
    DEEMPLES_PUBLIC_KEY: undefined as string | undefined,
    DEEMPLES_SECRET_KEY: undefined as string | undefined,
}));
vi.mock('@/config', () => ({ config: cfg }));
const log = vi.hoisted(() => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn() }));
vi.mock('@/lib/logger', () => ({ logger: log }));

import { golfPartner, resetGolfPartner } from '@/lib/golf/partner/provider';
import { DeemplesProvider } from '@/lib/golf/partner/deemples';
import { MockGolfPartner } from '@/lib/golf/partner/mock';

const LIVE = {
    GOLF_PARTNER: 'deemples' as const, DEEMPLES_API_URL: 'https://api.example', DEEMPLES_SITE_URL: 'https://site.example',
    DEEMPLES_ORIGIN: 'v2.cheapestgo.com', DEEMPLES_PUBLIC_KEY: 'public-1', DEEMPLES_SECRET_KEY: 'secret-1',
};

beforeEach(() => {
    Object.assign(cfg, {
        NODE_ENV: 'development', GOLF_PARTNER: 'off', DEEMPLES_API_URL: undefined, DEEMPLES_SITE_URL: undefined,
        DEEMPLES_ORIGIN: undefined, DEEMPLES_PUBLIC_KEY: undefined, DEEMPLES_SECRET_KEY: undefined,
    });
    vi.stubEnv('BRAND_NAME', 'CheapestGo');
    log.warn.mockReset();
    resetGolfPartner();
});
afterEach(() => vi.unstubAllEnvs());

describe('golfPartner', () => {
    it('is none when partner courses are off, the default', () => {
        expect(golfPartner()).toBeNull();
        expect(log.warn).not.toHaveBeenCalled();
    });

    it('is Deemples with every setting, the same one each time', () => {
        Object.assign(cfg, LIVE);
        const provider = golfPartner();
        expect(provider).toBeInstanceOf(DeemplesProvider);
        expect(provider).toMatchObject({ partner: 'deemples', mode: 'live' });
        expect(golfPartner()).toBe(provider);
    });

    it.each(['DEEMPLES_API_URL', 'DEEMPLES_SITE_URL', 'DEEMPLES_ORIGIN', 'DEEMPLES_PUBLIC_KEY', 'DEEMPLES_SECRET_KEY'])(
        'is none without %s, and says so once without saying any value', (missing) => {
            Object.assign(cfg, LIVE, { [missing]: undefined });
            expect(golfPartner()).toBeNull();
            expect(golfPartner()).toBeNull();
            expect(log.warn).toHaveBeenCalledTimes(1);
            expect(JSON.stringify(log.warn.mock.calls)).not.toMatch(/public-1|secret-1/);
        },
    );

    it('is none for an address that is not https', () => {
        Object.assign(cfg, LIVE, { DEEMPLES_API_URL: 'http://api.example' });
        expect(golfPartner()).toBeNull();
    });

    it.each(['AirangGo', 'GeomeeGo'])('is none on %s: partner courses are CheapestGo only (ADR-0007)', (brand) => {
        Object.assign(cfg, LIVE);
        vi.stubEnv('BRAND_NAME', brand);
        expect(golfPartner()).toBeNull();
        expect(log.warn).toHaveBeenCalledWith(expect.stringContaining('ADR-0007'));
    });

    it('is the made-up one when asked for, with a site for its Book links', () => {
        Object.assign(cfg, { GOLF_PARTNER: 'mock', DEEMPLES_SITE_URL: 'https://site.example' });
        expect(golfPartner()).toBeInstanceOf(MockGolfPartner);
        expect(golfPartner()).toMatchObject({ partner: 'deemples', mode: 'mock', siteUrl: 'https://site.example' });
    });

    it('is none for the made-up one without a site, so its links never reach the real deemples.com', () => {
        cfg.GOLF_PARTNER = 'mock';
        expect(golfPartner()).toBeNull();
        expect(log.warn).toHaveBeenCalledWith(expect.stringContaining('DEEMPLES_SITE_URL'));
    });

    it('warns when the made-up one runs in production', () => {
        Object.assign(cfg, { NODE_ENV: 'production', GOLF_PARTNER: 'mock', DEEMPLES_SITE_URL: 'https://site.example' });
        golfPartner();
        expect(log.warn).toHaveBeenCalledWith(expect.stringContaining('made up'));
    });
});

describe('the made-up partner', () => {
    const mock = new MockGolfPartner('https://site.example');
    const signal = new AbortController().signal;

    it('has four courses: two in Malaysia, one in Thailand, and an indoor venue with no city', async () => {
        const { courses } = await mock.courses(signal);
        expect(courses.map((c) => [c.name, c.country, c.venue])).toEqual(expect.arrayContaining([
            ['Palm Ridge Golf Club', 'Malaysia', 'course'],
            ['River Hills Country Club', 'Thailand', 'course'],
            ['Lotus Bay Golf Resort', 'Malaysia', 'course'],
            ['Swing Lab Indoor Golf', 'Malaysia', 'indoor'],
        ]));
        expect(courses.find((c) => c.venue === 'indoor')?.city).toBe('');
        expect(courses.every((c) => c.partner.bookUrl.startsWith('https://site.example/'))).toBe(true);
    });

    it('is closed on Mondays, and the same day always has the same tee times', async () => {
        expect((await mock.day('mock-palm-ridge', '2026-12-28', signal)).day.teeTimes).toEqual([]); // a Monday
        const tuesday = await mock.day('mock-palm-ridge', '2026-12-29', signal);
        expect(tuesday.day.teeTimes.length).toBeGreaterThan(3);
        expect(await mock.day('mock-palm-ridge', '2026-12-29', signal)).toEqual(tuesday);
        expect((await mock.openDays('mock-palm-ridge', '2026-12', signal)).map((d) => d.date)).not.toContain('2026-12-28');
    });

    it('has a course whose tee times always fail, so the error state can be seen', async () => {
        await expect(mock.day('mock-lotus-bay', '2026-12-29', signal)).rejects.toThrow('made to fail');
    });

    it("lists each open day at the day's cheapest price per player, as Deemples does", async () => {
        const [first] = await mock.openDays('mock-river-hills', '2026-12', signal);
        expect(first.price).toBe(4450);
    });
});
```

- [ ] **Step 2: Run it to see it fail**

Run: `npx vitest run src/__tests__/golfPartner.provider.test.ts`
Expected: FAIL — modules not found.

- [ ] **Step 3: Write `src/lib/golf/partner/mock.ts`**

```ts
import { dayOfWeek } from '@/lib/golf/time';
import { toPartnerCourse, withUniqueSlugs, type DeemplesCourse } from '@/lib/golf/partner/normalize';
import type {
    DroppedItem, GolfPartnerProvider, PartnerAddOn, PartnerCourse, PartnerDay, PartnerOpenDay, PartnerTeeTime, PartnerTier,
} from '@/lib/golf/partner/types';

/**
 * Made-up partner courses for local work and QA (GOLF_PARTNER=mock), so the golf pages can be worked
 * on without Deemples' keys. Calls no one; the same day always has the same tee times; read through
 * the same mapping as Deemples' own (normalize.ts), so the pages see what they would see.
 *
 *   Palm Ridge Golf Club (Kuala Lumpur)  two players at least; a cart for two in the price, an odd
 *                                        player's surcharge, and a caddie paid at the course
 *   River Hills Country Club (Bangkok)   cart and caddie paid online; residents and visitors priced apart
 *   Lotus Bay Golf Resort (Johor Bahru)  its tee times always fail, so the error state can be seen
 *   Swing Lab Indoor Golf                simulator bays, no city
 *
 * Closed on Mondays. No photos, so Book goes to the country's home page on DEEMPLES_SITE_URL.
 */
interface Made {
    raw:                DeemplesCourse;
    tiers:              PartnerTier[];
    addOns:             PartnerAddOn[];
    holes:              number;
    minPlayers:         number;
    oddPlayerSurcharge: number | null;
    note:               string | null;
    fails?:             boolean;
}

const course = (id: string, name: string, code: string, city: string | null, currency: string, from: number, type = 'standard'): DeemplesCourse => ({
    id, name, city, country: null, country_code: code, currency,
    location: city ? `1 Fairway Road, ${city}` : null,
    approximate_price: String(from),
    course_time_zone: code === 'TH' ? '+7' : '+8',
    course_type: type,
    image: [],
    course_facilities: { caddies: { value: type === 'standard' }, buggies: { value: type === 'standard' }, driving_range: { value: true } },
});

const MADE: Made[] = [
    {
        raw: course('mock-palm-ridge', 'Palm Ridge Golf Club', 'MY', 'Kuala Lumpur', 'MYR', 230),
        tiers: [{ label: 'Green Fee', amount: 230 }],
        addOns: [
            { label: 'Buggy', payment: 'included', required: true, amount: 200, sharedBy: 2 },
            { label: 'Caddy', payment: 'at_course', required: true, amount: 90, sharedBy: 2 },
        ],
        holes: 18, minPlayers: 2, oddPlayerSurcharge: 100,
        note: 'Green fee, buggy and insurance included.\nOne caddy per buggy, paid at the course.',
    },
    {
        raw: course('mock-river-hills', 'River Hills Country Club', 'TH', 'Bangkok', 'THB', 4450),
        tiers: [{ label: 'Resident', amount: 3000 }, { label: 'Visitor', amount: 3400 }],
        addOns: [
            { label: 'Golf Cart', payment: 'online', required: true, amount: 700, sharedBy: 1 },
            { label: 'Caddy', payment: 'online', required: true, amount: 350, sharedBy: 1 },
        ],
        holes: 18, minPlayers: 1, oddPlayerSurcharge: null, note: null,
    },
    {
        raw: course('mock-lotus-bay', 'Lotus Bay Golf Resort', 'MY', 'Johor Bahru', 'MYR', 180),
        tiers: [{ label: 'Green Fee', amount: 180 }], addOns: [],
        holes: 18, minPlayers: 1, oddPlayerSurcharge: null, note: null, fails: true,
    },
    {
        raw: course('mock-swing-lab', 'Swing Lab Indoor Golf', 'MY', null, 'MYR', 40, 'indoorGolf'),
        tiers: [{ label: 'Bay Rental', amount: 40 }], addOns: [],
        holes: 0, minPlayers: 1, oddPlayerSurcharge: null, note: 'No limit on players per bay.',
    },
];

const TIMES = ['07:00', '07:30', '08:00', '08:30', '09:00', '13:00', '13:30'];
const find = (courseId: string) => MADE.find((m) => m.raw.id === courseId);
const MONDAY = 1;

export class MockGolfPartner implements GolfPartnerProvider {
    readonly partner = 'deemples' as const;
    readonly mode = 'mock' as const;

    constructor(readonly siteUrl: string) {}

    async courses(): Promise<{ courses: PartnerCourse[]; dropped: DroppedItem[] }> {
        const fetchedAt = new Date().toISOString();
        const courses = MADE.flatMap(({ raw }) => {
            const read = toPartnerCourse(raw, this.siteUrl, fetchedAt);
            return read.ok ? [read.value] : [];
        });
        return { courses: withUniqueSlugs(courses), dropped: [] };
    }

    async openDays(courseId: string, month: string): Promise<PartnerOpenDay[]> {
        const made = find(courseId);
        if (!made) return [];
        const [y, m] = month.split('-').map(Number);
        const length = new Date(Date.UTC(y, m, 0)).getUTCDate();
        const online = made.addOns.filter((a) => a.required && a.payment === 'online').reduce((sum, a) => sum + a.amount / a.sharedBy, 0);
        const price = Math.max(...made.tiers.map((t) => t.amount)) + online;
        return Array.from({ length }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`)
            .filter((date) => dayOfWeek(date) !== MONDAY)
            .map((date) => ({ date, price }));
    }

    async day(courseId: string, date: string): Promise<{ day: PartnerDay; dropped: DroppedItem[] }> {
        const made = find(courseId);
        if (made?.fails) throw new Error(`Mock: ${made.raw.name} is made to fail`);
        if (!made || dayOfWeek(date) === MONDAY) return { day: { currency: made?.raw.currency ?? 'MYR', teeTimes: [] }, dropped: [] };
        const teeTimes: PartnerTeeTime[] = TIMES.map((time, i) => ({
            id: `${made.raw.id}-${date}-${time.replace(':', '')}`,
            time,
            holes: made.holes,
            spotsLeft: 4 - (i % 3),
            minPlayers: made.minPlayers,
            tiers: made.tiers,
            addOns: made.addOns,
            oddPlayerSurcharge: made.oddPlayerSurcharge,
            note: made.note,
        }));
        return { day: { currency: made.raw.currency, teeTimes }, dropped: [] };
    }
}
```

- [ ] **Step 4: Write `src/lib/golf/partner/provider.ts`**

```ts
import { config } from '@/config';
import { currentBrandName } from '@/lib/brand';
import { logger } from '@/lib/logger';
import { DeemplesProvider } from '@/lib/golf/partner/deemples';
import { MockGolfPartner } from '@/lib/golf/partner/mock';
import type { GolfPartnerProvider } from '@/lib/golf/partner/types';

/** One for the life of the process: it holds the pause after a refusal. */
let deemples: DeemplesProvider | null = null;
let warned = false;

function warnOnce(message: string): void {
    if (warned) return;
    warned = true;
    logger.warn(message);
}

/** An https address without its trailing slash; null for anything else. */
function httpsUrl(raw: string | undefined): string | null {
    if (!raw?.trim()) return null;
    try {
        const url = new URL(raw.trim());
        return url.protocol === 'https:' ? url.toString().replace(/\/+$/, '') : null;
    } catch {
        return null;
    }
}

/**
 * Where partner courses come from, or null for none, and then the storefront shows our own courses
 * only: GOLF_PARTNER `off` (the default); any brand but CheapestGo (ADR-0007); `mock` without
 * DEEMPLES_SITE_URL (its Book links must not reach the real deemples.com); `deemples` without every
 * DEEMPLES_* setting, or with an address that is not https. A setting that cannot work is said once.
 */
export function golfPartner(): GolfPartnerProvider | null {
    if (config.GOLF_PARTNER === 'off') return null;
    const brand = currentBrandName();
    if (brand !== 'CheapestGo') {
        warnOnce(`[golf-partner] GOLF_PARTNER=${config.GOLF_PARTNER} on ${brand}: partner courses are CheapestGo's only (ADR-0007)`);
        return null;
    }
    const siteUrl = httpsUrl(config.DEEMPLES_SITE_URL);
    if (config.GOLF_PARTNER === 'mock') {
        if (!siteUrl) {
            warnOnce('[golf-partner] GOLF_PARTNER=mock without an https DEEMPLES_SITE_URL: no partner courses');
            return null;
        }
        if (config.NODE_ENV === 'production') warnOnce('[golf-partner] GOLF_PARTNER=mock in production: the partner courses are made up');
        return new MockGolfPartner(siteUrl);
    }
    const apiUrl = httpsUrl(config.DEEMPLES_API_URL);
    const origin = config.DEEMPLES_ORIGIN?.trim();
    const publicKey = config.DEEMPLES_PUBLIC_KEY?.trim();
    const secretKey = config.DEEMPLES_SECRET_KEY?.trim();
    if (!apiUrl || !siteUrl || !origin || !publicKey || !secretKey) {
        warnOnce('[golf-partner] GOLF_PARTNER=deemples needs an https DEEMPLES_API_URL and DEEMPLES_SITE_URL, DEEMPLES_ORIGIN, DEEMPLES_PUBLIC_KEY and DEEMPLES_SECRET_KEY: no partner courses');
        return null;
    }
    deemples ??= new DeemplesProvider({ apiUrl, siteUrl, origin, publicKey, secretKey });
    return deemples;
}

/** For tests. */
export function resetGolfPartner(): void {
    deemples = null;
    warned = false;
}
```

- [ ] **Step 5: Run the test to see it pass**

Run: `npx vitest run src/__tests__/golfPartner.provider.test.ts`
Expected: PASS.

- [ ] **Step 6: Commit**

```powershell
git add src/lib/golf/partner/mock.ts src/lib/golf/partner/provider.ts src/__tests__/golfPartner.provider.test.ts
git commit -m "feat(golf): pick the golf partner, CheapestGo only, with a made-up one for local work" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

## Task 6: The shared call budget

**Files:**
- Create: `src/lib/golf/partner/budget.ts`
- Test: `src/__tests__/golfPartner.budget.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, it, expect, vi, beforeEach } from 'vitest';

const redis = vi.hoisted(() => ({ incr: vi.fn(), expire: vi.fn() }));
vi.mock('@/lib/redis', () => ({ redis }));

import { CALLS_PER_MINUTE, takeCall } from '@/lib/golf/partner/budget';

/** Every api-v2 process shares one count a minute, kept under Deemples' limit (spec §6.9). */

const AT = new Date('2026-12-23T10:00:30Z');
const KEY = `golf:partner:deemples:budget:${Math.floor(AT.getTime() / 60_000)}`;

beforeEach(() => {
    redis.incr.mockReset();
    redis.expire.mockReset().mockResolvedValue(1);
});

describe('takeCall', () => {
    it("counts the call in this minute's shared count, which goes after two minutes", async () => {
        redis.incr.mockResolvedValueOnce(1);
        expect(await takeCall(AT)).toBe(true);
        expect(redis.incr).toHaveBeenCalledWith(KEY);
        expect(redis.expire).toHaveBeenCalledWith(KEY, 120);
    });

    it(`allows ${CALLS_PER_MINUTE} calls a minute between every process, and no more`, async () => {
        redis.incr.mockResolvedValueOnce(CALLS_PER_MINUTE).mockResolvedValueOnce(CALLS_PER_MINUTE + 1);
        expect(await takeCall(AT)).toBe(true);
        expect(await takeCall(AT)).toBe(false);
        expect(redis.expire).not.toHaveBeenCalled();
    });

    it('lets the call go ahead when Redis cannot be reached', async () => {
        redis.incr.mockRejectedValueOnce(new Error('Connection is closed.'));
        expect(await takeCall(AT)).toBe(true);
    });
});
```

- [ ] **Step 2: Run it to see it fail**

Run: `npx vitest run src/__tests__/golfPartner.budget.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Write `src/lib/golf/partner/budget.ts`**

```ts
import { redis } from '@/lib/redis';

/**
 * Deemples allows our keys 60 calls a minute (spec §4). Every api-v2 process counts its calls in one
 * Redis key a minute, and stops at CALLS_PER_MINUTE, which leaves room under that limit. A Redis
 * that cannot be reached does not stop a call: Deemples' own 429 still pauses us (deemples.ts).
 */
export const CALLS_PER_MINUTE = 45;

/** Whether one more call fits in this minute, counting it if it does. */
export async function takeCall(now: Date = new Date()): Promise<boolean> {
    const key = `golf:partner:deemples:budget:${Math.floor(now.getTime() / 60_000)}`;
    try {
        const used = await redis.incr(key);
        if (used === 1) await redis.expire(key, 120);
        return used <= CALLS_PER_MINUTE;
    } catch {
        return true;
    }
}
```

- [ ] **Step 4: Run the test to see it pass**

Run: `npx vitest run src/__tests__/golfPartner.budget.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```powershell
git add src/lib/golf/partner/budget.ts src/__tests__/golfPartner.budget.test.ts
git commit -m "feat(golf): share a per-minute call budget for the golf partner" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

## Task 7: Which partner courses hide behind ours

**Files:**
- Create: `src/lib/golf/partner/merge.ts`
- Test: `src/__tests__/golfPartner.merge.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, it, expect } from 'vitest';
import { visiblePartnerCourses } from '@/lib/golf/partner/merge';
import { partnerCourse } from './golfPartner.fixtures';

/** A partner course that is one of ours shows as ours (spec §6.5, rule 5). */

const ours = (slug: string, name: string, country: string) => ({ slug, name, country });

describe('visiblePartnerCourses', () => {
    it('shows every partner course that is none of ours', () => {
        const partner = [partnerCourse(), partnerCourse({ id: 'deemples:c-2', slug: 'river-hills', name: 'River Hills', country: 'Thailand' })];
        expect(visiblePartnerCourses(partner, [ours('wack-wack', 'Wack Wack', 'Philippines')])).toEqual({ visible: partner, hidden: [] });
    });

    it('hides one with the page slug of one of ours', () => {
        expect(visiblePartnerCourses([partnerCourse()], [ours('palm-ridge-golf-club', 'Palm Ridge', 'Malaysia')])).toEqual({
            visible: [],
            hidden: [{ slug: 'palm-ridge-golf-club', name: 'Palm Ridge Golf Club', because: 'slug', ours: 'palm-ridge-golf-club' }],
        });
    });

    it("hides one with the name of one of ours in the same country, however either is written", () => {
        const out = visiblePartnerCourses([partnerCourse()], [ours('palm-ridge-kl', 'PALM RIDGE  golf-club', 'malaysia')]);
        expect(out.hidden).toEqual([{ slug: 'palm-ridge-golf-club', name: 'Palm Ridge Golf Club', because: 'name', ours: 'palm-ridge-kl' }]);
    });

    it('sets accents aside when comparing names', () => {
        const theirs = partnerCourse({ slug: 'club-de-golf-senorial', name: 'Club de Golf Señorial' });
        expect(visiblePartnerCourses([theirs], [ours('senorial', 'Club de Golf Senorial', 'Malaysia')]).visible).toEqual([]);
    });

    it('keeps one with the same name in another country', () => {
        expect(visiblePartnerCourses([partnerCourse()], [ours('palm-ridge-ph', 'Palm Ridge Golf Club', 'Philippines')]).visible).toHaveLength(1);
    });
});
```

- [ ] **Step 2: Run it to see it fail**

Run: `npx vitest run src/__tests__/golfPartner.merge.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Write `src/lib/golf/partner/merge.ts`**

```ts
import type { GolfCourse } from '@/repositories/golf.repository';
import type { PartnerCourse } from '@/lib/golf/partner/types';

/** What the clash rule needs of one of our published courses. */
export type OurCourse = Pick<GolfCourse, 'slug' | 'name' | 'country'>;

/** A partner course not shown, because it is one of ours. */
export interface HiddenPartnerCourse {
    slug:    string;
    name:    string;
    because: 'slug' | 'name';
    /** The slug of ours that it is. */
    ours:    string;
}

/** A name as the clash rule compares it: accents, case, spaces and punctuation set aside. */
const nameKey = (name: string, country: string) =>
    `${name.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')}|${country.trim().toLowerCase()}`;

/**
 * The partner courses the storefront shows beside ours (spec §6.5, rule 5). A partner course with
 * the page slug of one of our published courses, or its name in the same country, is that course:
 * ours shows, and the partner's is hidden. Decided each time lists are merged, so it follows our
 * catalogue as the team changes it.
 */
export function visiblePartnerCourses(partner: PartnerCourse[], ours: OurCourse[]): { visible: PartnerCourse[]; hidden: HiddenPartnerCourse[] } {
    const slugs = new Set(ours.map((c) => c.slug));
    const names = new Map(ours.map((c) => [nameKey(c.name, c.country), c.slug]));
    const visible: PartnerCourse[] = [];
    const hidden: HiddenPartnerCourse[] = [];
    for (const c of partner) {
        const sameName = names.get(nameKey(c.name, c.country));
        if (slugs.has(c.slug)) hidden.push({ slug: c.slug, name: c.name, because: 'slug', ours: c.slug });
        else if (sameName) hidden.push({ slug: c.slug, name: c.name, because: 'name', ours: sameName });
        else visible.push(c);
    }
    return { visible, hidden };
}
```

- [ ] **Step 4: Run the test to see it pass**

Run: `npx vitest run src/__tests__/golfPartner.merge.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```powershell
git add src/lib/golf/partner/merge.ts src/__tests__/golfPartner.merge.test.ts
git commit -m "feat(golf): hide a partner course that is one of ours" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

## Task 8: Partner copies, caches and calls

**Files:**
- Create: `src/services/golfPartner.service.ts`
- Test: `src/__tests__/golfPartner.service.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, it, expect, vi, beforeEach, afterEach, type Mock } from 'vitest';
import type { GolfPartnerProvider } from '@/lib/golf/partner/types';

const cache = vi.hoisted(() => ({ store: new Map<string, unknown>(), get: vi.fn(), set: vi.fn() }));
vi.mock('@/lib/referrals/cache', () => ({ cacheGetJson: cache.get, cacheSetJson: cache.set, sha256: (s: string) => s }));
const partner = vi.hoisted(() => ({ current: null as GolfPartnerProvider | null }));
vi.mock('@/lib/golf/partner/provider', () => ({ golfPartner: () => partner.current }));
const budget = vi.hoisted(() => ({ take: vi.fn() }));
vi.mock('@/lib/golf/partner/budget', () => ({ CALLS_PER_MINUTE: 45, takeCall: budget.take }));
const log = vi.hoisted(() => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() }));
vi.mock('@/lib/logger', () => ({ logger: log }));

import {
    BACK_OFF_MS, DAY_TTL_SECONDS, FRESH_MS, KEEP_SECONDS, LIST_KEY, OPEN_DAYS_TTL_SECONDS,
    forgetPartnerCopies, partnerCourseAt, partnerCourses, partnerDay, partnerOpenDays,
} from '@/services/golfPartner.service';
import { PartnerUnavailableError } from '@/lib/golf/partner/types';
import { partnerCourse, partnerTeeTime } from './golfPartner.fixtures';

/**
 * Asked as pages need it, kept so that pages rarely wait, one call for a question asked twice at
 * once, and never past the shared budget (spec §6.6–6.9).
 */

const SITE = 'https://site.example';
const NOW = new Date('2026-12-23T10:00:00Z');

type Fake = GolfPartnerProvider & {
    courses:  Mock<GolfPartnerProvider['courses']>;
    openDays: Mock<GolfPartnerProvider['openDays']>;
    day:      Mock<GolfPartnerProvider['day']>;
};

function provider(mode: 'live' | 'mock' = 'live'): Fake {
    return {
        partner: 'deemples',
        mode,
        siteUrl: SITE,
        courses:  vi.fn<GolfPartnerProvider['courses']>(async () => ({ courses: [partnerCourse()], dropped: [] })),
        openDays: vi.fn<GolfPartnerProvider['openDays']>(async () => [{ date: '2026-12-24', price: 230 }]),
        day:      vi.fn<GolfPartnerProvider['day']>(async () => ({ day: { currency: 'MYR', teeTimes: [partnerTeeTime()] }, dropped: [] })),
    };
}

const keptList = (fetchedAt: number, siteUrl = SITE) => ({ fetchedAt, siteUrl, courses: [partnerCourse({ name: 'Kept' })] });
const names = async () => (await partnerCourses()).map((c) => c.name);

beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
    cache.store.clear();
    cache.get.mockReset().mockImplementation(async (k: string) => cache.store.get(k) ?? null);
    cache.set.mockReset().mockImplementation(async (k: string, v: unknown) => { cache.store.set(k, v); });
    budget.take.mockReset().mockResolvedValue(true);
    log.info.mockReset();
    log.warn.mockReset();
    partner.current = provider();
    forgetPartnerCopies();
});
afterEach(() => vi.useRealTimers());

describe('the course list', () => {
    it('is none, and nobody is asked, without a partner', async () => {
        partner.current = null;
        expect(await partnerCourses()).toEqual([]);
        expect(cache.get).not.toHaveBeenCalled();
    });

    it('is asked for once, then kept in memory, and in Redis for a week', async () => {
        const p = provider();
        partner.current = p;
        expect(await partnerCourses()).toEqual([partnerCourse()]);
        expect(await partnerCourses()).toEqual([partnerCourse()]);
        expect(p.courses).toHaveBeenCalledTimes(1);
        expect(p.courses).toHaveBeenCalledWith(expect.any(AbortSignal));
        expect(cache.set).toHaveBeenCalledWith(LIST_KEY, { fetchedAt: NOW.getTime(), siteUrl: SITE, courses: [partnerCourse()] }, KEEP_SECONDS);
        expect(log.info).toHaveBeenCalledWith('[golf-partner] courses refreshed', expect.objectContaining({ kept: 1, dropped: 0 }));
    });

    it("starts from Redis's copy after a restart, without asking", async () => {
        const p = provider();
        partner.current = p;
        cache.store.set(LIST_KEY, keptList(NOW.getTime() - 60_000));
        expect(await names()).toEqual(['Kept']);
        expect(p.courses).not.toHaveBeenCalled();
    });

    it('answers a copy past its six hours at once, and refreshes it behind the answer', async () => {
        const p = provider();
        partner.current = p;
        cache.store.set(LIST_KEY, keptList(NOW.getTime() - FRESH_MS));
        expect(await names()).toEqual(['Kept']);
        await vi.waitFor(() => expect(cache.set).toHaveBeenCalled());
        expect(await names()).toEqual(['Palm Ridge Golf Club']);
        expect(p.courses).toHaveBeenCalledTimes(1);
    });

    it('does not use a copy made for another Deemples site', async () => {
        cache.store.set(LIST_KEY, keptList(NOW.getTime(), 'https://sandbox.example'));
        expect(await names()).toEqual(['Palm Ridge Golf Club']);
    });

    it('with no copy, answers none when the partner fails, and asks again only after a minute', async () => {
        const p = provider();
        p.courses.mockRejectedValue(new Error('Deemples /api/partners/v1/courses answered 502'));
        partner.current = p;
        expect(await partnerCourses()).toEqual([]);
        expect(log.warn).toHaveBeenCalledWith('[golf-partner] call failed', expect.objectContaining({ call: 'courses', err: expect.stringContaining('502') }));
        expect(await partnerCourses()).toEqual([]);
        expect(p.courses).toHaveBeenCalledTimes(1);
        vi.setSystemTime(NOW.getTime() + BACK_OFF_MS);
        await partnerCourses();
        expect(p.courses).toHaveBeenCalledTimes(2);
    });

    it('keeps answering a stale copy while the partner is down, asking again only after a minute', async () => {
        const p = provider();
        p.courses.mockRejectedValue(new Error('down'));
        partner.current = p;
        cache.store.set(LIST_KEY, keptList(NOW.getTime() - FRESH_MS));
        expect(await names()).toEqual(['Kept']);
        await vi.waitFor(() => expect(log.warn).toHaveBeenCalledWith('[golf-partner] call failed', expect.anything()));
        expect(await names()).toEqual(['Kept']);
        expect(p.courses).toHaveBeenCalledTimes(1);
    });

    it('is asked for once when asked twice at once', async () => {
        const p = provider();
        partner.current = p;
        await Promise.all([partnerCourses(), partnerCourses()]);
        expect(p.courses).toHaveBeenCalledTimes(1);
    });

    it('logs each course dropped, by name and reason', async () => {
        const p = provider();
        p.courses.mockResolvedValue({ courses: [], dropped: [{ id: 'c-9', name: 'Half Hour Club', reason: 'unreadable_time_zone', detail: '+5:30' }] });
        partner.current = p;
        await partnerCourses();
        expect(log.warn).toHaveBeenCalledWith('[golf-partner] dropped', { what: 'course', id: 'c-9', name: 'Half Hour Club', reason: 'unreadable_time_zone', detail: '+5:30' });
    });

    it('asks no one over the call budget', async () => {
        const p = provider();
        partner.current = p;
        budget.take.mockResolvedValue(false);
        expect(await partnerCourses()).toEqual([]);
        expect(p.courses).not.toHaveBeenCalled();
        expect(log.warn).toHaveBeenCalledWith('[golf-partner] over budget', expect.objectContaining({ call: 'courses' }));
    });

    it('keeps a made-up list in memory only, and spends no budget on it', async () => {
        partner.current = provider('mock');
        expect(await partnerCourses()).toHaveLength(1);
        expect(cache.get).not.toHaveBeenCalled();
        expect(cache.set).not.toHaveBeenCalled();
        expect(budget.take).not.toHaveBeenCalled();
    });
});

describe("a month's open days", () => {
    it('are asked for against a timeout, and kept 30 minutes', async () => {
        const p = provider();
        partner.current = p;
        expect(await partnerOpenDays('c-1', '2026-12')).toEqual([{ date: '2026-12-24', price: 230 }]);
        expect(p.openDays).toHaveBeenCalledWith('c-1', '2026-12', expect.any(AbortSignal));
        expect(cache.set).toHaveBeenCalledWith('golf:partner:deemples:dates:c-1:2026-12', [{ date: '2026-12-24', price: 230 }], OPEN_DAYS_TTL_SECONDS);
        await partnerOpenDays('c-1', '2026-12');
        expect(p.openDays).toHaveBeenCalledTimes(1);
    });

    it('are null when they cannot be had, so every day can be picked', async () => {
        const p = provider();
        p.openDays.mockRejectedValue(new Error('The operation was aborted due to timeout'));
        partner.current = p;
        expect(await partnerOpenDays('c-1', '2026-12')).toBeNull();
    });
});

describe("a day's tee times", () => {
    it('are kept 5 minutes before any price, and asked for once when asked twice at once', async () => {
        const p = provider();
        partner.current = p;
        const day = { currency: 'MYR', teeTimes: [partnerTeeTime()] };
        expect(await partnerDay('c-1', '2026-12-24')).toEqual(day);
        expect(cache.set).toHaveBeenCalledWith('golf:partner:deemples:day:c-1:2026-12-24', day, DAY_TTL_SECONDS);
        await Promise.all([partnerDay('c-1', '2026-12-25'), partnerDay('c-1', '2026-12-25')]);
        expect(p.day).toHaveBeenCalledTimes(2);
    });

    it('logs each tee time dropped', async () => {
        const p = provider();
        p.day.mockResolvedValue({ day: { currency: 'MYR', teeTimes: [] }, dropped: [{ id: '103', name: '08:50', reason: 'no_price' }] });
        partner.current = p;
        await partnerDay('c-1', '2026-12-24');
        expect(log.warn).toHaveBeenCalledWith('[golf-partner] dropped', { what: 'tee_time', courseId: 'c-1', date: '2026-12-24', id: '103', name: '08:50', reason: 'no_price' });
    });

    it('cannot be had when the partner fails, when over budget with nothing kept, or without a partner', async () => {
        const p = provider();
        p.day.mockRejectedValueOnce(new Error('Deemples answered 500'));
        partner.current = p;
        await expect(partnerDay('c-1', '2026-12-24')).rejects.toBeInstanceOf(PartnerUnavailableError);

        budget.take.mockResolvedValue(false);
        await expect(partnerDay('c-1', '2026-12-24')).rejects.toBeInstanceOf(PartnerUnavailableError);

        partner.current = null;
        await expect(partnerDay('c-1', '2026-12-24')).rejects.toBeInstanceOf(PartnerUnavailableError);
    });

    it('are answered from what is kept, even over the budget', async () => {
        cache.store.set('golf:partner:deemples:day:c-1:2026-12-24', { currency: 'MYR', teeTimes: [] });
        budget.take.mockResolvedValue(false);
        expect(await partnerDay('c-1', '2026-12-24')).toEqual({ currency: 'MYR', teeTimes: [] });
    });
});

describe('partnerCourseAt', () => {
    it('is the partner course at that page slug', async () => {
        expect(await partnerCourseAt('palm-ridge-golf-club', async () => [])).toEqual(partnerCourse());
        expect(await partnerCourseAt('nowhere', async () => [])).toBeNull();
    });

    it('is none when one of ours is that course, which is logged once', async () => {
        const ours = async () => [{ slug: 'palm-ridge', name: 'Palm Ridge Golf Club', country: 'Malaysia' }];
        expect(await partnerCourseAt('palm-ridge-golf-club', ours)).toBeNull();
        expect(await partnerCourseAt('palm-ridge-golf-club', ours)).toBeNull();
        expect(log.info.mock.calls.filter(([message]) => message === '[golf-partner] clash hidden')).toHaveLength(1);
    });
});
```

- [ ] **Step 2: Run it to see it fail**

Run: `npx vitest run src/__tests__/golfPartner.service.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Write `src/services/golfPartner.service.ts`**

```ts
import { logger } from '@/lib/logger';
import { cacheGetJson, cacheSetJson } from '@/lib/referrals/cache';
import { CALLS_PER_MINUTE, takeCall } from '@/lib/golf/partner/budget';
import { visiblePartnerCourses, type HiddenPartnerCourse, type OurCourse } from '@/lib/golf/partner/merge';
import { golfPartner } from '@/lib/golf/partner/provider';
import {
    PartnerUnavailableError,
    type GolfPartnerProvider, type PartnerCourse, type PartnerDay, type PartnerOpenDay,
} from '@/lib/golf/partner/types';

/**
 * A golf partner's courses and tee times as the storefront needs them (CONTEXT.md, "Partner
 * Course"; app-v2 spec 2026-12-23-golf-deemples-partner §6.6–6.9): asked for as pages need them,
 * kept so that pages rarely wait, and never more than CALLS_PER_MINUTE calls a minute between every
 * process.
 *
 *   The course list    in memory, and in Redis for KEEP_SECONDS so a restart starts warm. Fresh for
 *                      FRESH_MS; after that it is still answered while one refresh runs behind it.
 *                      With no copy at all the page waits up to LIST_TIMEOUT_MS, then shows our own
 *                      courses only, and the partner is not asked again for BACK_OFF_MS.
 *   A month's days     kept OPEN_DAYS_TTL_SECONDS; when they cannot be had, null: every day can be picked.
 *   A day's tee times  kept DAY_TTL_SECONDS, before prices, which depend on the party and the
 *                      currency; when they cannot be had, a PartnerUnavailableError (503).
 *
 * The same question asked twice at once makes one call. A made-up partner (GOLF_PARTNER=mock) is
 * kept in memory only and spends no budget. Every failed call, every course or tee time dropped and
 * every refresh is a line in the log; keys and tokens never are.
 */
export const LIST_TIMEOUT_MS = 10_000;
export const CALL_TIMEOUT_MS = 5_000;
export const FRESH_MS = 6 * 60 * 60 * 1000;
export const KEEP_SECONDS = 7 * 24 * 60 * 60;
export const BACK_OFF_MS = 60_000;
export const OPEN_DAYS_TTL_SECONDS = 30 * 60;
export const DAY_TTL_SECONDS = 5 * 60;
export const LIST_KEY = 'golf:partner:deemples:courses:v1';

interface ListCopy {
    fetchedAt: number;
    /** The site its Book links open: a copy made for the sandbox is not answered once live. */
    siteUrl:   string;
    courses:   PartnerCourse[];
}

let copy: ListCopy | null = null;
let refreshing: Promise<ListCopy | null> | null = null;
let failedAt = 0;
const inFlight = new Map<string, Promise<unknown>>();
const clashesLogged = new Set<string>();

/** The partner's courses as the storefront shows them: none without a partner, or before a first copy. */
export async function partnerCourses(): Promise<PartnerCourse[]> {
    const provider = golfPartner();
    if (!provider) return [];
    if (copy?.siteUrl !== provider.siteUrl) copy = await keptCopy(provider);
    const backingOff = Date.now() - failedAt < BACK_OFF_MS;
    if (copy) {
        if (Date.now() - copy.fetchedAt >= FRESH_MS && !backingOff) void refresh(provider);
        return copy.courses;
    }
    if (backingOff) return [];
    return (await refresh(provider))?.courses ?? [];
}

/** The days a partner course has tee times in a month ("2027-01"); null when they cannot be had. */
export async function partnerOpenDays(courseId: string, month: string): Promise<PartnerOpenDay[] | null> {
    const provider = golfPartner();
    if (!provider) return null;
    try {
        return await kept(provider, `golf:partner:deemples:dates:${courseId}:${month}`, OPEN_DAYS_TTL_SECONDS, () =>
            ask(provider, 'open_days', CALL_TIMEOUT_MS, (signal) => provider.openDays(courseId, month, signal)));
    } catch {
        return null;
    }
}

/** A partner course's tee times on one day, in its currency; a PartnerUnavailableError when they cannot be had. */
export async function partnerDay(courseId: string, date: string): Promise<PartnerDay> {
    const provider = golfPartner();
    if (!provider) throw new PartnerUnavailableError('No golf partner is set up');
    try {
        return await kept(provider, `golf:partner:deemples:day:${courseId}:${date}`, DAY_TTL_SECONDS, async () => {
            const { day, dropped } = await ask(provider, 'day', CALL_TIMEOUT_MS, (signal) => provider.day(courseId, date, signal));
            for (const d of dropped) logger.warn('[golf-partner] dropped', { what: 'tee_time', courseId, date, ...d });
            return day;
        });
    } catch (err) {
        throw err instanceof PartnerUnavailableError ? err : new PartnerUnavailableError(reasonOf(err));
    }
}

/** The partner course at a page slug, unless one of ours is that course (spec §6.5, rule 5). */
export async function partnerCourseAt(slug: string, ours: () => Promise<OurCourse[]>): Promise<PartnerCourse | null> {
    const course = (await partnerCourses()).find((c) => c.slug === slug);
    if (!course) return null;
    const { visible, hidden } = visiblePartnerCourses([course], await ours());
    logClashes(hidden);
    return visible[0] ?? null;
}

/** Each partner course hidden behind one of ours, once a process. */
export function logClashes(hidden: HiddenPartnerCourse[]): void {
    for (const h of hidden) {
        if (clashesLogged.has(h.slug)) continue;
        clashesLogged.add(h.slug);
        logger.info('[golf-partner] clash hidden', { ...h });
    }
}

/** For tests. */
export function forgetPartnerCopies(): void {
    copy = null;
    refreshing = null;
    failedAt = 0;
    inFlight.clear();
    clashesLogged.clear();
}

/** Redis's copy, when it was made for this partner's site. A made-up partner keeps none. */
async function keptCopy(provider: GolfPartnerProvider): Promise<ListCopy | null> {
    if (provider.mode !== 'live') return null;
    const kept = await cacheGetJson<ListCopy>(LIST_KEY);
    const usable = kept && typeof kept.fetchedAt === 'number' && Array.isArray(kept.courses) && kept.siteUrl === provider.siteUrl;
    return usable ? kept : null;
}

/** One refresh at a time in a process. Never fails: a failure is logged, and backs off. */
function refresh(provider: GolfPartnerProvider): Promise<ListCopy | null> {
    refreshing ??= fetchList(provider).finally(() => {
        refreshing = null;
    });
    return refreshing;
}

async function fetchList(provider: GolfPartnerProvider): Promise<ListCopy | null> {
    const started = Date.now();
    try {
        const { courses, dropped } = await ask(provider, 'courses', LIST_TIMEOUT_MS, (signal) => provider.courses(signal));
        const fresh: ListCopy = { fetchedAt: Date.now(), siteUrl: provider.siteUrl, courses };
        copy = fresh;
        failedAt = 0;
        if (provider.mode === 'live') await cacheSetJson(LIST_KEY, fresh, KEEP_SECONDS);
        for (const d of dropped) logger.warn('[golf-partner] dropped', { what: 'course', ...d });
        logger.info('[golf-partner] courses refreshed', { mode: provider.mode, kept: courses.length, dropped: dropped.length, ms: Date.now() - started });
        return fresh;
    } catch {
        failedAt = Date.now(); // ask() has said why
        return null;
    }
}

/** Kept in Redis for `ttl` (a live partner's only), and asked once however many ask at once. */
async function kept<T>(provider: GolfPartnerProvider, key: string, ttl: number, get: () => Promise<T>): Promise<T> {
    const live = provider.mode === 'live';
    if (live) {
        const hit = await cacheGetJson<T>(key);
        if (hit != null) return hit;
    }
    const shared = inFlight.get(key) as Promise<T> | undefined;
    if (shared) return shared;
    const asking = get().then(async (value) => {
        if (live) await cacheSetJson(key, value, ttl);
        return value;
    });
    inFlight.set(key, asking);
    asking.finally(() => inFlight.delete(key)).catch(() => undefined);
    return asking;
}

/** One call to the partner: inside the budget, against the clock, and logged when it fails. */
async function ask<T>(provider: GolfPartnerProvider, call: string, timeoutMs: number, run: (signal: AbortSignal) => Promise<T>): Promise<T> {
    if (provider.mode === 'live' && !(await takeCall())) {
        logger.warn('[golf-partner] over budget', { call, perMinute: CALLS_PER_MINUTE });
        throw new Error(`Over the budget of ${CALLS_PER_MINUTE} calls a minute`);
    }
    const started = Date.now();
    try {
        return await run(AbortSignal.timeout(timeoutMs));
    } catch (err) {
        logger.warn('[golf-partner] call failed', { call, ms: Date.now() - started, err: reasonOf(err) });
        throw err;
    }
}

const reasonOf = (err: unknown) => (err instanceof Error ? `${err.name}: ${err.message}` : String(err));
```

- [ ] **Step 4: Run the test to see it pass**

Run: `npx vitest run src/__tests__/golfPartner.service.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```powershell
git add src/services/golfPartner.service.ts src/__tests__/golfPartner.service.test.ts
git commit -m "feat(golf): keep the golf partner's courses and days, one call at a time" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

## Task 9: Partner courses in the storefront list and on their page

**Files:**
- Modify: `src/services/golf.service.ts`
- Test: `src/__tests__/golf.service.test.ts`

- [ ] **Step 1: Give the existing test a fake partner, quiet logs, and the new cases**

In `src/__tests__/golf.service.test.ts`:

Replace
```ts
vi.mock('@/lib/prisma', () => ({ prisma: {} }));
```
with
```ts
vi.mock('@/lib/prisma', () => ({ prisma: {} }));
vi.mock('@/lib/logger', () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() } }));
```

Replace
```ts
import { golfCourseInputSchema, type GolfCourseStatus } from '@/lib/golf/courseInput';
```
with
```ts
import { golfCourseInputSchema, type GolfCourseStatus } from '@/lib/golf/courseInput';
import type { PartnerCourse } from '@/lib/golf/partner/types';
import { partnerCourse } from './golfPartner.fixtures';
```

Replace
```ts
let generate: ReturnType<typeof vi.fn<(courseId: string) => Promise<number>>>;
let svc: GolfService;

beforeEach(() => {
    repo     = fakeRepo();
    rates    = vi.fn<() => Promise<RatesResult | null>>(async () => RATES);
    generate = vi.fn<(courseId: string) => Promise<number>>(async () => 0);
    svc      = new GolfService(repo, rates, generate);
});
```
with
```ts
let generate: ReturnType<typeof vi.fn<(courseId: string) => Promise<number>>>;
let partner: ReturnType<typeof vi.fn<() => Promise<PartnerCourse[]>>>;
let svc: GolfService;

beforeEach(() => {
    repo     = fakeRepo();
    rates    = vi.fn<() => Promise<RatesResult | null>>(async () => RATES);
    generate = vi.fn<(courseId: string) => Promise<number>>(async () => 0);
    partner  = vi.fn<() => Promise<PartnerCourse[]>>(async () => []);
    svc      = new GolfService(repo, rates, generate, partner);
});
```

Add at the end of the file:
```ts
describe('partner courses', () => {
    const alpine = () => partnerCourse({ id: 'deemples:c-2', slug: 'alpine', name: 'Alpine Golf Club', country: 'Thailand' });

    it('are listed beside ours, by name, each with its cover photo only', async () => {
        repo.listPublished.mockResolvedValueOnce([course()]);
        partner.mockResolvedValueOnce([partnerCourse(), alpine()]);
        const out = await svc.listPublished();
        expect(out.courses.map((c) => [c.name, c.partner?.id ?? null, c.venue, c.imageUrls.length])).toEqual([
            ['Alpine Golf Club', 'deemples', 'course', 1],
            ['Palm Ridge Golf Club', 'deemples', 'course', 1],
            ['Wack Wack', null, 'course', 0],
        ]);
    });

    it('add their countries to the filter, and are narrowed by it like ours', async () => {
        repo.listPublishedCountries.mockResolvedValueOnce(['Philippines']);
        partner.mockResolvedValue([partnerCourse(), alpine()]);
        const out = await svc.listPublished({ country: 'Thailand' });
        expect(out.countries).toEqual(['Malaysia', 'Philippines', 'Thailand']);
        expect(out.courses.map((c) => c.name)).toEqual(['Alpine Golf Club']);
        expect(repo.listPublished).toHaveBeenCalledWith('Thailand');
        expect(repo.listPublished).toHaveBeenCalledWith(); // every one of ours, for the clash rule
    });

    it('hide behind one of ours that is the same course, whatever the country filter', async () => {
        const ours = course({ slug: 'palm-ridge', name: 'Palm Ridge Golf Club', country: 'Malaysia' });
        repo.listPublished.mockImplementation(async (country?: string) => (!country || country === 'Malaysia' ? [ours] : []));
        partner.mockResolvedValue([partnerCourse()]);
        expect((await svc.listPublished()).courses.map((c) => c.slug)).toEqual(['palm-ridge']);
        expect((await svc.listPublished({ country: 'Malaysia' })).courses.map((c) => c.slug)).toEqual(['palm-ridge']);
    });

    it("have their 'from' fee restated in the viewer's currency like ours", async () => {
        partner.mockResolvedValueOnce([partnerCourse({ greenFeeFrom: 230, currency: 'MYR' })]);
        rates.mockResolvedValueOnce({ ...RATES, rates: { ...RATES.rates, MYR: 0.25 } });
        expect((await svc.listPublished({ currency: 'USD' })).courses[0]).toMatchObject({ greenFeeFrom: 57.5, currency: 'USD' });
    });

    it('have their own page with every photo, unless one of ours has that slug', async () => {
        partner.mockResolvedValue([partnerCourse()]);
        expect(await svc.getPublished('palm-ridge-golf-club')).toMatchObject({ partner: { id: 'deemples' }, imageUrls: partnerCourse().imageUrls });
        repo.findBySlug.mockResolvedValueOnce(course({ slug: 'palm-ridge-golf-club' }));
        expect(await svc.getPublished('palm-ridge-golf-club')).toMatchObject({ partner: null, venue: 'course' });
    });

    it('show behind a draft of ours with that slug, but not behind a published one of that name', async () => {
        partner.mockResolvedValue([partnerCourse()]);
        repo.findBySlug.mockResolvedValueOnce(course({ slug: 'palm-ridge-golf-club', status: 'draft' }));
        expect((await svc.getPublished('palm-ridge-golf-club'))?.partner?.id).toBe('deemples');
        repo.listPublished.mockResolvedValueOnce([course({ slug: 'palm-ridge', name: 'Palm Ridge Golf Club', country: 'Malaysia' })]);
        expect(await svc.getPublished('palm-ridge-golf-club')).toBeNull();
    });

    it('never take our own list down with them', async () => {
        repo.listPublished.mockResolvedValueOnce([course()]);
        partner.mockRejectedValueOnce(new Error('boom'));
        expect((await svc.listPublished()).courses).toHaveLength(1);
    });
});
```

- [ ] **Step 2: Run it to see the new cases fail**

Run: `npx vitest run src/__tests__/golf.service.test.ts`
Expected: the 7 `partner courses` cases FAIL (the service ignores its fourth argument); the existing cases still pass.

- [ ] **Step 3: Merge partner courses in `src/services/golf.service.ts`**

Add to the header comment, after "…their schedule prices are in that currency.":
```ts
 *
 * A partner's courses (CONTEXT.md, "Partner Course") are listed beside ours, unless one of ours is the
 * same course (lib/golf/partner/merge.ts); a partner that fails never takes ours down with it.
```

Replace the imports
```ts
import { ExchangeRatesService, type RatesResult } from '@/services/exchange-rates.service';
import { readPage, type AdminListQuery } from '@/services/adminContent.service';
import { GolfRepository, type GolfCourse, type GolfCourseRecord } from '@/repositories/golf.repository';
```
with
```ts
import { visiblePartnerCourses } from '@/lib/golf/partner/merge';
import type { PartnerCourse, StorefrontCourse } from '@/lib/golf/partner/types';
import { ExchangeRatesService, type RatesResult } from '@/services/exchange-rates.service';
import { readPage, type AdminListQuery } from '@/services/adminContent.service';
import { logClashes, partnerCourses } from '@/services/golfPartner.service';
import { GolfRepository, type GolfCourse, type GolfCourseRecord } from '@/repositories/golf.repository';
```

Replace the constructor, `listPublished` and `getPublished`:
```ts
    constructor(
        private readonly repo: GolfStore = new GolfRepository(),
        private readonly rates: () => Promise<RatesResult | null> = () => new ExchangeRatesService().getLiveRates(),
        private readonly generate: (courseId: string) => Promise<number> = generateTeeTimes,
    ) {}

    /** The storefront's list, and every country it can be narrowed to. */
    async listPublished(opts: { country?: string; currency?: string } = {}) {
        const [courses, countries] = await Promise.all([
            this.repo.listPublished(opts.country),
            this.repo.listPublishedCountries(),
        ]);
        return { courses: await this.inCurrency(courses, opts.currency), countries };
    }

    /** A course page, or null: a draft is as absent to a customer as a slug that never existed. */
    async getPublished(slug: string, currency?: string): Promise<GolfCourse | null> {
        const course = await this.repo.findBySlug(slug);
        if (!course || course.status !== 'published') return null;
        const [shown] = await this.inCurrency([course], currency);
        return shown;
    }
```
with
```ts
    constructor(
        private readonly repo: GolfStore = new GolfRepository(),
        private readonly rates: () => Promise<RatesResult | null> = () => new ExchangeRatesService().getLiveRates(),
        private readonly generate: (courseId: string) => Promise<number> = generateTeeTimes,
        private readonly partner: () => Promise<PartnerCourse[]> = partnerCourses,
    ) {}

    /** The storefront's list, ours and a partner's by name, and every country it can be narrowed to. */
    async listPublished(opts: { country?: string; currency?: string } = {}): Promise<{ courses: StorefrontCourse[]; countries: string[] }> {
        const [ours, ourCountries, partner] = await Promise.all([
            this.repo.listPublished(opts.country),
            this.repo.listPublishedCountries(),
            this.partnerList(),
        ]);
        // Whether a partner course is one of ours is asked of all of ours, whatever the country asked for.
        const everyOurs = partner.length > 0 && opts.country ? await this.repo.listPublished() : ours;
        const { visible, hidden } = visiblePartnerCourses(partner, everyOurs);
        logClashes(hidden);
        const theirs = visible.filter((c) => !opts.country || c.country === opts.country).map(coverOnly);
        const courses = [...ours.map(asStorefront), ...theirs].sort((a, b) => a.name.localeCompare(b.name, 'en'));
        const countries = [...new Set([...ourCountries, ...visible.map((c) => c.country)])].sort((a, b) => a.localeCompare(b, 'en'));
        return { courses: await this.inCurrency(courses, opts.currency), countries };
    }

    /**
     * A course page, or null: a draft is as absent to a customer as a slug that never existed. Ours
     * first; then a partner's at that slug, unless one of ours is that course.
     */
    async getPublished(slug: string, currency?: string): Promise<StorefrontCourse | null> {
        const course = await this.repo.findBySlug(slug);
        if (course?.status === 'published') {
            const [shown] = await this.inCurrency([asStorefront(course)], currency);
            return shown;
        }
        const theirs = (await this.partnerList()).find((c) => c.slug === slug);
        if (!theirs) return null;
        const { visible, hidden } = visiblePartnerCourses([theirs], await this.repo.listPublished());
        logClashes(hidden);
        if (visible.length === 0) return null;
        const [shown] = await this.inCurrency(visible, currency);
        return shown;
    }

    /** A partner that fails never takes our own courses down with it. */
    private partnerList(): Promise<PartnerCourse[]> {
        return this.partner().catch(() => []);
    }
```

Replace the first line of `inCurrency`
```ts
    private async inCurrency(courses: GolfCourse[], currency?: string): Promise<GolfCourse[]> {
```
with
```ts
    private async inCurrency<T extends Pick<GolfCourse, 'greenFeeFrom' | 'currency'>>(courses: T[], currency?: string): Promise<T[]> {
```

Add after the class, before `withSlug`:
```ts
/** One of ours as the storefront answers it. */
const asStorefront = (c: GolfCourse): StorefrontCourse => ({ ...c, venue: 'course', partner: null });

/** A partner course in a list: its cover photo only, to keep the list small. */
const coverOnly = (c: PartnerCourse): PartnerCourse => ({ ...c, imageUrls: c.imageUrls.slice(0, 1) });
```

- [ ] **Step 4: Run the tests to see them pass**

Run: `npx vitest run src/__tests__/golf.service.test.ts`
Expected: PASS, all cases.

- [ ] **Step 5: Type-check**

Run: `npx tsc --noEmit -p .`
Expected: no errors. (The controller only passes these answers through.)

- [ ] **Step 6: Commit**

```powershell
git add src/services/golf.service.ts src/__tests__/golf.service.test.ts
git commit -m "feat(golf): list partner courses beside ours, and show their pages" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

## Task 10: A partner course's open days and tee times

**Files:**
- Modify: `src/services/golfTeeTimes.service.ts`
- Modify: `src/controllers/golf.controller.ts`
- Test: `src/__tests__/golfTeeTimes.service.test.ts`, `src/__tests__/golf.routes.test.ts`

- [ ] **Step 1: Give the existing tee-time test a fake partner, quiet logs, and the new cases**

In `src/__tests__/golfTeeTimes.service.test.ts`:

Replace
```ts
vi.mock('@/lib/prisma', () => ({ prisma: {} }));
```
with
```ts
vi.mock('@/lib/prisma', () => ({ prisma: {} }));
const log = vi.hoisted(() => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() }));
vi.mock('@/lib/logger', () => ({ logger: log }));
```

Replace
```ts
import { AppError } from '@/middleware/error.middleware';
```
with
```ts
import { AppError } from '@/middleware/error.middleware';
import { PartnerUnavailableError, type PartnerCourse, type PartnerDay, type PartnerOpenDay } from '@/lib/golf/partner/types';
import { partnerCourse, partnerTeeTime } from './golfPartner.fixtures';
```

In `fakes()`, replace
```ts
    return { teeTimes, courses };
}
```
with
```ts
    const partner = {
        course:   vi.fn(async (_slug: string) => null as PartnerCourse | null),
        openDays: vi.fn(async (_courseId: string, _month: string) => null as PartnerOpenDay[] | null),
        day:      vi.fn(async (_courseId: string, _date: string): Promise<PartnerDay> => ({ currency: 'MYR', teeTimes: [] })),
    };
    return { teeTimes, courses, partner };
}
```

Replace
```ts
    svc = new GolfTeeTimesService(f.teeTimes, f.courses, rates);
```
with
```ts
    log.warn.mockReset();
    svc = new GolfTeeTimesService(f.teeTimes, f.courses, rates, f.partner);
```

Inside `describe('availability', …)`, after the case "prices in the course's currency when the visitor has not said", add:
```ts
    it('has no partner details for our own courses, and asks no partner', async () => {
        f.teeTimes.listDayTeeTimes.mockResolvedValueOnce([teeTime()]);
        const out = await svc.availability('wack-wack', { date: '2026-11-15', players: 2 }, NOW);
        expect(out).toMatchObject({ openDates: null });
        expect(out!.teeTimes[0].partner).toBeNull();
        expect(f.partner.course).not.toHaveBeenCalled();
    });
```

Add at the end of the file:
```ts
describe('a partner course', () => {
    const AT = new Date('2026-12-23T10:00:00Z'); // 18:00 on 23 Dec in Kuala Lumpur
    const ask = (q: { date?: string; players?: number; currency?: string } = {}) =>
        svc.availability('palm-ridge-golf-club', { players: 2, ...q }, AT);

    beforeEach(() => {
        f.courses.findBySlug.mockResolvedValue(null);
        f.partner.course.mockResolvedValue(partnerCourse());
        f.partner.openDays.mockImplementation(async (_id, month) => (month === '2026-12'
            ? [{ date: '2026-12-23', price: 230 }, { date: '2026-12-24', price: 230 }, { date: '2026-12-26', price: 230 }]
            : []));
        f.partner.day.mockResolvedValue({ currency: 'MYR', teeTimes: [partnerTeeTime({ id: '102', time: '13:50' }), partnerTeeTime({ id: '101', time: '08:50' })] });
    });

    it('asks for the open days of each month its 60 days touch', async () => {
        await ask();
        expect(f.partner.openDays.mock.calls.map(([id, month]) => [id, month])).toEqual([['c-1', '2026-12'], ['c-1', '2027-01'], ['c-1', '2027-02']]);
    });

    it('answers its open days, from the first to the last, starting on the first', async () => {
        expect(await ask()).toMatchObject({
            timezone: 'Etc/GMT-8', date: '2026-12-23', firstDate: '2026-12-23', lastDate: '2026-12-26', players: 2,
            openDates: ['2026-12-23', '2026-12-24', '2026-12-26'],
        });
        expect(f.partner.day).toHaveBeenCalledWith('c-1', '2026-12-23');
    });

    it('lists tee times in time order, without those that have started', async () => {
        expect((await ask({ date: '2026-12-24' }))!.teeTimes.map((t) => [t.id, t.localTime, t.startsAt])).toEqual([
            ['dm-101', '08:50', '2026-12-24T00:50:00.000Z'],
            ['dm-102', '13:50', '2026-12-24T05:50:00.000Z'],
        ]);
        f.partner.day.mockResolvedValueOnce({ currency: 'MYR', teeTimes: [partnerTeeTime({ id: '103', time: '17:59' }), partnerTeeTime({ id: '104', time: '18:30' })] });
        expect((await ask({ date: '2026-12-23' }))!.teeTimes.map((t) => t.id)).toEqual(['dm-104']);
    });

    it('answers a closed day with no tee times, without asking for them', async () => {
        expect(await ask({ date: '2026-12-25' })).toMatchObject({ date: '2026-12-25', teeTimes: [] });
        expect(f.partner.day).not.toHaveBeenCalled();
    });

    it('answers a day outside its open days for the first of them', async () => {
        expect((await ask({ date: '2027-03-01' }))?.date).toBe('2026-12-23');
        expect((await ask({ date: '2026-12-01' }))?.date).toBe('2026-12-23');
    });

    it('lets every day of its window be picked when its open days cannot be had', async () => {
        f.partner.openDays.mockResolvedValueOnce([{ date: '2026-12-24', price: 230 }]).mockResolvedValueOnce(null).mockResolvedValueOnce([]);
        expect(await ask({ date: '2027-02-20' })).toMatchObject({ openDates: null, firstDate: '2026-12-23', lastDate: '2027-02-20', date: '2027-02-20' });
        expect(f.partner.day).toHaveBeenCalledWith('c-1', '2027-02-20');
    });

    it('with no open day in its window, answers today, empty, without asking', async () => {
        f.partner.openDays.mockResolvedValue([]);
        expect(await ask()).toMatchObject({ date: '2026-12-23', firstDate: '2026-12-23', lastDate: '2026-12-23', openDates: [], teeTimes: [] });
        expect(f.partner.day).not.toHaveBeenCalled();
    });

    it('prices each tee time for the party as the partner charges it, with what is paid at the course', async () => {
        const [t] = (await ask({ date: '2026-12-24', players: 3 }))!.teeTimes;
        expect(t).toMatchObject({
            spotsLeft: 4, allInPerPlayer: 230, currency: 'MYR',
            partner: {
                minPlayers: 2, holes: 18, partyTotal: 790,
                local: { currency: 'MYR', partyTotal: 790 },
                priceGroups: [],
                payAtCourse: [{ label: 'Caddy', amount: 90, currency: 'MYR', sharedBy: 2 }],
                note: 'Green fee, buggy and insurance included.',
            },
        });
        expect(rates).not.toHaveBeenCalled();
    });

    it("restates prices in the visitor's currency, and keeps what the partner will charge", async () => {
        rates.mockResolvedValue({ ...RATES, rates: { ...RATES.rates, MYR: 0.25 }, fetchedAt: AT.getTime() });
        const [t] = (await ask({ date: '2026-12-24', currency: 'usd' }))!.teeTimes;
        expect(t).toMatchObject({ allInPerPlayer: 57.5, currency: 'USD', partner: { partyTotal: 115, local: { currency: 'MYR', partyTotal: 460 } } });
    });

    it("keeps prices in the course's currency when they cannot be restated", async () => {
        rates.mockResolvedValue(null);
        const [t] = (await ask({ date: '2026-12-24', currency: 'KRW' }))!.teeTimes;
        expect(t).toMatchObject({ allInPerPlayer: 230, currency: 'MYR', partner: { partyTotal: 460 } });
    });

    it('has no hole count for a simulator bay', async () => {
        f.partner.day.mockResolvedValue({ currency: 'MYR', teeTimes: [partnerTeeTime({ holes: 0 })] });
        expect((await ask({ date: '2026-12-24' }))!.teeTimes[0].partner?.holes).toBeNull();
    });

    it("fails as unavailable when the partner's tee times cannot be had", async () => {
        f.partner.day.mockRejectedValue(new PartnerUnavailableError('Deemples answered 500'));
        await expect(ask({ date: '2026-12-24' })).rejects.toBeInstanceOf(PartnerUnavailableError);
    });

    it("logs a day whose cheapest price is not the partner's price for it", async () => {
        f.partner.openDays.mockImplementation(async (_id, month) => (month === '2026-12' ? [{ date: '2026-12-24', price: 250 }] : []));
        await ask({ date: '2026-12-24' });
        expect(log.warn).toHaveBeenCalledWith('[golf-partner] price differs', { course: 'palm-ridge-golf-club', date: '2026-12-24', ours: 230, theirs: 250 });
        log.warn.mockClear();
        f.partner.openDays.mockImplementation(async (_id, month) => (month === '2026-12' ? [{ date: '2026-12-24', price: 230 }] : []));
        await ask({ date: '2026-12-24' });
        expect(log.warn).not.toHaveBeenCalled();
    });

    it('is the partner course behind a draft of ours with the same slug', async () => {
        f.courses.findBySlug.mockResolvedValue(course({ slug: 'palm-ridge-golf-club', status: 'draft' }));
        expect(await ask()).toMatchObject({ timezone: 'Etc/GMT-8' });
    });

    it('is not offered at a slug that is neither ours nor a partner course', async () => {
        f.partner.course.mockResolvedValue(null);
        expect(await ask()).toBeNull();
    });
});
```

- [ ] **Step 2: Add the controller case to `src/__tests__/golf.routes.test.ts`**

Add after the imports:
```ts
import { PartnerUnavailableError } from '@/lib/golf/partner/types';
```

Inside `describe('tee times', …)`, after "answers 404 for a course that cannot have tee times", add:
```ts
    it("answers 503 when a partner's tee times cannot be had, so the page offers Retry and Book", async () => {
        teeTimes.availability.mockRejectedValue(new PartnerUnavailableError('Deemples answered 502'));
        const res = await call('GET', '/golf/courses/palm-ridge-golf-club/tee-times?date=2026-12-24');
        expect(res.status).toBe(503);
        expect(res.body).toMatchObject({ error: 'PARTNER_UNAVAILABLE' });
        expect(JSON.stringify(res.body)).not.toContain('502');
    });
```

- [ ] **Step 3: Run them to see them fail**

Run: `npx vitest run src/__tests__/golfTeeTimes.service.test.ts src/__tests__/golf.routes.test.ts`
Expected: the new partner cases and the 503 case FAIL; the rest pass.

- [ ] **Step 4: Add the partner path to `src/services/golfTeeTimes.service.ts`**

Replace the header comment
```ts
/**
 * Tee times (CONTEXT.md, "Golf Course"): made from a course's schedules on its own clock, listed only
 * past the lead time the team needs and inside the course's booking window, and priced all-in per
 * player in the currency the visitor chose (v1 ADR-0047, ADR-0051).
 *
 * Nothing is held or sold here; piece 2b's bookings take spots from these tee times.
 */
```
with
```ts
/**
 * Tee times (CONTEXT.md, "Golf Course"): made from a course's schedules on its own clock, listed only
 * past the lead time the team needs and inside the course's booking window, and priced all-in per
 * player in the currency the visitor chose (v1 ADR-0047, ADR-0051).
 *
 * A partner course's tee times ("Partner Course") are the partner's: its open days and its tee times
 * on a day, asked for through golfPartner.service, priced as the partner charges them, and booked on
 * its site. Their ids (`dm-…`) are not ours, and our bookings refuse them.
 *
 * Nothing is held or sold here; piece 2b's bookings take spots from these tee times.
 */
```

Replace the imports
```ts
import { AppError } from '@/middleware/error.middleware';
import { makeStrictConverter } from '@/lib/payments/convertStrict';
```
with
```ts
import { AppError } from '@/middleware/error.middleware';
import { logger } from '@/lib/logger';
import { makeStrictConverter } from '@/lib/payments/convertStrict';
```
and
```ts
import { quoteGolf } from '@/lib/golf/quote';
import type { ScheduleInput } from '@/lib/golf/scheduleInput';
import { ExchangeRatesService, type RatesResult } from '@/services/exchange-rates.service';
import { GolfRepository } from '@/repositories/golf.repository';
```
with
```ts
import { quoteGolf } from '@/lib/golf/quote';
import { partnerPrice, type PartnerPrice } from '@/lib/golf/partner/pricing';
import { partnerCourseId, type PartnerCourse, type PartnerDay, type PartnerOpenDay, type PartnerTeeTime } from '@/lib/golf/partner/types';
import type { ScheduleInput } from '@/lib/golf/scheduleInput';
import { ExchangeRatesService, type RatesResult } from '@/services/exchange-rates.service';
import { partnerCourseAt, partnerDay, partnerOpenDays } from '@/services/golfPartner.service';
import { GolfRepository, type GolfCourse } from '@/repositories/golf.repository';
```

Replace `TeeTimeOffer` and `Availability`
```ts
/** One tee time as the course page shows it. Unpriced only when its price cannot be converted. */
export interface TeeTimeOffer {
    id:             string;
    startsAt:       string;
    /** "07:30" on the course's clock. */
    localTime:      string;
    spotsLeft:      number;
    allInPerPlayer: number | null;
    currency:       string | null;
}

export interface Availability {
    timezone:  string;
    /** The course-local date answered, which may be the nearest end of the range to the one asked. */
    date:      string;
    firstDate: string;
    lastDate:  string;
    players:   number;
    teeTimes:  TeeTimeOffer[];
}
```
with
```ts
/** One tee time as the course page shows it. Unpriced only when its price cannot be converted. */
export interface TeeTimeOffer {
    id:             string;
    startsAt:       string;
    /** "07:30" on the course's clock. */
    localTime:      string;
    spotsLeft:      number;
    allInPerPlayer: number | null;
    currency:       string | null;
    /** A partner's tee time: what the partner charges and needs. Null for ours. */
    partner:        PartnerOfferDetails | null;
}

/** What the course page needs to send a golfer to a partner's tee time (app-v2 spec §6.10). */
export interface PartnerOfferDetails {
    minPlayers:  number;
    /** Null for a simulator bay. */
    holes:       number | null;
    /** The party's total, in the offer's currency. */
    partyTotal:  number;
    /** What the partner will charge, in the course's currency. */
    local:       { currency: string; partyTotal: number };
    /** Each price group per player, in the offer's currency, when the partner has more than one. */
    priceGroups: { label: string; perPlayer: number }[];
    /** Paid at the course on the day, in the course's currency: listed, never added. */
    payAtCourse: { label: string; amount: number; currency: string; sharedBy: number | null }[];
    /** The partner's own words, shown as plain text. */
    note:        string | null;
}

export interface Availability {
    timezone:  string;
    /** The course-local date answered, which may be the nearest end of the range to the one asked. */
    date:      string;
    firstDate: string;
    lastDate:  string;
    players:   number;
    /** A partner course's days with tee times, when the partner said which; null for ours. */
    openDates: string[] | null;
    teeTimes:  TeeTimeOffer[];
}

type DayQuery = { date?: string; players: number; currency?: string };

/** Where a partner course and its days come from (golfPartner.service); replaceable in tests. */
export interface PartnerSource {
    course(slug: string): Promise<PartnerCourse | null>;
    openDays(courseId: string, month: string): Promise<PartnerOpenDay[] | null>;
    day(courseId: string, date: string): Promise<PartnerDay>;
}

let catalogue: GolfRepository | null = null;
const partnerSource: PartnerSource = {
    // Whether a partner course is one of ours is asked of all of our published courses.
    course:   (slug) => partnerCourseAt(slug, () => (catalogue ??= new GolfRepository()).listPublished()),
    openDays: partnerOpenDays,
    day:      partnerDay,
};
```

Replace the constructor
```ts
    constructor(
        private readonly repo: TeeTimeStore = new GolfTeeTimesRepository(),
        private readonly courses: CourseLookup = new GolfRepository(),
        private readonly rates: () => Promise<RatesResult | null> = () => new ExchangeRatesService().getLiveRates(),
    ) {}
```
with
```ts
    constructor(
        private readonly repo: TeeTimeStore = new GolfTeeTimesRepository(),
        private readonly courses: CourseLookup = new GolfRepository(),
        private readonly rates: () => Promise<RatesResult | null> = () => new ExchangeRatesService().getLiveRates(),
        private readonly partner: PartnerSource = partnerSource,
    ) {}
```

Replace the whole `availability` method — from its doc comment `/**` above `async availability(` down to its closing `}` before the class's last `}` — with:
```ts
    /**
     * The open tee times on one course-local date. Null for a slug that is neither a published,
     * bookable course of ours nor a partner course. Ours: spaced for this party, a round apart, so a
     * smaller party, who play faster, are offered more of them; a missing date means the first date
     * that has an open tee time (tomorrow's morning tee times are often inside the lead time, so the
     * first date in range can be empty), or the first date in range when there are none; a date
     * outside the range is answered for the nearer end. A partner's: see partnerAvailability.
     */
    async availability(slug: string, query: DayQuery, now = new Date()): Promise<Availability | null> {
        const course = await this.courses.findBySlug(slug);
        if (course?.status === 'published') {
            return course.bookable && course.timezone ? this.ownAvailability(course, course.timezone, query, now) : null;
        }
        const theirs = await this.partner.course(slug);
        return theirs ? this.partnerAvailability(theirs, query, now) : null;
    }

    private async ownAvailability(course: GolfCourse, tz: string, { date, players, currency }: DayQuery, now: Date): Promise<Availability> {
        const { firstDate, lastDate } = listingRange(now, tz, course.bookingWindowDays);
        const earliest = now.getTime() + MIN_LEAD_HOURS * HOUR;
        const latest   = now.getTime() + (course.bookingWindowDays + 1) * 24 * HOUR;

        let wanted = date;
        if (!wanted) {
            const first = await this.repo.firstOpenTeeTime(course.id, new Date(earliest), new Date(latest));
            wanted = first ? localDate(first, tz) : firstDate;
        }
        const day = wanted < firstDate ? firstDate : wanted > lastDate ? lastDate : wanted;

        const whole = await this.repo.listDayTeeTimes(course.id, zonedTimeToUtc(day, '00:00', tz), zonedTimeToUtc(addDays(day, 1), '00:00', tz));
        const open = spacedForParty(whole, players, course.holes).filter((t) =>
            t.status === 'open' && t.spotsLeft > 0 && t.startsAt.getTime() >= earliest && t.startsAt.getTime() < latest);

        const asked  = currency?.trim().toUpperCase();
        const charge = asked && CURRENCY.test(asked) ? asked : course.currency;
        // Rates are fetched once, and only when a price has to cross currencies: the fee's flat part is
        // in USD, so any other visitor currency needs them too.
        const needsRates = open.length > 0 && (charge !== 'USD' || open.some((t) => t.currency !== charge));
        // Rates are judged fresh against the same clock as everything else here. On the wall clock
        // instead, a listing asked about at a given `now` priced or not depending on the day it
        // was asked — the test pinned to 4 Nov stopped pricing on the 6th.
        const convert = makeStrictConverter(
            needsRates ? await this.rates().catch(() => null) : null,
            undefined,
            () => now.getTime(),
        );

        const teeTimes = open.map((t): TeeTimeOffer => {
            let allInPerPlayer: number | null = null;
            let shownIn: string | null = null;
            try {
                const quote = quoteGolf({
                    greenFeeTotal:  roundToCurrency(t.pricePerPlayer * players, t.currency),
                    currency:       t.currency,
                    chargeCurrency: charge,
                    convert,
                });
                allInPerPlayer = roundToCurrency(quote.total / players, quote.currency);
                shownIn = quote.currency;
            } catch {
                // No usable rate: shown without a price, never with a guessed one.
            }
            return {
                id:        t.id,
                startsAt:  t.startsAt.toISOString(),
                localTime: localTime(t.startsAt, tz),
                spotsLeft: t.spotsLeft,
                allInPerPlayer,
                currency:  shownIn,
                partner:   null,
            };
        });

        return { timezone: tz, date: day, firstDate, lastDate, players, openDates: null, teeTimes };
    }

    /**
     * A partner course's day (app-v2 spec §6.7): its open days in its window from today on its clock
     * (every day of the window when they cannot be had); the day asked when it is in their range, else
     * the first; none on a day known to be closed, without asking; and that day's tee times not yet
     * started, in time order, each priced for the party as the partner charges it — in the visitor's
     * currency when it can be restated, else in the course's. A PartnerUnavailableError when the
     * day's tee times cannot be had.
     */
    private async partnerAvailability(course: PartnerCourse, { date, players, currency }: DayQuery, now: Date): Promise<Availability> {
        const tz = course.timezone;
        const id = partnerCourseId(course);
        const today = localDate(now, tz);
        const end = addDays(today, course.bookingWindowDays - 1);

        const months = await Promise.all(monthsBetween(today, end).map((m) => this.partner.openDays(id, m)));
        const openDates = months.includes(null)
            ? null
            : [...new Set(months.flatMap((m) => (m ?? []).map((d) => d.date)))].filter((d) => d >= today && d <= end).sort();
        const firstDate = openDates ? (openDates[0] ?? today) : today;
        const lastDate = openDates ? (openDates[openDates.length - 1] ?? today) : end;
        const day = date && date >= firstDate && date <= lastDate ? date : firstDate;
        const answer = { timezone: tz, date: day, firstDate, lastDate, players, openDates };
        if (openDates && !openDates.includes(day)) return { ...answer, teeTimes: [] };

        const sheet = await this.partner.day(id, day);
        const local = sheet.currency;
        const asked = currency?.trim().toUpperCase();
        const to = asked && CURRENCY.test(asked) ? asked : local;
        const startsAt = (t: PartnerTeeTime) => zonedTimeToUtc(day, t.time, tz);
        const open = sheet.teeTimes
            .filter((t) => startsAt(t).getTime() > now.getTime())
            .sort((a, b) => a.time.localeCompare(b.time));
        const convert = makeStrictConverter(
            open.length > 0 && to !== local ? await this.rates().catch(() => null) : null,
            undefined,
            () => now.getTime(),
        );

        const teeTimes = open.map((t): TeeTimeOffer => {
            const price = partnerPrice(t, players, local);
            const shown = restated(price, local, to, convert);
            return {
                id:             `dm-${t.id}`,
                startsAt:       startsAt(t).toISOString(),
                localTime:      t.time,
                spotsLeft:      t.spotsLeft,
                allInPerPlayer: shown.perPlayer,
                currency:       shown.currency,
                partner: {
                    minPlayers:  t.minPlayers,
                    holes:       t.holes > 0 ? t.holes : null,
                    partyTotal:  shown.partyTotal,
                    local:       { currency: local, partyTotal: price.partyTotal },
                    priceGroups: shown.priceGroups,
                    payAtCourse: price.payAtCourse.map((p) => ({ ...p, currency: local })),
                    note:        t.note,
                },
            };
        });

        const theirPrice = months.flatMap((m) => m ?? []).find((d) => d.date === day)?.price;
        checkDayPrice(course.slug, day, sheet, theirPrice);
        return { ...answer, teeTimes };
    }
```

Add after the class:
```ts
/** "2026-12", "2027-01", … from the month of one "YYYY-MM-DD" to the month of another. */
function monthsBetween(from: string, to: string): string[] {
    const months: string[] = [];
    let [year, month] = from.split('-').map(Number);
    let key = from.slice(0, 7);
    while (key <= to.slice(0, 7)) {
        months.push(key);
        [year, month] = month === 12 ? [year + 1, 1] : [year, month + 1];
        key = `${year}-${String(month).padStart(2, '0')}`;
    }
    return months;
}

/** A partner's price in the visitor's currency, or, when it cannot be restated, in the course's own. */
function restated(price: PartnerPrice, from: string, to: string, convert: (amount: number, from: string, to: string) => number) {
    const own = { currency: from, perPlayer: price.perPlayer, partyTotal: price.partyTotal, priceGroups: price.priceGroups };
    if (to === from) return own;
    try {
        const into = (amount: number) => roundToCurrency(convert(amount, from, to), to);
        return {
            currency:    to,
            perPlayer:   into(price.perPlayer),
            partyTotal:  into(price.partyTotal),
            priceGroups: price.priceGroups.map((g) => ({ label: g.label, perPlayer: into(g.perPlayer) })),
        };
    } catch {
        return own;
    }
}

/**
 * The partner's price for a day is the cheapest a player pays that day. Ours, worked out from its tee
 * times, should be the same; when it is not, we have read its prices wrong, and the log says so early.
 * Nothing on the page changes.
 */
function checkDayPrice(course: string, date: string, sheet: PartnerDay, theirs: number | null | undefined): void {
    if (theirs == null || sheet.teeTimes.length === 0) return;
    const ours = Math.min(...sheet.teeTimes.map((t) => {
        const p = partnerPrice(t, 1, sheet.currency);
        return p.priceGroups.length > 0 ? Math.min(...p.priceGroups.map((g) => g.perPlayer)) : p.perPlayer;
    }));
    if (Math.abs(ours - theirs) >= 0.01) logger.warn('[golf-partner] price differs', { course, date, ours, theirs });
}
```

- [ ] **Step 5: Answer 503 in `src/controllers/golf.controller.ts`**

Add to the imports:
```ts
import { PartnerUnavailableError } from '@/lib/golf/partner/types';
```

After `const notFound = …;` add:
```ts
/** A partner's tee times could not be had. The page offers Retry, and Book on the partner's site. */
const partnerUnavailable = () =>
    new AppError(503, "The partner's tee times could not be loaded. Try again, or book on the partner's site.", 'PARTNER_UNAVAILABLE');
```

In `teeTimesOnDay`, replace
```ts
            res.json({ success: true, data: day });
        } catch (err) { next(err); }
    };

    adminListSchedules = async
```
with
```ts
            res.json({ success: true, data: day });
        } catch (err) { next(err instanceof PartnerUnavailableError ? partnerUnavailable() : err); }
    };

    adminListSchedules = async
```

- [ ] **Step 6: Run the tests to see them pass**

Run: `npx vitest run src/__tests__/golfTeeTimes.service.test.ts src/__tests__/golf.routes.test.ts`
Expected: PASS, all cases.

- [ ] **Step 7: Type-check**

Run: `npx tsc --noEmit -p .`
Expected: no errors.

- [ ] **Step 8: Commit**

```powershell
git add src/services/golfTeeTimes.service.ts src/controllers/golf.controller.ts src/__tests__/golfTeeTimes.service.test.ts src/__tests__/golf.routes.test.ts
git commit -m "feat(golf): a partner course's open days and tee times, priced as it charges" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

## Task 11: Guard — our booking flow refuses a partner's tee times

**Files:**
- Test: `src/__tests__/golf.routes.test.ts`

- [ ] **Step 1: Add the guard**

Inside `describe('golf bookings', …)`, after "answers 404 for a tee time that is not there, or not even an id", add:
```ts
    it("refuses a partner's tee time: those are booked on the partner's site, never here", async () => {
        expect((await call('GET', '/golf/tee-times/dm-205537/quote')).status).toBe(404);
        expect(bookings.quote).not.toHaveBeenCalled();
        const res = await call('POST', '/golf/bookings', { role: 'customer', body: { ...START, teeTimeId: 'dm-205537' } });
        expect(res.status).toBe(422);
        expect(res.body.details).toHaveProperty('teeTimeId');
        expect(bookings.start).not.toHaveBeenCalled();
    });
```

- [ ] **Step 2: Run it**

Run: `npx vitest run src/__tests__/golf.routes.test.ts`
Expected: PASS — the quote endpoint already answers 404 for any id that is not a UUID, and booking start refuses one with 422. This pins that down.

- [ ] **Step 3: Commit**

```powershell
git add src/__tests__/golf.routes.test.ts
git commit -m "test(golf): our checkout refuses a partner's tee time" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

## Task 12: api-v2 docs, and the whole suite

**Files:**
- Modify: `CONTEXT.md`
- Create: `docs/adr/0007-partner-golf-courses-are-cheapestgo-only.md`

- [ ] **Step 1: `CONTEXT.md` — amend Golf Course, add Partner Course**

In "## Golf Course", replace
```
A course CheapestGo can arrange play at, curated by the team in the admin. There is no supplier behind it: a course exists because someone typed it in, and a customer sees it only once it is published
```
with
```
A course CheapestGo can arrange play at, curated by the team in the admin. There is no supplier behind one of ours (a partner's is a **Partner Course**): it exists because someone typed it in, and a customer sees it only once it is published
```

After the Golf Booking section (before "## Payment"), add:
```markdown
## Partner Course

A golf course whose tee times, prices and booking belong to a partner — Deemples, for now — shown beside ours on CheapestGo only ([ADR-0007](docs/adr/0007-partner-golf-courses-are-cheapestgo-only.md)). We show the course, its open days and its tee times, priced as the partner charges them, and **Book** sends the golfer to the course's page on the partner's site with our tags, where they pick the time again and pay. It is never in our database, our checkout or My Bookings: its id is `deemples:<theirs>`, its tee times' ids are `dm-<theirs>`, and our bookings refuse them. A partner course that is one of ours — the same page slug, or the same name in the same country — is hidden behind ours. `GOLF_PARTNER` turns partner courses on; the app's on-sale switch hides them with the rest of golf.
_Avoid_: calling a partner course's price our quote — the partner's checkout decides it, in its own currency.
```

- [ ] **Step 2: Write `docs/adr/0007-partner-golf-courses-are-cheapestgo-only.md`**

```markdown
# Partner golf courses are shown on CheapestGo only

**Status:** accepted · 2026-12-23

Deemples sells tee times at golf courses in Malaysia, Thailand, Vietnam, Singapore, Indonesia and
Brunei, and pays us a share of the bookings we send it. Its partner API lets us show its courses,
open days, tee times and prices beside our own; the golfer books and pays on deemples.com, which
credits the booking to us by the tags on the link. Our keys are registered for one origin, and the
agreement is CheapestGo's.

**Partner courses are shown on CheapestGo only.** api-v2 asks Deemples only when the brand it
serves is CheapestGo (`currentBrandName()`), so an AirangGo deployment never calls it and its pages
show our own courses only. The app needs no brand check: it shows what api-v2 answers.

This departs from "both brands sell the same catalogue" (app-v2 CONTEXT.md, **On Sale**) for
partner courses only. Our own courses are still sold on both brands alike.

## Considered Options

**Both brands** was rejected for now. Showing Deemples on AirangGo needs Deemples' agreement and
keys for AirangGo's origin. When it has them, this rule changes; no new code is needed.

**Choosing courses one by one** was rejected. Every course Deemples lists is shown, and one that is
also ours is hidden behind ours (CONTEXT.md, **Partner Course**), so there is nothing to choose.

## Consequences

**The golf list differs between brands while golf is on sale.** A Malaysian course on CheapestGo
is not on AirangGo. Nothing links one brand's golf pages to the other's, so neither shows a dead link.

**A wrong setting shows our own courses, not an error.** `GOLF_PARTNER` on a brand other than
CheapestGo, or without every `DEEMPLES_*` setting, logs one warning and serves our courses only.
```

- [ ] **Step 3: Run the whole api-v2 suite, the type check and lint**

Run: `npm test`
Expected: all tests pass, apart from any failure recorded as pre-existing in Task 0.

Run: `npx tsc --noEmit -p .`
Expected: no errors.

Run: `npm run lint`
Expected: no errors in the files this work touched.

- [ ] **Step 4: Commit**

```powershell
git add CONTEXT.md docs/adr/0007-partner-golf-courses-are-cheapestgo-only.md
git commit -m "docs(golf): Partner Course, and ADR-0007 — partner courses on CheapestGo only" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

**From here on, work in the app-v2 worktree** `c:\Users\USER\Documents\GitHub\cheapestgo-app-v2-golf-deemples` (branch `feat/golf-deemples`). Every command below runs there unless it names another folder.

## Task 13: app-v2 types, and the place line

**Files:**
- Modify: `src/features/golf/types.ts`
- Create: `src/features/golf/lib/place.ts`
- Test: `src/features/golf/__tests__/place.test.ts`

The new fields are optional in the app: an answer from an api-v2 without partner courses has none of them, and every existing fixture stays valid. Absent means "ours".

- [ ] **Step 1: Write the failing test `src/features/golf/__tests__/place.test.ts`**

```ts
import { describe, expect, it } from 'vitest';
import { coursePlace } from '@/features/golf/lib/place';

describe('coursePlace', () => {
    it('names the city and the country', () => {
        expect(coursePlace({ city: 'Mandaluyong', country: 'Philippines' })).toBe('Mandaluyong · Philippines');
    });

    it('names the country alone when there is no city', () => {
        expect(coursePlace({ city: '', country: 'Malaysia' })).toBe('Malaysia');
        expect(coursePlace({ city: '  ', country: 'Malaysia' })).toBe('Malaysia');
    });
});
```

- [ ] **Step 2: Run it to see it fail**

Run: `pnpm vitest run src/features/golf/__tests__/place.test.ts`
Expected: FAIL — cannot resolve `@/features/golf/lib/place`.

- [ ] **Step 3: Write `src/features/golf/lib/place.ts`**

```ts
import type { GolfCourse } from '@/features/golf/types';

/** "Mandaluyong · Philippines"; just "Malaysia" for a partner's course that names no city. */
export function coursePlace(c: Pick<GolfCourse, 'city' | 'country'>): string {
    return [c.city, c.country].map((part) => part.trim()).filter(Boolean).join(' · ');
}
```

- [ ] **Step 4: Run it to see it pass**

Run: `pnpm vitest run src/features/golf/__tests__/place.test.ts`
Expected: 2 passed.

- [ ] **Step 5: The types, in `src/features/golf/types.ts`**

Replace
```ts
    holes:        number;
    par:          number | null;
```
with
```ts
    /** Null when a partner does not say: an indoor venue, or a course it lists without them. */
    holes:        number | null;
    par:          number | null;
```

Replace
```ts
    /** A time zone and at least one schedule: the course has tee times to show. */
    bookable:     boolean;
}
```
with
```ts
    /** A time zone and at least one schedule: the course has tee times to show. */
    bookable:     boolean;
    /** `indoor`: a simulator or indoor venue. Absent from an api-v2 that predates partner courses. */
    venue?:       'course' | 'indoor';
    /** Whose tee times these are when they are not ours (api-v2 CONTEXT.md, "Partner Course"). */
    partner?:     CoursePartner | null;
}

/** The partner that sells a partner course's tee times, and the course's own page on its site. */
export interface CoursePartner {
    id:      'deemples';
    name:    string;
    bookUrl: string;
}
```

Replace
```ts
    allInPerPlayer: number | null;
    currency:       string | null;
}

/** A course-local day of tee times, and the range of days that can be picked. */
export interface TeeTimeDay {
    timezone:  string;
    date:      string;
    firstDate: string;
    lastDate:  string;
    players:   number;
    teeTimes:  TeeTimeOffer[];
}
```
with
```ts
    allInPerPlayer: number | null;
    currency:       string | null;
    /** A partner's tee time: what the partner charges and needs. Null or absent for ours. */
    partner?:       PartnerOfferDetails | null;
}

/** What the course page needs to send a golfer to a partner's tee time (api-v2 golfTeeTimes.service). */
export interface PartnerOfferDetails {
    minPlayers:  number;
    /** Null for a simulator bay. */
    holes:       number | null;
    /** The party's total, in the offer's currency. */
    partyTotal:  number;
    /** What the partner will charge, in the course's currency. */
    local:       { currency: string; partyTotal: number };
    /** Each price group per player, in the offer's currency, when the partner has more than one. */
    priceGroups: { label: string; perPlayer: number }[];
    /** Paid at the course on the day, in the course's currency: listed, never added. */
    payAtCourse: { label: string; amount: number; currency: string; sharedBy: number | null }[];
    /** The partner's own words, shown as plain text. */
    note:        string | null;
}

/** A course-local day of tee times, and the range of days that can be picked. */
export interface TeeTimeDay {
    timezone:  string;
    date:      string;
    firstDate: string;
    lastDate:  string;
    players:   number;
    /** A partner course's days with tee times, when the partner said which; null or absent for ours. */
    openDates?: string[] | null;
    teeTimes:  TeeTimeOffer[];
}
```

- [ ] **Step 6: Type-check**

Run: `pnpm type-check`
Expected: no errors. The app declares no typed messages, so `t('holes', { holes })` takes null; the admin's `{c.holes}` and `String(c?.holes ?? 18)` take it too. Tasks 15–16 stop the storefront printing a null.

- [ ] **Step 7: Commit**

```powershell
git add src/features/golf/types.ts src/features/golf/lib/place.ts src/features/golf/__tests__/place.test.ts
git commit -m "feat(golf): partner fields on courses and tee times, and the place line" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

## Task 14: The words, in four languages

**Files:**
- Modify: `src/locales/en.json`, `src/locales/ko.json`, `src/locales/ja.json`, `src/locales/zh.json`
- Modify: `src/locales/NEEDS_NATIVE_REVIEW.md`
- Test: `src/features/golf/__tests__/golf-locales.test.ts` (exists; it fails when one language lacks a golf key English has)

Each edit below names text that occurs once in its file. Use the Edit tool: the files are large, and a script that rewrites them would also rewrite their formatting.

- [ ] **Step 1: English, `src/locales/en.json`**

Replace
```
    "holes": "{holes} holes",
```
with
```
    "holes": "{holes} holes",
    "indoor": "Indoor golf",
    "teeTimesFrom": "Tee times from {partner}",
    "byPartner": "Tee times and booking by {partner}.",
```

Replace
```
      "justGone": "That time has just gone. Please pick another.",
      "book": "Book"
    },
```
with
```
      "justGone": "That time has just gone. Please pick another.",
      "book": "Book",
      "partner": {
        "minPlayers": "{count, plural, one {# player minimum} other {# players minimum}}",
        "priceNote": "Price per player as {partner} charges it, required extras included. An odd-sized party may pay a little more, shown in the total.",
        "groups": "Per player: {groups}",
        "payAtCourse": "Paid at the course: {items}",
        "sharedBy": "shared by {count}",
        "total": "Total for {count, plural, one {# player} other {# players}}",
        "charges": "{partner} charges {amount}",
        "repick": "You'll pick this time again on {partner} and pay there, in {currency}.",
        "book": "Book on {partner}",
        "newTab": "(opens in a new tab)"
      }
    },
```

- [ ] **Step 2: Run the locale test to see it fail**

Run: `pnpm vitest run src/features/golf/__tests__/golf-locales.test.ts`
Expected: FAIL — ko, ja and zh lack `indoor`, `teeTimesFrom`, `byPartner` and `teeTimes.partner.*`.

- [ ] **Step 3: Korean, `src/locales/ko.json`**

Replace
```
    "holes": "{holes}홀",
```
with
```
    "holes": "{holes}홀",
    "indoor": "실내 골프",
    "teeTimesFrom": "{partner} 제공 티타임",
    "byPartner": "티타임과 예약은 {partner}에서 제공합니다.",
```

Replace
```
      "justGone": "방금 마감된 시간입니다. 다른 시간을 선택해 주세요.",
      "book": "예약"
    },
```
with
```
      "justGone": "방금 마감된 시간입니다. 다른 시간을 선택해 주세요.",
      "book": "예약",
      "partner": {
        "minPlayers": "최소 {count}명",
        "priceNote": "{partner}에서 받는 1인당 요금이며 필수 추가 요금이 포함되어 있습니다. 홀수 인원은 요금이 조금 더 붙을 수 있으며 합계에 반영됩니다.",
        "groups": "1인당: {groups}",
        "payAtCourse": "골프장 현장 결제: {items}",
        "sharedBy": "{count}명 공동 부담",
        "total": "{count}명 합계",
        "charges": "{partner} 청구 금액: {amount}",
        "repick": "{partner}에서 이 시간을 다시 선택한 뒤 {currency}(으)로 결제합니다.",
        "book": "{partner}에서 예약",
        "newTab": "(새 탭에서 열림)"
      }
    },
```

- [ ] **Step 4: Japanese, `src/locales/ja.json`**

Replace
```
    "holes": "{holes}ホール",
```
with
```
    "holes": "{holes}ホール",
    "indoor": "インドアゴルフ",
    "teeTimesFrom": "{partner}のティータイム",
    "byPartner": "ティータイムと予約は{partner}が提供しています。",
```

Replace
```
      "justGone": "この時間は先ほど埋まりました。別の時間をお選びください。",
      "book": "予約"
    },
```
with
```
      "justGone": "この時間は先ほど埋まりました。別の時間をお選びください。",
      "book": "予約",
      "partner": {
        "minPlayers": "{count}名から",
        "priceNote": "{partner}が請求する1名あたりの料金です（必須の追加料金込み）。奇数の人数では少し高くなる場合があり、合計に含まれます。",
        "groups": "1名あたり：{groups}",
        "payAtCourse": "ゴルフ場で現地払い：{items}",
        "sharedBy": "{count}名で分担",
        "total": "{count}名の合計",
        "charges": "{partner}での請求額：{amount}",
        "repick": "{partner}でこの時間をもう一度選び、{currency}でお支払いいただきます。",
        "book": "{partner}で予約",
        "newTab": "（新しいタブで開きます）"
      }
    },
```

- [ ] **Step 5: Chinese, `src/locales/zh.json`**

Replace
```
    "holes": "{holes} 洞",
```
with
```
    "holes": "{holes} 洞",
    "indoor": "室内高尔夫",
    "teeTimesFrom": "开球时间由 {partner} 提供",
    "byPartner": "开球时间和预订由 {partner} 提供。",
```

Replace
```
      "justGone": "该时间刚刚被订走，请选择其他时间。",
      "book": "预订"
    },
```
with
```
      "justGone": "该时间刚刚被订走，请选择其他时间。",
      "book": "预订",
      "partner": {
        "minPlayers": "至少 {count} 人",
        "priceNote": "按 {partner} 的收费计算的每人价格，已含必选附加费用。单数人数可能会稍贵一些，已计入合计。",
        "groups": "每人：{groups}",
        "payAtCourse": "在球场现场支付：{items}",
        "sharedBy": "{count} 人分摊",
        "total": "{count} 人合计",
        "charges": "{partner} 收费：{amount}",
        "repick": "您需要在 {partner} 上再次选择这个时间，并以 {currency} 付款。",
        "book": "在 {partner} 预订",
        "newTab": "（在新标签页中打开）"
      }
    },
```

- [ ] **Step 6: Run the locale test, and check that all four files still parse**

Run: `pnpm vitest run src/features/golf/__tests__/golf-locales.test.ts`
Expected: all passed.

Run: `node -e "for (const l of ['en','ko','ja','zh']) JSON.parse(require('fs').readFileSync('src/locales/' + l + '.json', 'utf8')); console.log('ok')"`
Expected: `ok`.

- [ ] **Step 7: List the new translations for native review, in `src/locales/NEEDS_NATIVE_REVIEW.md`**

Insert this section after the "## golf extras" table (whose last row is the `golf.booking.extraNames.range_balls` row) and before "## Flight checkout — a flight already booked that day", with one blank line on each side:

```markdown
## golf — partner courses (Deemples)

Shown on a partner's golf course, whose tee times are Deemples': the golfer books and pays on
deemples.com (spec 2026-12-23-golf-deemples-partner). `{partner}` is the partner's name
(Deemples), `{amount}` a price with its currency, `{currency}` a currency code (MYR), `{items}` a
list such as "Caddy MYR 90.00 (shared by 2)", `{groups}` one such as "Resident THB 3,700.00 ·
Visitor THB 4,100.00". Written by Claude (2026-12-23).

| Key | English | 한국어 | 日本語 | 中文 |
|-----|---------|--------|--------|------|
| `golf.indoor` | Indoor golf | 실내 골프 | インドアゴルフ | 室内高尔夫 |
| `golf.teeTimesFrom` | Tee times from {partner} | {partner} 제공 티타임 | {partner}のティータイム | 开球时间由 {partner} 提供 |
| `golf.byPartner` | Tee times and booking by {partner}. | 티타임과 예약은 {partner}에서 제공합니다. | ティータイムと予約は{partner}が提供しています。 | 开球时间和预订由 {partner} 提供。 |
| `golf.teeTimes.partner.minPlayers` | {count} players minimum | 최소 {count}명 | {count}名から | 至少 {count} 人 |
| `golf.teeTimes.partner.priceNote` | Price per player as {partner} charges it, required extras included. An odd-sized party may pay a little more, shown in the total. | {partner}에서 받는 1인당 요금이며 필수 추가 요금이 포함되어 있습니다. 홀수 인원은 요금이 조금 더 붙을 수 있으며 합계에 반영됩니다. | {partner}が請求する1名あたりの料金です（必須の追加料金込み）。奇数の人数では少し高くなる場合があり、合計に含まれます。 | 按 {partner} 的收费计算的每人价格，已含必选附加费用。单数人数可能会稍贵一些，已计入合计。 |
| `golf.teeTimes.partner.groups` | Per player: {groups} | 1인당: {groups} | 1名あたり：{groups} | 每人：{groups} |
| `golf.teeTimes.partner.payAtCourse` | Paid at the course: {items} | 골프장 현장 결제: {items} | ゴルフ場で現地払い：{items} | 在球场现场支付：{items} |
| `golf.teeTimes.partner.sharedBy` | shared by {count} | {count}명 공동 부담 | {count}名で分担 | {count} 人分摊 |
| `golf.teeTimes.partner.total` | Total for {count} players | {count}명 합계 | {count}名の合計 | {count} 人合计 |
| `golf.teeTimes.partner.charges` | {partner} charges {amount} | {partner} 청구 금액: {amount} | {partner}での請求額：{amount} | {partner} 收费：{amount} |
| `golf.teeTimes.partner.repick` | You'll pick this time again on {partner} and pay there, in {currency}. | {partner}에서 이 시간을 다시 선택한 뒤 {currency}(으)로 결제합니다. | {partner}でこの時間をもう一度選び、{currency}でお支払いいただきます。 | 您需要在 {partner} 上再次选择这个时间，并以 {currency} 付款。 |
| `golf.teeTimes.partner.book` | Book on {partner} | {partner}에서 예약 | {partner}で予約 | 在 {partner} 预订 |
| `golf.teeTimes.partner.newTab` | (opens in a new tab) | (새 탭에서 열림) | （新しいタブで開きます） | （在新标签页中打开） |
```

- [ ] **Step 8: Commit**

```powershell
git add src/locales/en.json src/locales/ko.json src/locales/ja.json src/locales/zh.json src/locales/NEEDS_NATIVE_REVIEW.md
git commit -m "feat(golf): the words for partner courses, in four languages" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

## Task 15: The course card

**Files:**
- Modify: `src/features/golf/components/golf-course-card.tsx`
- Test: `src/features/golf/__tests__/golf-course-card.test.tsx` (new)

- [ ] **Step 1: Write the failing test `src/features/golf/__tests__/golf-course-card.test.tsx`**

```tsx
import React from 'react';
import { screen } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { renderWithIntl } from '@/shared/testing/renderWithIntl';
import type { GolfCourse } from '@/features/golf/types';

vi.mock('@/i18n/navigation', () => ({
    Link: ({ children, href, ...rest }: { children: React.ReactNode; href: string }) => <a href={href} {...rest}>{children}</a>,
}));

import { GolfCourseCard } from '@/features/golf/components/golf-course-card';

/** One course in the `/golf` grid: ours as before; a partner's by its country, without holes, saying whose it is. */

const course = (over: Partial<GolfCourse> = {}): GolfCourse => ({
    id: '1', slug: 'wack-wack', name: 'Wack Wack', country: 'Philippines', city: 'Mandaluyong', address: null,
    description: '', holes: 36, par: 72, greenFeeFrom: null, currency: 'KRW', imageUrls: [], amenities: [],
    status: 'published', createdAt: '', updatedAt: '', timezone: 'Asia/Manila', bookingWindowDays: 60, freeCancelHours: 48,
    scheduleCount: 1, bookable: true, ...over,
});

const DEEMPLES = { id: 'deemples', name: 'Deemples', bookUrl: 'https://site.example/my/course/palm-ridge-golf-club' } as const;

describe('GolfCourseCard', () => {
    it('shows our course with its city, country and holes, and no partner', () => {
        renderWithIntl(<GolfCourseCard course={course()} />);
        expect(screen.getByText('Mandaluyong · Philippines')).toBeInTheDocument();
        expect(screen.getByText('36 holes')).toBeInTheDocument();
        expect(screen.queryByText(/Tee times from/)).toBeNull();
    });

    it("shows a partner's course by its country alone, without holes, saying whose tee times they are", () => {
        renderWithIntl(<GolfCourseCard course={course({
            slug: 'palm-ridge-golf-club', name: 'Palm Ridge Golf Club', city: '', country: 'Malaysia', holes: null, par: null,
            venue: 'course', partner: DEEMPLES,
        })} />);
        expect(screen.getByText('Malaysia')).toBeInTheDocument();
        expect(screen.queryByText(/holes/)).toBeNull();
        expect(screen.getByText('Tee times from Deemples')).toBeInTheDocument();
        // A label, not a link: the card still opens our course page.
        expect(screen.getByRole('link')).toHaveAttribute('href', '/golf/palm-ridge-golf-club');
    });

    it('marks an indoor venue', () => {
        renderWithIntl(<GolfCourseCard course={course({ holes: null, venue: 'indoor', partner: DEEMPLES })} />);
        expect(screen.getByText('Indoor golf')).toBeInTheDocument();
    });
});
```

- [ ] **Step 2: Run it to see it fail**

Run: `pnpm vitest run src/features/golf/__tests__/golf-course-card.test.tsx`
Expected: FAIL — "Malaysia" is not found (the card prints " · Malaysia"), "Tee times from Deemples" and "Indoor golf" are not there.

- [ ] **Step 3: Change `src/features/golf/components/golf-course-card.tsx`**

Replace
```tsx
import { formatCurrency } from '@/shared/lib/format';
import type { GolfCourse } from '@/features/golf/types';
```
with
```tsx
import { formatCurrency } from '@/shared/lib/format';
import { coursePlace } from '@/features/golf/lib/place';
import type { GolfCourse } from '@/features/golf/types';

const CHIP = 'rounded-full bg-slate-100 px-2.5 py-1 font-medium text-slate-700 dark:bg-white/10 dark:text-slate-200';
```

Replace
```tsx
 * plate on the card surface that lifts on hover. The from-fee shows only when the course has one.
 */
```
with
```tsx
 * plate on the card surface that lifts on hover. The from-fee shows only when the course has one.
 * A partner's course says whose tee times they are, as a label: the card still opens our page.
 */
```

Replace
```tsx
                <p className="text-xs text-slate-500 dark:text-slate-400">{course.city} · {course.country}</p>
                <div className="flex items-center justify-between gap-3 pt-2 text-xs">
                    <span className="rounded-full bg-slate-100 px-2.5 py-1 font-medium text-slate-700 dark:bg-white/10 dark:text-slate-200">
                        {t('holes', { holes: course.holes })}
                    </span>
```
with
```tsx
                <p className="text-xs text-slate-500 dark:text-slate-400">{coursePlace(course)}</p>
                {course.partner && (
                    <p className="text-xs text-slate-500 dark:text-slate-400">{t('teeTimesFrom', { partner: course.partner.name })}</p>
                )}
                <div className="flex items-center justify-between gap-3 pt-2 text-xs">
                    <span className="flex flex-wrap gap-1.5">
                        {course.holes != null && <span className={CHIP}>{t('holes', { holes: course.holes })}</span>}
                        {course.venue === 'indoor' && <span className={CHIP}>{t('indoor')}</span>}
                    </span>
```

- [ ] **Step 4: Run it to see it pass**

Run: `pnpm vitest run src/features/golf/__tests__/golf-course-card.test.tsx`
Expected: 3 passed.

- [ ] **Step 5: Commit**

```powershell
git add src/features/golf/components/golf-course-card.tsx src/features/golf/__tests__/golf-course-card.test.tsx
git commit -m "feat(golf): course cards for partner courses: place, holes, indoor, whose tee times" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

## Task 16: The course page and the search sentence

**Files:**
- Modify: `src/features/golf/components/golf-course-view.tsx`
- Modify: `src/features/golf/components/golf-sentence.tsx`
- Test: `src/features/golf/__tests__/golf-course-view.test.tsx`, `src/features/golf/__tests__/golf-sentence.test.tsx` (both exist)

- [ ] **Step 1: Add the failing course page test**, in `golf-course-view.test.tsx`, as the last test of `describe('GolfCourseView', …)` (after "offers another try on any other failure"):

```tsx
    it("shows a partner's course: its country alone, no holes, Indoor golf, no About, and whose tee times they are", async () => {
        api.fetchGolfCourse.mockResolvedValue(course({
            slug: 'swing-lab', name: 'Swing Lab', city: '', country: 'Malaysia', holes: null, par: null, description: '',
            venue: 'indoor', partner: { id: 'deemples', name: 'Deemples', bookUrl: 'https://site.example/my/course/swing-lab' },
            timezone: 'Etc/GMT-8', bookable: true,
        }));
        // The band's tee times never arrive: this test is about the page around it.
        api.fetchTeeTimes.mockReturnValue(new Promise(() => {}));
        renderWithIntl(<GolfCourseView slug="swing-lab" />);
        await screen.findByRole('heading', { level: 1, name: 'Swing Lab' });
        expect(screen.getByText('Malaysia')).toBeInTheDocument();
        expect(screen.getByText('Indoor golf')).toBeInTheDocument();
        expect(screen.queryByText(/ holes$/)).toBeNull();
        expect(screen.queryByText(en.golf.aboutTitle)).toBeNull();
        expect(screen.getByText('Tee times and booking by Deemples.')).toBeInTheDocument();
    });
```

- [ ] **Step 2: Add the failing sentence test**, in `golf-sentence.test.tsx`. Change its import
```tsx
import { screen, waitFor } from '@testing-library/react';
```
to
```tsx
import { screen, waitFor, within } from '@testing-library/react';
```
and add, after "narrows the list as the visitor types":
```tsx
    it('names a course with no city by its country alone', async () => {
        const user = userEvent.setup();
        renderWithIntl(<GolfSentence courses={[course({ id: '3', slug: 'palm-ridge', name: 'Palm Ridge', city: '', country: 'Malaysia' })]} />);
        await user.click(screen.getByText('the course'));
        const row = screen.getByRole('button', { name: /Palm Ridge/ });
        expect(within(row).getByText('Malaysia')).toBeInTheDocument();
        expect(row).not.toHaveTextContent('·');
    });
```

- [ ] **Step 3: Run both to see them fail**

Run: `pnpm vitest run src/features/golf/__tests__/golf-course-view.test.tsx src/features/golf/__tests__/golf-sentence.test.tsx`
Expected: the two new tests FAIL (" · Malaysia", no "Indoor golf", no partner line); the others pass.

- [ ] **Step 4: Change `src/features/golf/components/golf-course-view.tsx`**

Replace
```tsx
import { TeeTimePicker, type TeeTimeSelection } from '@/features/golf/components/tee-time-picker';
```
with
```tsx
import { TeeTimePicker, type TeeTimeSelection } from '@/features/golf/components/tee-time-picker';
import { coursePlace } from '@/features/golf/lib/place';
```

Replace
```tsx
    const c = state.course;
    const text = paragraphs(c.description);
```
with
```tsx
    const c = state.course;
    const text = paragraphs(c.description);
    // A partner may give neither holes nor par; an indoor venue says so instead.
    const facts = [
        c.holes != null ? t('holes', { holes: c.holes }) : null,
        c.par != null ? t('par', { par: c.par }) : null,
        c.venue === 'indoor' ? t('indoor') : null,
    ].filter((fact): fact is string => fact !== null);
```

Replace
```tsx
            <CourseHero course={{ name: c.name, place: `${c.city} · ${c.country}`, images: c.imageUrls }} />
```
with
```tsx
            <CourseHero course={{ name: c.name, place: coursePlace(c), images: c.imageUrls }} />
```

Replace
```tsx
                    <Reveal>
                        <ul className="flex flex-wrap gap-2">
                            <li className={CHIP}>{t('holes', { holes: c.holes })}</li>
                            {c.par != null && <li className={CHIP}>{t('par', { par: c.par })}</li>}
                        </ul>
                    </Reveal>
```
with
```tsx
                    {facts.length > 0 && (
                        <Reveal>
                            <ul className="flex flex-wrap gap-2">
                                {facts.map((fact) => <li key={fact} className={CHIP}>{fact}</li>)}
                            </ul>
                        </Reveal>
                    )}
```

Replace
```tsx
                <div className="mt-12">
                    {c.bookable ? (
```
with
```tsx
                <div className="mt-12">
                    {c.partner && (
                        <p className="mb-3 text-sm text-slate-500 dark:text-slate-400">{t('byPartner', { partner: c.partner.name })}</p>
                    )}
                    {c.bookable ? (
```

- [ ] **Step 5: Change `src/features/golf/components/golf-sentence.tsx`**

Replace
```tsx
import { GOLF_FACE, rememberGolfSearch } from '@/features/golf/lib/last-search';
```
with
```tsx
import { GOLF_FACE, rememberGolfSearch } from '@/features/golf/lib/last-search';
import { coursePlace } from '@/features/golf/lib/place';
```

Replace
```tsx
                                        {c.city} · {c.country}
```
with
```tsx
                                        {coursePlace(c)}
```

- [ ] **Step 6: Run both again, and the type check**

Run: `pnpm vitest run src/features/golf/__tests__/golf-course-view.test.tsx src/features/golf/__tests__/golf-sentence.test.tsx`
Expected: all passed.

Run: `pnpm type-check`
Expected: no errors.

- [ ] **Step 7: Commit**

```powershell
git add src/features/golf/components/golf-course-view.tsx src/features/golf/components/golf-sentence.tsx src/features/golf/__tests__/golf-course-view.test.tsx src/features/golf/__tests__/golf-sentence.test.tsx
git commit -m "feat(golf): partner courses on the course page and in the search sentence" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

## Task 17: `/go/deemples` — the partner, its pages, and its tags

**Files:**
- Modify: `src/features/referrals/lib/partners.ts`
- Create: `src/features/referrals/lib/deemples.ts`
- Modify: `src/features/referrals/components/partner-redirect.tsx`
- Test: `src/features/referrals/__tests__/partners.test.ts` (exists), `src/features/referrals/__tests__/deemples.test.ts` (new), `src/features/referrals/__tests__/partner-redirect.test.tsx` (exists)

- [ ] **Step 1: Add the failing partner test**, at the end of `partners.test.ts`:

```ts
describe('Deemples links', () => {
    it.each([
        'https://deemples.com/my/course/palm-ridge-golf-club',
        'https://www.deemples.com/th-en/course/river-hills',
        'https://deemples.com/vn-en',
        'https://deemples.com/my/',
        // The sandbox site, allowed until Deemples' live keys arrive (spec §12).
        'https://stunning-sunrise-8159mdcnvhkf.vapor-farm-a1.com/my/course/palm-ridge-golf-club',
    ])('takes %s', (link) => {
        expect(partnerLink('deemples', link)).toBe(link);
    });

    it.each([
        ['plain http', 'http://deemples.com/my/course/palm-ridge-golf-club'],
        ['another host', 'https://evil.example/my/course/palm-ridge-golf-club'],
        ['a host that only ends like it', 'https://notdeemples.com/my/course/palm-ridge-golf-club'],
        ['its sign-in page', 'https://deemples.com/login'],
        ['a country path it does not use', 'https://deemples.com/th/course/river-hills'],
        ['a page under a course', 'https://deemples.com/my/course/palm-ridge-golf-club/checkout'],
    ])('refuses %s', (_, link) => {
        expect(partnerLink('deemples', link)).toBeNull();
    });

    it('is a partner the redirect page knows, credited by our utm tags', () => {
        expect(isReferralPartner('deemples')).toBe(true);
        expect(REFERRAL_PARTNERS.deemples.tracking).toBe('utm');
    });

    it('knows the course page as a placement', () => {
        expect(isReferralPlacement('course_page')).toBe(true);
    });
});
```

- [ ] **Step 2: Write the failing tag test `src/features/referrals/__tests__/deemples.test.ts`**

```ts
import { describe, it, expect } from 'vitest';
import { withDeemplesTags } from '../lib/deemples';

/** Deemples credits a visit by our utm tags, so every link to it leaves with them, and only them. */

const COURSE = 'https://deemples.com/my/course/palm-ridge-golf-club';

describe('withDeemplesTags', () => {
    it('adds our source, our medium, and where on our pages it was clicked', () => {
        const url = new URL(withDeemplesTags(COURSE, 'course_page'));
        expect(url.origin + url.pathname).toBe(COURSE);
        expect(Object.fromEntries(url.searchParams)).toEqual({ utm_source: 'cheapestgo', utm_medium: 'referral', utm_content: 'course_page' });
    });

    it('replaces utm tags already on the link, and keeps its other parameters', () => {
        const url = new URL(withDeemplesTags(`${COURSE}?utm_source=someone&UTM_Campaign=x&date=2026-12-24`, 'course_page'));
        expect(url.searchParams.get('utm_source')).toBe('cheapestgo');
        expect(url.searchParams.has('UTM_Campaign')).toBe(false);
        expect(url.searchParams.get('date')).toBe('2026-12-24');
    });

    it('leaves out the content tag when it is not known where the link was clicked', () => {
        const url = new URL(withDeemplesTags(COURSE));
        expect(url.searchParams.has('utm_content')).toBe(false);
        expect(url.searchParams.get('utm_medium')).toBe('referral');
    });
});
```

- [ ] **Step 3: Add the failing redirect test**, at the end of `partner-redirect.test.tsx`:

```tsx
describe('the redirect to Deemples', () => {
    const COURSE = 'https://deemples.com/my/course/palm-ridge-golf-club';
    const TAGGED = `${COURSE}?utm_source=cheapestgo&utm_medium=referral&utm_content=course_page`;

    it('asks api-v2 nothing, and goes on the link with our tags once the page has been read', async () => {
        renderWithIntl(<PartnerRedirect partner="deemples" to={COURSE} placement="course_page" />);
        expect(screen.getByRole('heading', { name: 'Taking you to Deemples…' })).toBeInTheDocument();

        await advance(REDIRECT_DELAY_MS - 1);
        expect(replace).not.toHaveBeenCalled();
        await advance(1);
        expect(replace).toHaveBeenCalledWith(TAGGED);
        expect(replace).toHaveBeenCalledTimes(1);
        expect(api.post).not.toHaveBeenCalled();
    });

    it('points "Continue" at the tagged link from the start', () => {
        renderWithIntl(<PartnerRedirect partner="deemples" to={COURSE} placement="course_page" />);
        expect(screen.getByRole('link', { name: 'Not moving? Continue to Deemples' })).toHaveAttribute('href', TAGGED);
    });

    it('opens no Deemples page it does not sell on', async () => {
        renderWithIntl(<PartnerRedirect partner="deemples" to="https://deemples.com/login" placement="course_page" />);
        expect(screen.getByRole('heading', { name: "This link can't be opened." })).toBeInTheDocument();
        await advance(REDIRECT_DELAY_MS);
        expect(replace).not.toHaveBeenCalled();
    });
});
```
(`window.location.replace` is a stub in this file: nothing opens a real page.)

- [ ] **Step 4: Run the three to see them fail**

Run: `pnpm vitest run src/features/referrals/__tests__/partners.test.ts src/features/referrals/__tests__/deemples.test.ts src/features/referrals/__tests__/partner-redirect.test.tsx`
Expected: FAIL — `deemples` is not a partner, `course_page` is not a placement, `../lib/deemples` cannot be resolved; the type check would also refuse `partner="deemples"`.

- [ ] **Step 5: The partner, in `src/features/referrals/lib/partners.ts`**

Replace
```ts
import { Plane, Sofa, Ticket } from 'lucide-react';
```
with
```ts
import { Flag, Plane, Sofa, Ticket } from 'lucide-react';
```

Replace
```ts
 * - `ref` (LoungePair): the redirect page adds our brand's tag to the link itself
 *   (loungepair.ts). api-v2's lounge links keep to the same hosts and pages
 *   (src/lib/lounges/normalize.ts).
```
with
```ts
 * - `ref` (LoungePair): the redirect page adds our brand's tag to the link itself
 *   (loungepair.ts). api-v2's lounge links keep to the same hosts and pages
 *   (src/lib/lounges/normalize.ts).
 * - `utm` (Deemples): the redirect page adds our utm tags to the link itself (deemples.ts). The
 *   link is a golf course's page there, as api-v2 builds it (src/lib/golf/partner/normalize.ts,
 *   `bookUrl`): `/my/course/<slug>` for Malaysia, `/<code>-en/course/<slug>` elsewhere, or the
 *   country's home page when the course's slug is not known.
```

Replace
```ts
        tracking: 'ref',
    },
} as const;
```
with
```ts
        tracking: 'ref',
    },
    deemples: {
        name: 'Deemples',
        icon: Flag,
        // The sandbox site's host is allowed only until Deemples' live keys arrive (spec §12): remove it then.
        hosts: ['deemples.com', 'www.deemples.com', 'stunning-sunrise-8159mdcnvhkf.vapor-farm-a1.com'],
        paths: /^\/(?:my|[a-z]{2,3}-en)(?:\/course\/[a-z0-9-]+)?\/?$/,
        tracking: 'utm',
    },
} as const;
```

Replace
```ts
export const REFERRAL_PLACEMENTS = ['map_menu', 'list_section'] as const;
```
with
```ts
export const REFERRAL_PLACEMENTS = ['map_menu', 'list_section', 'course_page'] as const;
```

- [ ] **Step 6: Write `src/features/referrals/lib/deemples.ts`**

```ts
import type { ReferralPlacement } from './partners';

/**
 * Deemples, the golf tee-time partner. It credits a booking to us by the utm tags on the visit
 * (`utm_source=cheapestgo`, `utm_medium=referral`, and `utm_content` for where on our pages the
 * link was clicked), so every link to it must leave with them. The redirect page (`/go/deemples`)
 * is the only way out to Deemples, and it is where the tags are added (partner-redirect.tsx). Any
 * utm tags already on the link are replaced, so the visit is credited to us alone.
 */
export function withDeemplesTags(link: string, placement?: ReferralPlacement): string {
    const url = new URL(link);
    for (const key of [...url.searchParams.keys()]) {
        if (key.toLowerCase().startsWith('utm_')) url.searchParams.delete(key);
    }
    url.searchParams.set('utm_source', 'cheapestgo');
    url.searchParams.set('utm_medium', 'referral');
    if (placement) url.searchParams.set('utm_content', placement);
    return url.toString();
}
```

- [ ] **Step 7: The redirect, in `src/features/referrals/components/partner-redirect.tsx`**

Replace
```tsx
import { withLoungePairRef } from '../lib/loungepair';
```
with
```tsx
import { withDeemplesTags } from '../lib/deemples';
import { withLoungePairRef } from '../lib/loungepair';
```

Replace
```tsx
 * LoungePair counts a visit by our brand's tag on its own link (`tracking: 'ref'`), so for it
 * nothing is asked: the page adds the tag and goes after REDIRECT_DELAY_MS.
```
with
```tsx
 * LoungePair counts a visit by our brand's tag on its own link (`tracking: 'ref'`), and Deemples
 * by our utm tags on it (`tracking: 'utm'`), so for them nothing is asked: the page adds the tags
 * and goes after REDIRECT_DELAY_MS.
```

Replace
```tsx
    // The link as the partner should get it: LoungePair's with our brand's tag, which is what
    // credits the visit; the others' as they are, until api-v2's tracked link replaces them.
    const ownLink = link && tracking === 'ref' ? withLoungePairRef(link, DEPLOYMENT_BRAND_NAME) : link;
```
with
```tsx
    // The link as the partner should get it: LoungePair's with our brand's tag and Deemples' with
    // our utm tags, which are what credit the visit; the others' as they are, until api-v2's
    // tracked link replaces them.
    const ownLink = !link ? link
        : tracking === 'ref' ? withLoungePairRef(link, DEPLOYMENT_BRAND_NAME)
        : tracking === 'utm' ? withDeemplesTags(link, placement)
        : link;
```

Replace
```tsx
        if (tracking === 'ref') {
            // Nothing to ask api-v2 for: the tag on the link is what LoungePair counts.
```
with
```tsx
        if (tracking === 'ref' || tracking === 'utm') {
            // Nothing to ask api-v2 for: the tags on the link are what the partner counts.
```

- [ ] **Step 8: Run the three again, and the type check**

Run: `pnpm vitest run src/features/referrals/__tests__/partners.test.ts src/features/referrals/__tests__/deemples.test.ts src/features/referrals/__tests__/partner-redirect.test.tsx`
Expected: all passed.

Run: `pnpm type-check`
Expected: no errors.

- [ ] **Step 9: Commit**

```powershell
git add src/features/referrals/lib/partners.ts src/features/referrals/lib/deemples.ts src/features/referrals/components/partner-redirect.tsx src/features/referrals/__tests__/partners.test.ts src/features/referrals/__tests__/deemples.test.ts src/features/referrals/__tests__/partner-redirect.test.tsx
git commit -m "feat(referrals): /go/deemples — Deemples course pages, with our utm tags" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

## Task 18: The pieces the picker needs for a partner's tee time

**Files:**
- Create: `src/features/golf/lib/partner.ts`
- Create: `src/features/golf/components/partner-booking.tsx`
- Test: `src/features/golf/__tests__/partner.test.ts`, `src/features/golf/__tests__/partner-booking.test.tsx` (both new)

- [ ] **Step 1: Write the failing test `src/features/golf/__tests__/partner.test.ts`**

```ts
import { describe, expect, it } from 'vitest';
import { fits, isOpenDay, minPlayers, mixedHoles } from '@/features/golf/lib/partner';
import type { PartnerOfferDetails, TeeTimeOffer } from '@/features/golf/types';

const details = (over: Partial<PartnerOfferDetails> = {}): PartnerOfferDetails => ({
    minPlayers: 2, holes: 18, partyTotal: 460, local: { currency: 'MYR', partyTotal: 460 },
    priceGroups: [], payAtCourse: [], note: null, ...over,
});

const offer = (over: Partial<TeeTimeOffer> = {}): TeeTimeOffer => ({
    id: 'dm-101', startsAt: '2026-12-24T00:50:00Z', localTime: '08:50', spotsLeft: 4, allInPerPlayer: 230, currency: 'MYR',
    partner: details(), ...over,
});

describe('isOpenDay', () => {
    it('is any day when the partner did not say which are open', () => {
        expect(isOpenDay(null, '2026-12-28')).toBe(true);
        expect(isOpenDay(undefined, '2026-12-28')).toBe(true);
    });

    it('is only a listed day when it did', () => {
        expect(isOpenDay(['2026-12-24'], '2026-12-24')).toBe(true);
        expect(isOpenDay(['2026-12-24'], '2026-12-28')).toBe(false);
        expect(isOpenDay([], '2026-12-24')).toBe(false);
    });
});

describe('fits', () => {
    it('takes a party within the spots left and not under the minimum', () => {
        expect(fits(offer(), 2)).toBe(true);
        expect(fits(offer(), 4)).toBe(true);
        expect(fits(offer(), 1)).toBe(false);
        expect(fits(offer({ spotsLeft: 3 }), 4)).toBe(false);
    });

    it('takes one player on our own tee times', () => {
        expect(minPlayers(offer({ partner: null }))).toBe(1);
        expect(fits(offer({ partner: undefined }), 1)).toBe(true);
    });
});

describe('mixedHoles', () => {
    it('is true only when a day has tee times of different lengths', () => {
        expect(mixedHoles([offer(), offer({ id: 'dm-102' })])).toBe(false);
        expect(mixedHoles([offer(), offer({ id: 'dm-102', partner: details({ holes: 9 }) })])).toBe(true);
        expect(mixedHoles([offer({ partner: null })])).toBe(false);
        expect(mixedHoles([])).toBe(false);
    });
});
```

- [ ] **Step 2: Write the failing test `src/features/golf/__tests__/partner-booking.test.tsx`**

```tsx
import React from 'react';
import { fireEvent, screen } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderWithIntl } from '@/shared/testing/renderWithIntl';
import type { PartnerOfferDetails } from '@/features/golf/types';

vi.mock('@/i18n/navigation', () => ({
    getPathname: ({ href, locale }: { href: string; locale: string }) => (locale === 'en' ? href : `/${locale}${href}`),
}));

import { BookOnPartner, PartnerOfferSummary } from '@/features/golf/components/partner-booking';

/** "Book on Deemples ↗", and what a partner's price is made of. */

const DEEMPLES = { id: 'deemples', name: 'Deemples', bookUrl: 'https://site.example/my/course/palm-ridge-golf-club' } as const;

beforeEach(() => {
    window.dataLayer = [];
});

describe('BookOnPartner', () => {
    it("opens our redirect page for the course's page on the partner's site, in a new tab", () => {
        renderWithIntl(<BookOnPartner partner={DEEMPLES} city="" />);
        const link = screen.getByRole('link', { name: /^Book on Deemples/ });
        expect(link).toHaveAttribute('href', `/go/deemples?to=${encodeURIComponent(DEEMPLES.bookUrl)}&from=course_page`);
        expect(link).toHaveAttribute('target', '_blank');
        expect(link).toHaveAttribute('rel', 'sponsored noopener');
        expect(link).toHaveTextContent('(opens in a new tab)');
    });

    it('counts the click as a referral link from the course page', () => {
        renderWithIntl(<BookOnPartner partner={DEEMPLES} city="Kuala Lumpur" date="2026-12-24" />);
        fireEvent.click(screen.getByRole('link'));
        expect(window.dataLayer).toEqual([{
            event: 'referral_link_clicked', referral_partner: 'deemples', category: 'golf_tee_time', placement: 'course_page',
            city: 'Kuala Lumpur', check_in: '2026-12-24',
        }]);
    });

    it('leaves out a city and a day it does not have', () => {
        renderWithIntl(<BookOnPartner partner={DEEMPLES} city="" />);
        fireEvent.click(screen.getByRole('link'));
        expect(window.dataLayer).toEqual([{
            event: 'referral_link_clicked', referral_partner: 'deemples', category: 'golf_tee_time', placement: 'course_page',
        }]);
    });
});

describe('PartnerOfferSummary', () => {
    const details = (over: Partial<PartnerOfferDetails> = {}): PartnerOfferDetails => ({
        minPlayers: 1, holes: 18, partyTotal: 8200, local: { currency: 'THB', partyTotal: 8200 },
        priceGroups: [], payAtCourse: [], note: null, ...over,
    });

    it('lists the price groups, what is paid at the course, and the note', () => {
        renderWithIntl(<PartnerOfferSummary currency="THB" details={details({
            priceGroups: [{ label: 'Resident', perPlayer: 3700 }, { label: 'Visitor', perPlayer: 4100 }],
            payAtCourse: [
                { label: 'Caddy', amount: 400, currency: 'THB', sharedBy: null },
                { label: 'Buggy', amount: 700, currency: 'THB', sharedBy: 2 },
            ],
            note: 'Collared shirts only.',
        })} />);
        expect(screen.getByText('Per player: Resident THB 3,700.00 · Visitor THB 4,100.00')).toBeInTheDocument();
        expect(screen.getByText('Paid at the course: Caddy THB 400.00, Buggy THB 700.00 (shared by 2)')).toBeInTheDocument();
        expect(screen.getByText('Collared shirts only.')).toBeInTheDocument();
    });

    it('says nothing when there is nothing to add', () => {
        const { container } = renderWithIntl(<PartnerOfferSummary currency="THB" details={details()} />);
        expect(container).toBeEmptyDOMElement();
    });
});
```

- [ ] **Step 3: Run both to see them fail**

Run: `pnpm vitest run src/features/golf/__tests__/partner.test.ts src/features/golf/__tests__/partner-booking.test.tsx`
Expected: FAIL — cannot resolve `@/features/golf/lib/partner` and `@/features/golf/components/partner-booking`.

- [ ] **Step 4: Write `src/features/golf/lib/partner.ts`**

```ts
import type { TeeTimeOffer } from '@/features/golf/types';

/** Whether a day can be picked: any day in the range when the partner did not say which are open. */
export const isOpenDay = (openDates: string[] | null | undefined, date: string): boolean =>
    !openDates || openDates.includes(date);

/** The smallest party a tee time takes: the partner's minimum, or one. */
export const minPlayers = (offer: TeeTimeOffer): number => offer.partner?.minPlayers ?? 1;

/** Whether this party can have the tee time: spots enough, and not under its minimum. */
export const fits = (offer: TeeTimeOffer, players: number): boolean =>
    offer.spotsLeft >= players && players >= minPlayers(offer);

/** Whether a day's tee times differ in holes, so each must say its own. */
export const mixedHoles = (teeTimes: TeeTimeOffer[]): boolean =>
    new Set(teeTimes.map((tt) => tt.partner?.holes ?? null)).size > 1;
```

- [ ] **Step 5: Write `src/features/golf/components/partner-booking.tsx`**

```tsx
'use client';

import { ArrowUpRight } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import type { Locale } from '@/i18n/routing';
import { cn } from '@/shared/lib/cn';
import { money } from '@/features/golf/lib/format';
import { trackReferralLinkClicked } from '@/features/referrals/lib/analytics';
import { partnerRedirectHref } from '@/features/referrals/lib/partners';
import type { CoursePartner, PartnerOfferDetails } from '@/features/golf/types';

const MUTED = 'mt-0.5 text-[11px] text-slate-500 dark:text-slate-400';

/**
 * "Book on Deemples ↗". A partner course's tee times are booked and paid on the partner's site
 * (api-v2 CONTEXT.md, "Partner Course"): this opens our redirect page (`/go/deemples`) in a new
 * tab, which adds our tags and goes on to the course's page there. The click is counted as every
 * referral link's is (`referral_link_clicked`, placement `course_page`).
 */
export function BookOnPartner({ partner, city, date, className }: {
    partner: CoursePartner;
    /** The course's city, for the click's record; empty when the partner gave none. */
    city: string;
    /** The day the golfer was looking at, for the click's record. */
    date?: string;
    className?: string;
}) {
    const t = useTranslations('golf.teeTimes.partner');
    const locale = useLocale() as Locale;
    return (
        <a
            href={partnerRedirectHref(partner.id, partner.bookUrl, locale, 'course_page')}
            target="_blank"
            rel="sponsored noopener"
            onClick={() => trackReferralLinkClicked({
                partner:   partner.id,
                category:  'golf_tee_time',
                placement: 'course_page',
                city:      city || null,
                checkIn:   date ?? null,
                checkOut:  null,
            })}
            className={cn(
                'inline-flex h-12 items-center justify-center gap-2 rounded-full bg-linear-to-r from-blue-600 to-cyan-500 px-7 text-sm font-semibold text-white shadow-lg shadow-blue-600/30 transition-[filter] duration-150 hover:brightness-110',
                className,
            )}
        >
            {t('book', { partner: partner.name })} <ArrowUpRight size={16} aria-hidden />
            <span className="sr-only">{t('newTab')}</span>
        </a>
    );
}

/**
 * What a partner's price is made of, under the picked tee time: its price groups (per player, in
 * `currency`, the offer's), what is paid at the course on the day (in the course's currency, never
 * added to the total), and the partner's own note, as plain text.
 */
export function PartnerOfferSummary({ details, currency }: { details: PartnerOfferDetails; currency: string }) {
    const t = useTranslations('golf.teeTimes.partner');
    const locale = useLocale();
    const groups = details.priceGroups
        .map((g) => `${g.label} ${money(g.perPlayer, currency, locale)}`)
        .join(' · ');
    const atCourse = details.payAtCourse
        .map((p) => {
            const item = `${p.label} ${money(p.amount, p.currency, locale)}`;
            return p.sharedBy ? `${item} (${t('sharedBy', { count: p.sharedBy })})` : item;
        })
        .join(', ');
    return (
        <>
            {groups && <p className={MUTED}>{t('groups', { groups })}</p>}
            {atCourse && <p className={MUTED}>{t('payAtCourse', { items: atCourse })}</p>}
            {details.note && <p className={cn(MUTED, 'whitespace-pre-line')}>{details.note}</p>}
        </>
    );
}
```

- [ ] **Step 6: Run both again**

Run: `pnpm vitest run src/features/golf/__tests__/partner.test.ts src/features/golf/__tests__/partner-booking.test.tsx`
Expected: all passed.

- [ ] **Step 7: Commit**

```powershell
git add src/features/golf/lib/partner.ts src/features/golf/components/partner-booking.tsx src/features/golf/__tests__/partner.test.ts src/features/golf/__tests__/partner-booking.test.tsx
git commit -m "feat(golf): Book on the partner's site, and what its price is made of" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

## Task 19: The tee-time picker on a partner course

**Files:**
- Modify: `src/features/golf/components/tee-time-picker.tsx`
- Create: `src/features/golf/lib/selection.ts`
- Modify: `src/app/[locale]/golf/[slug]/page.tsx`
- Test: `src/features/golf/__tests__/tee-time-picker.partner.test.tsx`, `src/features/golf/__tests__/selection.test.ts` (both new); `src/features/golf/__tests__/tee-time-picker.test.tsx` (exists, must still pass unchanged)

- [ ] **Step 1: Write the failing test `src/features/golf/__tests__/tee-time-picker.partner.test.tsx`**

```tsx
import React from 'react';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderWithIntl } from '@/shared/testing/renderWithIntl';
import { useSearchStore } from '@/shared/stores/search.store';
import type { GolfCourse, PartnerOfferDetails, TeeTimeDay, TeeTimeOffer } from '@/features/golf/types';

const api = vi.hoisted(() => ({ fetchTeeTimes: vi.fn(), fetchTeeTimeQuote: vi.fn() }));
const nav = vi.hoisted(() => ({ replace: vi.fn(), push: vi.fn() }));
vi.mock('@/features/golf/api/golf.api', () => api);
vi.mock('@/i18n/navigation', () => ({
    useRouter: () => nav,
    Link: ({ children, href, ...rest }: { children: React.ReactNode; href: string }) => <a href={href} {...rest}>{children}</a>,
    getPathname: ({ href, locale }: { href: string; locale: string }) => (locale === 'en' ? href : `/${locale}${href}`),
}));

import { TeeTimePicker } from '@/features/golf/components/tee-time-picker';

/**
 * The booking band on a partner's course (spec 2026-12-23-golf-deemples-partner §7.4): its closed
 * days and its minimum party greyed, nothing quoted, the partner's price summed up, and Book sending
 * the golfer to the partner's site through our redirect page.
 */

const BOOK_URL = 'https://site.example/my/course/palm-ridge-golf-club';
const BOOK_HREF = `/go/deemples?to=${encodeURIComponent(BOOK_URL)}&from=course_page`;

const course: GolfCourse = {
    id: 'deemples:c-1', slug: 'palm-ridge-golf-club', name: 'Palm Ridge Golf Club', country: 'Malaysia', city: '',
    address: null, description: '', holes: null, par: null, greenFeeFrom: 230, currency: 'MYR', imageUrls: [], amenities: [],
    status: 'published', createdAt: '', updatedAt: '', timezone: 'Etc/GMT-8', bookingWindowDays: 60, freeCancelHours: 0,
    scheduleCount: 0, bookable: true, venue: 'course',
    partner: { id: 'deemples', name: 'Deemples', bookUrl: BOOK_URL },
};

const details = (over: Partial<PartnerOfferDetails> = {}): PartnerOfferDetails => ({
    minPlayers: 2, holes: 18, partyTotal: 460, local: { currency: 'MYR', partyTotal: 460 }, priceGroups: [],
    payAtCourse: [{ label: 'Caddy', amount: 90, currency: 'MYR', sharedBy: 2 }], note: null, ...over,
});

const offer = (over: Partial<TeeTimeOffer> = {}): TeeTimeOffer => ({
    id: 'dm-101', startsAt: '2026-12-24T00:50:00Z', localTime: '08:50', spotsLeft: 4, allInPerPlayer: 230, currency: 'MYR',
    partner: details(), ...over,
});

const day = (over: Partial<TeeTimeDay> = {}): TeeTimeDay => ({
    timezone: 'Etc/GMT-8', date: '2026-12-24', firstDate: '2026-12-24', lastDate: '2026-12-27', players: 2,
    openDates: ['2026-12-24', '2026-12-26', '2026-12-27'], teeTimes: [offer()], ...over,
});

/** api-v2 answers the day asked (the first open day when none is), for the party asked, with these times. */
const answer = (teeTimes: TeeTimeOffer[]) =>
    api.fetchTeeTimes.mockImplementation(async (_slug: string, opts: { date?: string; players: number }) =>
        day({ date: opts.date ?? '2026-12-24', players: opts.players, teeTimes }));

beforeEach(() => {
    vi.clearAllMocks();
    useSearchStore.setState({ userCurrency: 'MYR' });
    answer([offer()]);
});

const time = (label: string) => screen.findByRole('button', { name: new RegExp(`^${label}`) });

describe('TeeTimePicker on a partner course', () => {
    it('greys the days the partner has no tee times on', async () => {
        renderWithIntl(<TeeTimePicker course={course} />);
        await time('8:50');
        expect(screen.getByRole('button', { name: '25 December 2026' })).toBeDisabled();
        expect(screen.getByRole('button', { name: '26 December 2026' })).toBeEnabled();
    });

    it('greys a time the party is too small for, and says the minimum', async () => {
        const user = userEvent.setup();
        renderWithIntl(<TeeTimePicker course={course} />);
        expect(await time('8:50')).toBeEnabled();
        await user.click(screen.getByRole('button', { name: '1' }));
        await waitFor(() => expect(api.fetchTeeTimes).toHaveBeenLastCalledWith('palm-ridge-golf-club', { date: '2026-12-24', players: 1, currency: 'MYR' }));
        const chip = await time('8:50');
        await waitFor(() => expect(chip).toBeDisabled());
        expect(within(chip).getByText('2 players minimum')).toBeInTheDocument();
    });

    it("names each time's holes when a day mixes them", async () => {
        answer([offer(), offer({ id: 'dm-102', localTime: '09:00', startsAt: '2026-12-24T01:00:00Z', partner: details({ holes: 9 }) })]);
        renderWithIntl(<TeeTimePicker course={course} />);
        expect(within(await time('8:50')).getByText('18 holes')).toBeInTheDocument();
        expect(within(await time('9:00')).getByText('9 holes')).toBeInTheDocument();
    });

    it('does not name the holes when every time has the same', async () => {
        renderWithIntl(<TeeTimePicker course={course} />);
        expect(within(await time('8:50')).queryByText(/holes/)).toBeNull();
    });

    it('quotes nothing, and sums up the picked time as the partner charges it', async () => {
        const user = userEvent.setup();
        renderWithIntl(<TeeTimePicker course={course} />);
        await time('8:50');
        expect(screen.getByText(/^Price per player as Deemples charges it/)).toBeInTheDocument();

        await user.click(await time('8:50'));
        expect(screen.getByText(/8:50 AM · 2 players · 18 holes$/)).toBeInTheDocument();
        expect(screen.getByText('Paid at the course: Caddy MYR 90.00 (shared by 2)')).toBeInTheDocument();
        expect(screen.getByText('Total for 2 players')).toBeInTheDocument();
        expect(screen.getByText('MYR 460.00')).toBeInTheDocument();
        expect(screen.getByText("You'll pick this time again on Deemples and pay there, in MYR.")).toBeInTheDocument();
        expect(screen.queryByText(/Deemples charges/)).toBeNull();
        expect(screen.queryByText(/only charged once the course confirms/)).toBeNull();
        expect(api.fetchTeeTimeQuote).not.toHaveBeenCalled();
    });

    it('says what the partner charges when the page shows another currency', async () => {
        useSearchStore.setState({ userCurrency: 'KRW' });
        answer([offer({ allInPerPlayer: 245000, currency: 'KRW', partner: details({ partyTotal: 490000 }) })]);
        const user = userEvent.setup();
        renderWithIntl(<TeeTimePicker course={course} />);
        await user.click(await time('8:50'));
        expect(screen.getByText('₩490,000')).toBeInTheDocument();
        expect(screen.getByText('Deemples charges MYR 460.00')).toBeInTheDocument();
        expect(screen.getByText("You'll pick this time again on Deemples and pay there, in MYR.")).toBeInTheDocument();
    });

    it("shows the partner's price groups and its note", async () => {
        answer([offer({ partner: details({ priceGroups: [{ label: 'Resident', perPlayer: 200 }, { label: 'Visitor', perPlayer: 230 }], note: 'Soft spikes only.' }) })]);
        const user = userEvent.setup();
        renderWithIntl(<TeeTimePicker course={course} />);
        await user.click(await time('8:50'));
        expect(screen.getByText('Per player: Resident MYR 200.00 · Visitor MYR 230.00')).toBeInTheDocument();
        expect(screen.getByText('Soft spikes only.')).toBeInTheDocument();
    });

    it("books on the partner's site, in a new tab, through our redirect page", async () => {
        const user = userEvent.setup();
        renderWithIntl(<TeeTimePicker course={course} />);
        await user.click(await time('8:50'));
        const book = screen.getByRole('link', { name: /^Book on Deemples/ });
        expect(book).toHaveAttribute('href', BOOK_HREF);
        expect(book).toHaveAttribute('target', '_blank');
        expect(book).toHaveAttribute('rel', 'sponsored noopener');
    });

    it("keeps the partner's tee time in the address", async () => {
        const user = userEvent.setup();
        renderWithIntl(<TeeTimePicker course={course} />);
        await user.click(await time('8:50'));
        await waitFor(() => expect(nav.replace).toHaveBeenLastCalledWith(
            '/golf/palm-ridge-golf-club?date=2026-12-24&players=2&time=dm-101', { scroll: false },
        ));
    });

    it("still offers the partner's site when its tee times do not load", async () => {
        api.fetchTeeTimes.mockRejectedValue(new Error('503'));
        renderWithIntl(<TeeTimePicker course={course} />);
        expect(await screen.findByText("Tee times didn't load.")).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
        expect(screen.getByRole('link', { name: /^Book on Deemples/ })).toHaveAttribute('href', BOOK_HREF);
    });
});
```

- [ ] **Step 2: Write the failing test `src/features/golf/__tests__/selection.test.ts`**

```ts
import { describe, expect, it } from 'vitest';
import { teeTimeSelection } from '@/features/golf/lib/selection';

const UUID = '0b7f3c52-6a1e-4c2b-9d7e-2f4a8c1e5b90';

describe('teeTimeSelection', () => {
    it('keeps a day, a party of one to four, and one of our tee times', () => {
        expect(teeTimeSelection({ date: '2026-12-24', players: '3', time: UUID })).toEqual({ date: '2026-12-24', players: 3, time: UUID });
    });

    it("keeps a partner's tee time", () => {
        expect(teeTimeSelection({ time: 'dm-205537' }).time).toBe('dm-205537');
    });

    it.each([
        ['a made-up id', 'abc'],
        ['a partner id with other characters', 'dm-1/2'],
        ['a partner id that is too long', `dm-${'1'.repeat(65)}`],
        ['an empty partner id', 'dm-'],
    ])('drops %s', (_, time) => {
        expect(teeTimeSelection({ time }).time).toBeUndefined();
    });

    it('drops a malformed day and a party it cannot price', () => {
        expect(teeTimeSelection({ date: '24-12-2026', players: '5' })).toEqual({});
    });
});
```

- [ ] **Step 3: Run both to see them fail**

Run: `pnpm vitest run src/features/golf/__tests__/tee-time-picker.partner.test.tsx src/features/golf/__tests__/selection.test.ts`
Expected: FAIL — no day is disabled, the quote is asked for, no Book link; `@/features/golf/lib/selection` cannot be resolved.

- [ ] **Step 4: Change `src/features/golf/components/tee-time-picker.tsx`**

Replace
```tsx
import { fetchTeeTimeQuote, fetchTeeTimes } from '@/features/golf/api/golf.api';
import { eachDay } from '@/features/golf/lib/calendar';
import { clockTime, money } from '@/features/golf/lib/format';
```
with
```tsx
import { fetchTeeTimeQuote, fetchTeeTimes } from '@/features/golf/api/golf.api';
import { BookOnPartner, PartnerOfferSummary } from '@/features/golf/components/partner-booking';
import { eachDay } from '@/features/golf/lib/calendar';
import { clockTime, money } from '@/features/golf/lib/format';
import { fits, isOpenDay, minPlayers, mixedHoles } from '@/features/golf/lib/partner';
```

Replace
```tsx
 * and time live in the address, so a link can be shared and a visitor sent to sign in comes back to
 * the same choice.
 */
```
with
```tsx
 * and time live in the address, so a link can be shared and a visitor sent to sign in comes back to
 * the same choice.
 *
 * A partner's course (api-v2 CONTEXT.md, "Partner Course"; spec 2026-12-23-golf-deemples-partner
 * §7.4) is booked and paid on the partner's site: its closed days are greyed, and so is a time the
 * party is under the minimum for; nothing is quoted, since the price came with the tee time; and the
 * band sums up what the partner charges and sends the golfer there to pick the time again.
 */
```

Replace
```tsx
    const currency = useUserCurrency();

    const [players, setPlayers] = useState(initial.players ?? 2);
```
with
```tsx
    const currency = useUserCurrency();
    const partner = course.partner ?? null;
    const isPartner = partner !== null;

    const [players, setPlayers] = useState(initial.players ?? 2);
```

Replace
```tsx
    // What the day strip spans. Kept across reloads of the times, so it does not blink away while they load.
    const [range, setRange] = useState<{ first: string; last: string } | null>(null);
```
with
```tsx
    // What the day strip spans, and which of its days a partner has tee times on (null: any). Kept
    // across reloads of the times, so it does not blink away while they load.
    const [range, setRange] = useState<{ first: string; last: string; open: string[] | null } | null>(null);
```

Replace
```tsx
                setRange({ first: day.firstDate, last: day.lastDate });
                // A picked time that is no longer listed (taken, or another day), or too small for
                // this party, is let go.
                setPicked((id) => {
                    const offer = id ? day.teeTimes.find((tt) => tt.id === id) : undefined;
                    return offer && offer.spotsLeft >= players ? id : undefined;
                });
```
with
```tsx
                setRange({ first: day.firstDate, last: day.lastDate, open: day.openDates ?? null });
                // A picked time that is no longer listed (taken, or another day), or that this party
                // no longer fits (too few spots, or under a partner's minimum), is let go.
                setPicked((id) => {
                    const offer = id ? day.teeTimes.find((tt) => tt.id === id) : undefined;
                    return offer && fits(offer, players) ? id : undefined;
                });
```

Replace
```tsx
    // The exact total for the time picked, from the figures checkout will charge.
    useEffect(() => {
        if (!picked) { setQuote({ status: 'none' }); return; }
        let cancelled = false;
        setQuote({ status: 'loading' });
        fetchTeeTimeQuote(picked, { players, currency })
            .then((q) => { if (!cancelled) setQuote({ status: 'ready', quote: q }); })
            .catch(() => { if (!cancelled) setQuote({ status: 'gone' }); });
        return () => { cancelled = true; };
    }, [picked, players, currency]);
```
with
```tsx
    // The exact total for the time picked, from the figures checkout will charge. A partner's tee
    // time is not ours to quote: its price came with it.
    useEffect(() => {
        if (!picked || isPartner) { setQuote({ status: 'none' }); return; }
        let cancelled = false;
        setQuote({ status: 'loading' });
        fetchTeeTimeQuote(picked, { players, currency })
            .then((q) => { if (!cancelled) setQuote({ status: 'ready', quote: q }); })
            .catch(() => { if (!cancelled) setQuote({ status: 'gone' }); });
        return () => { cancelled = true; };
    }, [picked, players, currency, isPartner]);
```

Replace
```tsx
    const pickedOffer = day?.teeTimes.find((tt) => tt.id === picked);
    const hasTimes = !!day && day.teeTimes.length > 0;
```
with
```tsx
    const pickedOffer = day?.teeTimes.find((tt) => tt.id === picked);
    const hasTimes = !!day && day.teeTimes.length > 0;
    // A partner's day with 9- and 18-hole tee times names each one's holes.
    const showHoles = !!day && mixedHoles(day.teeTimes);
    // A partner's price is in the offer's currency, the visitor's when it could be restated; what the
    // partner will charge is in the course's.
    const partnerDetails = pickedOffer?.partner ?? null;
    const shownCurrency = pickedOffer?.currency ?? partnerDetails?.local.currency ?? null;
```

Replace
```tsx
                        {days.map((d) => {
                            const chosen = d === shownDate;
                            return (
                                <button
                                    key={d}
                                    data-key={d}
                                    type="button"
                                    aria-pressed={chosen}
                                    aria-label={formats.full.format(utcDate(d))}
                                    onClick={() => { setDate(d); setPicked(undefined); }}
                                    className={cn(
                                        'flex w-16 shrink-0 cursor-pointer snap-start flex-col items-center rounded-xl border py-2 transition-colors',
                                        chosen ? CHOSEN : IDLE,
                                    )}
                                >
```
with
```tsx
                        {days.map((d) => {
                            const chosen = d === shownDate;
                            // A day a partner has no tee times on stays in the row, so the dates run on, but cannot be picked.
                            const closed = !isOpenDay(range?.open, d);
                            return (
                                <button
                                    key={d}
                                    data-key={d}
                                    type="button"
                                    aria-pressed={chosen}
                                    aria-label={formats.full.format(utcDate(d))}
                                    disabled={closed}
                                    onClick={() => { setDate(d); setPicked(undefined); }}
                                    className={cn(
                                        'flex w-16 shrink-0 cursor-pointer snap-start flex-col items-center rounded-xl border py-2 transition-colors',
                                        'disabled:cursor-not-allowed disabled:opacity-40',
                                        chosen ? CHOSEN : IDLE,
                                    )}
                                >
```

Replace
```tsx
                    {pickedOffer && shownDate ? (
                        <>
                            <p className="text-sm font-medium text-slate-900 dark:text-slate-50">
                                {t('teeTimes.summary', {
                                    date:  formats.short.format(utcDate(shownDate)),
                                    time:  clockTime(pickedOffer.localTime, locale),
                                    count: players,
                                })}
                            </p>
                            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">{t('teeTimes.chargedAfter')}</p>
                        </>
                    ) : !picked && (
                        <>
                            <p className="text-sm text-slate-600 dark:text-slate-300">{t('teeTimes.pickHint')}</p>
                            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">{t('teeTimes.priceNote', { count: players })}</p>
                        </>
                    )}
```
with
```tsx
                    {pickedOffer && shownDate ? (
                        <>
                            <p className="text-sm font-medium text-slate-900 dark:text-slate-50">
                                {t('teeTimes.summary', {
                                    date:  formats.short.format(utcDate(shownDate)),
                                    time:  clockTime(pickedOffer.localTime, locale),
                                    count: players,
                                })}
                                {partnerDetails?.holes != null && ` · ${t('holes', { holes: partnerDetails.holes })}`}
                            </p>
                            {partnerDetails && shownCurrency ? (
                                <PartnerOfferSummary details={partnerDetails} currency={shownCurrency} />
                            ) : (
                                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">{t('teeTimes.chargedAfter')}</p>
                            )}
                        </>
                    ) : !picked && (
                        <>
                            <p className="text-sm text-slate-600 dark:text-slate-300">{t('teeTimes.pickHint')}</p>
                            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                                {partner
                                    ? t('teeTimes.partner.priceNote', { partner: partner.name })
                                    : t('teeTimes.priceNote', { count: players })}
                            </p>
                        </>
                    )}
```

Replace
```tsx
                        <p>{t('teeTimes.loadError')}</p>
                        <button type="button" onClick={() => setAttempt((a) => a + 1)} className="cursor-pointer font-semibold underline">{t('retry')}</button>
```
with
```tsx
                        <p>{t('teeTimes.loadError')}</p>
                        <button type="button" onClick={() => setAttempt((a) => a + 1)} className="cursor-pointer font-semibold underline">{t('retry')}</button>
                        {/* The partner's own site may answer when its tee times do not reach us. */}
                        {partner && <div className="pt-2"><BookOnPartner partner={partner} city={course.city} date={shownDate} /></div>}
```

Replace
```tsx
                            const chosen = offer.id === picked;
                            // Too few spots for this party, or no price to charge: shown, not bookable.
                            const unavailable = offer.spotsLeft < players || offer.allInPerPlayer == null;
```
with
```tsx
                            const chosen = offer.id === picked;
                            const under = players < minPlayers(offer);
                            // Too few spots for this party, under a partner's minimum, or no price to charge: shown, not bookable.
                            const unavailable = !fits(offer, players) || offer.allInPerPlayer == null;
                            const quiet = chosen ? 'opacity-90' : 'text-slate-500 dark:text-slate-400';
```

Replace
```tsx
                                    <span className="text-sm font-semibold">{clockTime(offer.localTime, locale)}</span>
                                    <span className={cn('text-[11px]', chosen ? 'opacity-90' : 'text-slate-500 dark:text-slate-400')}>
                                        {t('teeTimes.spotsLeft', { count: offer.spotsLeft })}
                                    </span>
```
with
```tsx
                                    <span className="text-sm font-semibold">{clockTime(offer.localTime, locale)}</span>
                                    {showHoles && offer.partner?.holes != null && (
                                        <span className={cn('text-[11px]', quiet)}>{t('holes', { holes: offer.partner.holes })}</span>
                                    )}
                                    <span className={cn('text-[11px]', quiet)}>
                                        {under
                                            ? t('teeTimes.partner.minPlayers', { count: minPlayers(offer) })
                                            : t('teeTimes.spotsLeft', { count: offer.spotsLeft })}
                                    </span>
```

Replace
```tsx
            {hasTimes && picked && (
```
with
```tsx
            {hasTimes && picked && !partner && (
```

Replace
```tsx
                    )}
                </div>
            )}
        </section>
```
with
```tsx
                    )}
                </div>
            )}

            {hasTimes && partner && partnerDetails && shownCurrency && (
                <div className="mt-3 flex flex-wrap items-center justify-end gap-x-4 gap-y-2 border-t border-slate-100 pt-4 dark:border-white/10">
                    <p className="text-right">
                        <span className="block text-[11px] text-slate-500 dark:text-slate-400">{t('teeTimes.partner.total', { count: players })}</span>
                        <span className="text-xl font-bold text-slate-900 dark:text-slate-50">{money(partnerDetails.partyTotal, shownCurrency, locale)}</span>
                        {shownCurrency !== partnerDetails.local.currency && (
                            <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                                {t('teeTimes.partner.charges', {
                                    partner: partner.name,
                                    amount:  money(partnerDetails.local.partyTotal, partnerDetails.local.currency, locale),
                                })}
                            </span>
                        )}
                    </p>
                    <BookOnPartner partner={partner} city={course.city} date={shownDate} className="w-full sm:w-auto" />
                    <p className="w-full text-right text-[11px] text-slate-500 dark:text-slate-400">
                        {t('teeTimes.partner.repick', { partner: partner.name, currency: partnerDetails.local.currency })}
                    </p>
                </div>
            )}
        </section>
```

- [ ] **Step 5: Write `src/features/golf/lib/selection.ts`** (the course page's address rule, moved out of the page so it can be tested; a Next.js page file may export only what Next.js knows)

```ts
type Query = Record<string, string | string[] | undefined>;

const one = (v: string | string[] | undefined) => (typeof v === 'string' ? v.trim() : undefined);

/** Our tee times' ids are UUIDs; a partner's are `dm-` and the partner's own id (api-v2 golfTeeTimes.service). */
const TEE_TIME_ID = /^(?:[0-9a-f-]{36}|dm-[A-Za-z0-9_-]{1,64})$/i;

/**
 * The tee time picked, read from the course page's address so the picker opens on it: a shared link,
 * or a visitor coming back from signing in. Only shapes are checked here; api-v2 decides the rest.
 */
export function teeTimeSelection(query: Query): { date?: string; players?: number; time?: string } {
    const date = one(query.date);
    const players = Number(one(query.players));
    const time = one(query.time);
    return {
        date:    date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : undefined,
        players: Number.isInteger(players) && players >= 1 && players <= 4 ? players : undefined,
        time:    time && TEE_TIME_ID.test(time) ? time : undefined,
    };
}
```

- [ ] **Step 6: Use it in `src/app/[locale]/golf/[slug]/page.tsx`**

Replace
```tsx
import { GolfCourseView } from '@/features/golf/components/golf-course-view';
```
with
```tsx
import { GolfCourseView } from '@/features/golf/components/golf-course-view';
import { teeTimeSelection } from '@/features/golf/lib/selection';
```

Replace
```tsx
type Query = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (typeof v === 'string' ? v.trim() : undefined);

/**
 * The tee time picked, read from the address on the server so the picker opens on it: a shared link,
 * or a visitor coming back from signing in. Only shapes are checked here; api-v2 decides the rest.
 */
function selection(query: Query) {
    const date = one(query.date);
    const players = Number(one(query.players));
    const time = one(query.time);
    return {
        date:    date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : undefined,
        players: Number.isInteger(players) && players >= 1 && players <= 4 ? players : undefined,
        time:    time && /^[0-9a-f-]{36}$/i.test(time) ? time : undefined,
    };
}
```
with
```tsx
type Query = Record<string, string | string[] | undefined>;
```

Replace
```tsx
    return <GolfCourseView slug={slug} initial={selection(query)} />;
```
with
```tsx
    return <GolfCourseView slug={slug} initial={teeTimeSelection(query)} />;
```

- [ ] **Step 7: Run the new tests, the old picker and page tests, and the type check**

Run: `pnpm vitest run src/features/golf/__tests__/tee-time-picker.partner.test.tsx src/features/golf/__tests__/selection.test.ts src/features/golf/__tests__/tee-time-picker.test.tsx src/features/golf/__tests__/golf-course-view.test.tsx`
Expected: all passed — the existing picker test unchanged (our courses: no closed days, the quote, Book to our checkout).

Run: `pnpm type-check`
Expected: no errors.

- [ ] **Step 8: Commit**

```powershell
git add src/features/golf/components/tee-time-picker.tsx src/features/golf/lib/selection.ts "src/app/[locale]/golf/[slug]/page.tsx" src/features/golf/__tests__/tee-time-picker.partner.test.tsx src/features/golf/__tests__/selection.test.ts
git commit -m "feat(golf): the tee-time picker on a partner course — closed days, minimum party, Book on the partner's site" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

## Task 20: app-v2 docs

**Files:**
- Modify: `CONTEXT.md`

- [ ] **Step 1: "## On Sale" — the partner exception**

Replace
```
_Avoid_: deciding it per brand. Both brands sell the same catalogue; this is about readiness, not audience.
```
with
```
_Avoid_: deciding it per brand. Both brands sell the same catalogue; this is about readiness, not audience.
The one exception is a partner's golf courses (Deemples): api-v2 shows them on CheapestGo only (api-v2
ADR-0007), so AirangGo's golf is our own courses alone. They go on sale with the rest of golf: the same
switch hides ours and theirs.
```

- [ ] **Step 2: Commit**

```powershell
git add CONTEXT.md
git commit -m "docs(golf): On Sale — partner courses are CheapestGo's, and share golf's switch" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

## Task 21: Check it all, by test and by hand

- [ ] **Step 1: The whole app-v2 suite, the type check, lint**

Run: `pnpm test`
Expected: all tests pass, apart from any failure recorded as pre-existing in Task 0.

Run: `pnpm type-check`
Expected: no errors.

Run: `pnpm lint`
Expected: no errors in the files this work touched.

- [ ] **Step 2: Is the deployed API's golf list compressed?** (spec §15: partner courses add about 200 KB of JSON)

Open the deployed v2 site's `/golf` page, find the request to `…/golf/courses` in the browser's network panel (or Playwright's network requests), and copy its full address. Then:

```powershell
curl.exe -s -D - -o NUL -H "Accept-Encoding: gzip, br" "<that address>"
```
Expected: a `content-encoding: gzip` (or `br`, `zstd`) line. If there is one, nothing in front of api-v2 needs changing: note it in the report and go to Step 4.

- [ ] **Step 3: Only if Step 2 showed no `content-encoding` — compress the golf list in api-v2** (in `cheapestgo-api-v2-nearby`, branch `feat/golf-deemples`; its Dockerfile installs with `npm ci`, so npm keeps the lock file)

```powershell
npm install compression
npm install -D @types/compression
```

Add to `src/__tests__/golf.routes.test.ts`, in `describe('storefront', …)`:
```ts
    it('compresses the course list for a browser that takes gzip', async () => {
        const courses = Array.from({ length: 50 }, (_, i) => ({ ...COURSE, id: `id-${i}`, slug: `course-${i}` }));
        svc.listPublished.mockResolvedValue({ courses, countries: [] });
        const res = await fetch(`${base}/golf/courses`, { headers: { 'accept-encoding': 'gzip' } });
        expect(res.headers.get('content-encoding')).toBe('gzip');
        expect(((await res.json()) as { data: { courses: unknown[] } }).data.courses).toHaveLength(50);
    });
```
Run `npx vitest run src/__tests__/golf.routes.test.ts`: the new test FAILS (no `content-encoding`).

In `src/routes/golf.route.ts`, add `import compression from 'compression';` after `import { Router } from 'express';`, and replace
```ts
router.get('/courses',                 golf.list);
```
with
```ts
// Partner courses make the list some 200 KB of JSON, and nothing in front of api-v2 compresses it (app-v2 spec §15).
router.get('/courses',                 compression(), golf.list);
```
Run `npx vitest run src/__tests__/golf.routes.test.ts`: all passed. Then:
```powershell
git add package.json package-lock.json src/routes/golf.route.ts src/__tests__/golf.routes.test.ts
git commit -m "perf(golf): compress the course list" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

- [ ] **Step 4: Manual QA with the made-up partner**

In api-v2's `.env`, set `GOLF_PARTNER=mock` and `DEEMPLES_SITE_URL=https://stunning-sunrise-8159mdcnvhkf.vapor-farm-a1.com` (the sandbox site, so Book lands somewhere safe). To see which golf settings are there without printing a value:
```powershell
Select-String -Path .env -Pattern '^(GOLF_PARTNER|DEEMPLES_[A-Z_]+)=' | ForEach-Object { $_.Line -replace '=.*', '=…' }
```
Start api-v2 (`npm run dev`) and app-v2 with `NEXT_PUBLIC_SHOW_GOLF=true` (app-v2 on :3002; if Turbopack serves stale pages, start a clean server on its own `NEXT_DIST_DIR`). Check, at 360 px wide and at desktop width, in light and in dark:
- `/golf` lists the four made-up courses with ours, sorted by name; the country filter offers Malaysia and Thailand; Swing Lab shows "Indoor golf" and no holes; each partner card says "Tee times from Deemples".
- Palm Ridge: Mondays greyed; with 1 player every time is greyed with "2 players minimum"; pick a time with 2 players: the summary, "Paid at the course: Caddy …", "Total for 2 players", the repick line; with 3 players the total adds the 100 surcharge.
- River Hills: price groups shown; the header currency set to KRW shows "Deemples charges THB …".
- Lotus Bay: the error state with Try again and Book on Deemples.
- Book on Deemples opens a new tab on `/go/deemples`, which goes on to the sandbox site's page with `utm_source=cheapestgo&utm_medium=referral&utm_content=course_page`.
- The same pages in `/ko`, `/ja` and `/zh`: no key names showing, nothing cut off.

- [ ] **Step 5: Manual QA against Deemples' sandbox**

Set `GOLF_PARTNER=deemples`, `DEEMPLES_API_URL` and `DEEMPLES_SITE_URL` to the sandbox address, and `DEEMPLES_ORIGIN=v2.cheapestgo.com` (the keys are already in `.env`; never print them). Restart api-v2. Check:
- The list shows Deemples' sandbox courses; api-v2's log has `[golf-partner] courses refreshed` and any `dropped` lines with their reasons.
- An indoor venue; a course with a 2-player minimum; one with pay-at-course extras; an odd party at a course with a surcharge.
- Book opens the matching sandbox course page with our tags.
- **Never open a real deemples.com page with our tags.**

- [ ] **Step 6: Builds, switches and failures**
- An AirangGo build (`BRAND_NAME=AirangGo` for api-v2, `NEXT_PUBLIC_BRAND_NAME=AirangGo` for app-v2): our courses only, and one `ADR-0007` warning in api-v2's log.
- `NEXT_PUBLIC_SHOW_GOLF` unset: golf is hidden, partner courses with it.
- With a copy of the list saved, restart api-v2 with `DEEMPLES_API_URL=https://127.0.0.1:9`: the list still shows partner courses (from Redis); a partner course page offers every day, and its band shows Try again and Book on Deemples.
- Delete the copy (`redis-cli DEL golf:partner:deemples:courses:v1`) and restart: our courses only.
- Put api-v2's `.env` golf settings back as they were.

- [ ] **Step 7: Report.** Say what passed, what failed with its output, the compression finding, and the open questions for Deemples (spec §13). `feat/golf-deemples` in app-v2 starts from `feat/airport-lounges`, so it merges after it. Ask before pushing either branch.
