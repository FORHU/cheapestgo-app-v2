# Golf is Deemples-only Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Golfers can no longer book golf on our site. Our own courses and booking stay in the code but are not shown. The golf search asks only for the course and sends a Deemples course's golfer straight to Deemples. Deemples course pages show tee times without picking, plus one Book on Deemples button.

**Architecture:**
- **One switch.** `ownGolfVisible()` (`NEXT_PUBLIC_SHOW_OWN_GOLF`, hidden unless `true`, in every environment) gates our own golf at its few entry points:
  - the course list and course reads in `golf.api.ts`;
  - the three golf pages;
  - Trips' Golf tab.
- **AirangGo.** `golfVisible()` turns golf off on AirangGo while our own golf is hidden.
- **Two components change:**
  - the golf search sentence: course only, GO goes to `/go/deemples` with placement `golf_search`;
  - the tee-time picker's partner branch: display-only times, an always-shown Book button.
- **api-v2 does not change.**

**Tech Stack:** Next 15 (app router), next-intl, React 18.3, vitest + Testing Library, pnpm.

**Spec:** `docs/superpowers/specs/2026-12-29-golf-deemples-only-design.md` (commit 7ba03c5).

**Where:** worktree `c:\Users\USER\Documents\GitHub\cheapestgo-app-v2-golf-deemples`, branch `feat/golf-deemples`. Run every command from that folder.
- Bash `cd` does not persist between calls, so start each command with `cd "c:/Users/USER/Documents/GitHub/cheapestgo-app-v2-golf-deemples" &&`.
- Strip colour codes from vitest output with `sed 's/\x1b\[[0-9;]*m//g'`.
- Commit path-limited, and end each message with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Never commit `tsconfig.json` (Next dev rewrites it).
- Do not push.

**One deviation from the spec (§5):**
- **What:** the note under Book on Deemples does not name a currency.
- **Why:** a course's `currency` is the visitor's display currency when api-v2 could convert the price, not Deemples'. With no time picked there is no other source.
- **Change:** Task 10 updates the spec line.

---

## File map

| File | Change |
|---|---|
| `src/shared/lib/features.ts` | + `ownGolfVisible()`; `golfVisible()` false on AirangGo while ours is hidden |
| `src/shared/lib/__tests__/features.test.ts` | tests for both |
| `src/features/golf/lib/partner.ts` | + `courseShown(course)`, `partnerCatalogue(catalogue, country?)` |
| `src/features/golf/__tests__/partner.test.ts` | tests for both |
| `src/features/golf/api/golf.api.ts` | `fetchGolfCatalogue` and `fetchGolfCourse` leave our own courses out |
| `src/features/golf/__tests__/golf.api.test.ts` | tests |
| `src/__tests__/checkout-flight-page.test.tsx` | the after-stay fixture becomes a Deemples course |
| `src/app/[locale]/golf/[slug]/page.tsx` | our own course → not found |
| `src/app/[locale]/golf/[slug]/book/page.tsx` | not found unless `ownGolfVisible()` |
| `src/app/[locale]/golf/bookings/[reference]/page.tsx` | not found unless `ownGolfVisible()` |
| `src/features/golf/__tests__/golf-pages.test.tsx` | new: the three pages |
| `src/features/trips/components/trips-list.tsx` | Golf tab and golf bookings only with `ownGolfVisible()` |
| `src/features/trips/components/__tests__/trips-golf.test.tsx` | new |
| `src/features/referrals/lib/partners.ts` | + placement `golf_search`, + `partnerRedirectPath` |
| `src/features/referrals/__tests__/partners.test.ts`, `deemples.test.ts` | tests |
| `src/locales/{en,ko,ja,zh}.json`, `src/locales/NEEDS_NATIVE_REVIEW.md` | new `bookNote`, shorter `priceNote`; later the retired strings go |
| `src/features/golf/components/tee-time-picker.tsx` | partner branch: times shown, not picked; Book always shown |
| `src/features/golf/components/partner-booking.tsx` | − `PartnerOfferSummary` |
| `src/features/golf/__tests__/tee-time-picker.partner.test.tsx`, `partner-booking.test.tsx` | rewritten / trimmed |
| `src/features/golf/components/golf-sentence.tsx` | course only; GO → Deemples or our page |
| `src/features/golf/__tests__/golf-sentence.test.tsx` | rewritten |
| `src/locales/__tests__/landing-journey-keys.test.ts` | the retired prose keys leave its list |
| `Dockerfile`, `.github/workflows/deploy-dev.yml`, `.env.example` | the new build setting |
| `docs/adr/0010-golf-is-deemples-only.md`, `CONTEXT.md`, the two specs | records |

---

### Task 1: The switches

**Files:**
- Modify: `src/shared/lib/features.ts`
- Test: `src/shared/lib/__tests__/features.test.ts`

- [ ] **Step 1: Write the failing tests.** Add at the end of `src/shared/lib/__tests__/features.test.ts`, and add `ownGolfVisible` to its import from `'../features'`:

```ts
/**
 * Our own golf courses and booking: kept in the code, shown nowhere unless a deployment asks (spec
 * 2026-12-29-golf-deemples-only §2). Unlike the rest, local development and tests hide it too: our
 * golf offers are Deemples', and our own booking was seen in local development.
 */
describe('whether our own golf is shown', () => {
    const OWN = process.env.NEXT_PUBLIC_SHOW_OWN_GOLF;
    const BRAND = process.env.NEXT_PUBLIC_BRAND_NAME;
    const own = (nodeEnv: string, shown?: string) => {
        (process.env as Record<string, string | undefined>).NODE_ENV = nodeEnv;
        (process.env as Record<string, string | undefined>).NEXT_PUBLIC_SHOW_OWN_GOLF = shown;
    };
    afterEach(() => {
        (process.env as Record<string, string | undefined>).NEXT_PUBLIC_SHOW_OWN_GOLF = OWN;
        (process.env as Record<string, string | undefined>).NEXT_PUBLIC_BRAND_NAME = BRAND;
    });

    it('is hidden everywhere that says nothing, local development and tests included', () => {
        for (const nodeEnv of ['production', 'development', 'test']) {
            own(nodeEnv, undefined);
            expect(ownGolfVisible()).toBe(false);
        }
    });

    it('is shown only where a deployment says true', () => {
        own('production', 'true');
        expect(ownGolfVisible()).toBe(true);
        own('development', 'false');
        expect(ownGolfVisible()).toBe(false);
        own('development', 'yes');
        expect(ownGolfVisible()).toBe(false);
    });

    it("hides golf on AirangGo while ours is hidden: Deemples' courses are CheapestGo's only", () => {
        own('production', undefined);
        (process.env as Record<string, string | undefined>).NEXT_PUBLIC_SHOW_GOLF = 'true';
        (process.env as Record<string, string | undefined>).NEXT_PUBLIC_BRAND_NAME = 'AirangGo';
        expect(golfVisible()).toBe(false);
        // Its old name too.
        (process.env as Record<string, string | undefined>).NEXT_PUBLIC_BRAND_NAME = 'GeomeeGo';
        expect(golfVisible()).toBe(false);
        // CheapestGo keeps it.
        (process.env as Record<string, string | undefined>).NEXT_PUBLIC_BRAND_NAME = 'CheapestGo';
        expect(golfVisible()).toBe(true);
    });

    it('lets AirangGo sell golf again once our own is shown', () => {
        own('production', 'true');
        (process.env as Record<string, string | undefined>).NEXT_PUBLIC_SHOW_GOLF = 'true';
        (process.env as Record<string, string | undefined>).NEXT_PUBLIC_BRAND_NAME = 'AirangGo';
        expect(golfVisible()).toBe(true);
    });
});
```

The file's top-level `afterEach` already restores `NODE_ENV` and `NEXT_PUBLIC_SHOW_GOLF`.

- [ ] **Step 2: Run them and watch them fail.**

Run: `pnpm vitest run src/shared/lib/__tests__/features.test.ts 2>&1 | sed 's/\x1b\[[0-9;]*m//g' | grep -E "×|✓|Tests "`
Expected: FAIL, `ownGolfVisible` is not a function (and the AirangGo test fails).

- [ ] **Step 3: Implement.** In `src/shared/lib/features.ts`:

1. Add the import at the top of the file:

```ts
import { canonicalBrandName } from '@/shared/lib/brand';
```

2. Add as the first line of `golfVisible()`'s body:

```ts
    // Golf is sold through Deemples only, and Deemples' courses are CheapestGo's (api-v2 ADR-0007):
    // with our own courses hidden, AirangGo has none to sell (ADR-0010).
    if (!ownGolfVisible() && canonicalBrandName(process.env.NEXT_PUBLIC_BRAND_NAME) === 'AirangGo') return false;
```

3. Add after `golfVisible()`:

```ts
/**
 * Our own golf courses and booking: built, kept, and not shown (ADR-0010). Golf is sold through
 * Deemples, whose golfers book and pay on Deemples' site, so our own courses, our booking form and
 * booking pages, and Trips' Golf tab are left out wherever this is false. Nothing is deleted:
 * a deployment that sets `NEXT_PUBLIC_SHOW_OWN_GOLF=true` has them all back.
 *
 * Hidden unless `true` **in every environment**, local development and tests included, unlike the
 * switches around it: our own booking is not meant to be seen anywhere, and it was seen locally.
 */
export function ownGolfVisible(): boolean {
    return process.env.NEXT_PUBLIC_SHOW_OWN_GOLF === 'true';
}
```

`brand.ts` imports nothing, so there is no import cycle.

- [ ] **Step 4: Run the tests and watch them pass.**

Run: `pnpm vitest run src/shared/lib/__tests__/features.test.ts 2>&1 | sed 's/\x1b\[[0-9;]*m//g' | grep -E "×|Tests "`
Expected: every test passes.

- [ ] **Step 5: Commit.**

```bash
git add src/shared/lib/features.ts src/shared/lib/__tests__/features.test.ts
git commit -m "feat(golf): a switch for our own golf, hidden unless a deployment shows it" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 2: The course list and course reads leave our own courses out

**Files:**
- Modify: `src/features/golf/lib/partner.ts`, `src/features/golf/api/golf.api.ts`, `src/__tests__/checkout-flight-page.test.tsx`
- Test: `src/features/golf/__tests__/partner.test.ts`, `src/features/golf/__tests__/golf.api.test.ts`

- [ ] **Step 1: Write the failing helper tests.** In `src/features/golf/__tests__/partner.test.ts`:
- add `courseShown, partnerCatalogue` to the import from `'@/features/golf/lib/partner'`;
- add `afterEach, vi` to the vitest import;
- add `GolfCourse` to the types import;
- append:

```ts
const listed = (slug: string, country: string, partner: boolean): GolfCourse => ({
    id: slug, slug, name: slug, country, city: '', address: null, description: '', holes: 18, par: null, greenFeeFrom: null,
    currency: 'USD', imageUrls: [], amenities: [], status: 'published', createdAt: '', updatedAt: '', timezone: 'Asia/Manila',
    bookingWindowDays: 30, freeCancelHours: 0, scheduleCount: 0, bookable: true,
    partner: partner ? { id: 'deemples', name: 'Deemples', bookUrl: `https://deemples.com/my/course/${slug}` } : null,
});

describe('courseShown', () => {
    afterEach(() => vi.unstubAllEnvs());

    it("shows a partner's course, and one of ours only while ours are shown", () => {
        expect(courseShown(listed('palm', 'Malaysia', true))).toBe(true);
        expect(courseShown(listed('wack', 'Philippines', false))).toBe(false);
        vi.stubEnv('NEXT_PUBLIC_SHOW_OWN_GOLF', 'true');
        expect(courseShown(listed('wack', 'Philippines', false))).toBe(true);
    });
});

describe('partnerCatalogue', () => {
    const catalogue = {
        courses: [listed('wack', 'Philippines', false), listed('palm', 'Malaysia', true), listed('banyan', 'Thailand', true)],
        countries: ['Malaysia', 'Philippines', 'Thailand'],
    };

    it("keeps the partner's courses, and only their countries", () => {
        expect(partnerCatalogue(catalogue)).toEqual({
            courses: [catalogue.courses[1], catalogue.courses[2]], countries: ['Malaysia', 'Thailand'],
        });
    });

    it('narrows to a country, keeping every country to choose from', () => {
        expect(partnerCatalogue(catalogue, 'Thailand')).toEqual({ courses: [catalogue.courses[2]], countries: ['Malaysia', 'Thailand'] });
        expect(partnerCatalogue(catalogue, 'Philippines')).toEqual({ courses: [], countries: ['Malaysia', 'Thailand'] });
    });
});
```

- [ ] **Step 2: Write the failing API tests.** In `src/features/golf/__tests__/golf.api.test.ts`:

1. Change the import line to `import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';`.
2. In `'escapes the slug and passes the currency'`, change the mock data to a partner course:

```ts
        http.get.mockResolvedValue({ success: true, data: { slug: 'a b', partner: { id: 'deemples', name: 'Deemples', bookUrl: 'https://deemples.com/my/course/a-b' } } });
```

3. Append:

```ts
/** Golf is Deemples' only: our own courses are kept and left out (spec 2026-12-29-golf-deemples-only §3). */
describe('the storefront without our own courses', () => {
    const ours = { slug: 'wack-wack', country: 'Philippines', partner: null };
    const theirs = { slug: 'palm-ridge', country: 'Malaysia', partner: { id: 'deemples', name: 'Deemples', bookUrl: 'https://deemples.com/my/course/palm-ridge' } };
    const banyan = { ...theirs, slug: 'banyan', country: 'Thailand' };
    afterEach(() => vi.unstubAllEnvs());

    it("lists the partner's courses and their countries, asking api-v2 for them all and narrowing here", async () => {
        http.get.mockResolvedValue({ success: true, data: { courses: [ours, theirs, banyan], countries: ['Malaysia', 'Philippines', 'Thailand'] } });
        expect(await fetchGolfCatalogue({ country: 'Thailand', currency: 'KRW' })).toEqual({ courses: [banyan], countries: ['Malaysia', 'Thailand'] });
        expect(http.get).toHaveBeenCalledWith('/golf/courses?currency=KRW');
    });

    it('lists every course, and lets api-v2 narrow, once our own are shown', async () => {
        vi.stubEnv('NEXT_PUBLIC_SHOW_OWN_GOLF', 'true');
        http.get.mockResolvedValue({ success: true, data: { courses: [ours], countries: ['Philippines'] } });
        expect(await fetchGolfCatalogue({ country: 'Philippines' })).toEqual({ courses: [ours], countries: ['Philippines'] });
        expect(http.get).toHaveBeenCalledWith('/golf/courses?country=Philippines');
    });

    it('answers one of our own courses as not found, as the course view reads it', async () => {
        http.get.mockResolvedValue({ success: true, data: ours });
        await expect(fetchGolfCourse('wack-wack')).rejects.toMatchObject({ status: 404 });
        http.get.mockResolvedValue({ success: true, data: theirs });
        await expect(fetchGolfCourse('palm-ridge')).resolves.toEqual(theirs);
        vi.stubEnv('NEXT_PUBLIC_SHOW_OWN_GOLF', 'true');
        http.get.mockResolvedValue({ success: true, data: ours });
        await expect(fetchGolfCourse('wack-wack')).resolves.toEqual(ours);
    });
});
```

- [ ] **Step 3: Run both files and watch the new tests fail.**

Run: `pnpm vitest run src/features/golf/__tests__/partner.test.ts src/features/golf/__tests__/golf.api.test.ts 2>&1 | sed 's/\x1b\[[0-9;]*m//g' | grep -E "×|Tests "`
Expected:
- the `courseShown` and `partnerCatalogue` tests fail (not functions);
- the three storefront tests fail;
- `'escapes the slug…'` passes.

- [ ] **Step 4: Implement the helpers.** In `src/features/golf/lib/partner.ts`:

1. Change the imports to:

```ts
import { ownGolfVisible } from '@/shared/lib/features';
import { addDays } from '@/features/golf/lib/calendar';
import type { GolfCatalogue, GolfCourse, TeeTimeOffer } from '@/features/golf/types';
```

2. Append:

```ts
/**
 * Whether a customer may see a course: a partner's always; one of ours only while our own golf is
 * shown (`ownGolfVisible`, ADR-0010). Golf is sold through Deemples, so ours are kept and left out.
 */
export const courseShown = (course: Pick<GolfCourse, 'partner'>): boolean =>
    course.partner != null || ownGolfVisible();

/**
 * The storefront's catalogue without our own courses: the partner's, narrowed to `country` when one
 * is asked, and every country the partner's courses are in. api-v2's countries include ours, so the
 * whole catalogue comes in and is narrowed here.
 */
export function partnerCatalogue(catalogue: GolfCatalogue, country?: string): GolfCatalogue {
    const theirs = catalogue.courses.filter((c) => c.partner != null);
    return {
        courses:   country ? theirs.filter((c) => c.country === country) : theirs,
        countries: [...new Set(theirs.map((c) => c.country))].sort((a, b) => a.localeCompare(b)),
    };
}
```

- [ ] **Step 5: Implement the reads.** In `src/features/golf/api/golf.api.ts`:

1. Add the imports:

```ts
import { ownGolfVisible } from '@/shared/lib/features';
import { courseShown, partnerCatalogue } from '@/features/golf/lib/partner';
```

2. Replace `fetchGolfCatalogue` and `fetchGolfCourse` with:

```ts
/**
 * The storefront's list: published courses, and the countries it can be narrowed to. While our own
 * golf is hidden (ADR-0010) it is the partner's courses alone, with their countries; api-v2's
 * countries include ours, so the whole list is asked for and narrowed here.
 */
export async function fetchGolfCatalogue(opts: { country?: string; currency?: string } = {}): Promise<GolfCatalogue> {
    if (ownGolfVisible()) return (await http.get<Envelope<GolfCatalogue>>(`/golf/courses${query(opts)}`)).data;
    const all = (await http.get<Envelope<GolfCatalogue>>(`/golf/courses${query({ currency: opts.currency })}`)).data;
    return partnerCatalogue(all, opts.country);
}

/**
 * One published course. Rejects with `status: 404` for a slug a customer may not see, which includes
 * one of our own courses while ours are hidden (ADR-0010).
 */
export async function fetchGolfCourse(slug: string, currency?: string): Promise<GolfCourse> {
    const course = (await http.get<Envelope<GolfCourse>>(`/golf/courses/${encodeURIComponent(slug)}${query({ currency })}`)).data;
    if (!courseShown(course)) throw Object.assign(new Error('Golf course not found'), { status: 404 });
    return course;
}
```

- [ ] **Step 6: Make the after-stay fixture a Deemples course.** In `src/__tests__/checkout-flight-page.test.tsx`, in the `tokyoHills` object of the test `'offers a hotel and a tee time where a round trip lands…'`, change the line `scheduleCount: 1, bookable: true,` to:

```ts
            scheduleCount: 1, bookable: true,
            // Golf is Deemples' only (ADR-0010): the suggestion after a stay is one of its courses.
            partner: { id: 'deemples', name: 'Deemples', bookUrl: 'https://deemples.com/my/course/tokyo-hills' },
```

- [ ] **Step 7: Run the tests and watch them pass.**

Run: `pnpm vitest run src/features/golf/__tests__/partner.test.ts src/features/golf/__tests__/golf.api.test.ts src/__tests__/checkout-flight-page.test.tsx src/features/checkout 2>&1 | sed 's/\x1b\[[0-9;]*m//g' | grep -E "×|Test Files|Tests "`
Expected: all pass.

- [ ] **Step 8: Commit.**

```bash
git add src/features/golf/lib/partner.ts src/features/golf/api/golf.api.ts src/features/golf/__tests__/partner.test.ts src/features/golf/__tests__/golf.api.test.ts src/__tests__/checkout-flight-page.test.tsx
git commit -m "feat(golf): list and open only the partner's courses while ours are hidden" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: The golf pages

**Files:**
- Modify: `src/app/[locale]/golf/[slug]/page.tsx`, `src/app/[locale]/golf/[slug]/book/page.tsx`, `src/app/[locale]/golf/bookings/[reference]/page.tsx`
- Create test: `src/features/golf/__tests__/golf-pages.test.tsx`

- [ ] **Step 1: Write the failing tests.** Create `src/features/golf/__tests__/golf-pages.test.tsx`:

```tsx
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The golf pages while our own golf is kept and not shown (ADR-0010): one of our own courses, our
 * booking form and a booking's page answer as pages that are not there; a partner's course opens.
 */

vi.mock('react', async (importOriginal) => ({
    ...(await importOriginal<typeof import('react')>()),
    // React 18.3 has no `cache` outside Next's own build; the course page only memoises with it.
    cache: <T,>(fn: T) => fn,
}));
vi.mock('next/navigation', () => ({ notFound: () => { throw new Error('NEXT_NOT_FOUND'); } }));
vi.mock('next-intl/server', () => ({
    getTranslations: async () => (key: string, values?: { name?: string }) => (values?.name ? `${values.name} — golf` : key),
}));
vi.mock('@/shared/lib/seo', () => ({ hreflangAlternates: async () => ({}) }));
vi.mock('@/features/golf/components/golf-course-view', () => ({ GolfCourseView: () => null }));
vi.mock('@/features/golf/components/golf-book-view', () => ({ GolfBookView: () => null }));
vi.mock('@/features/golf/components/golf-booking-view', () => ({ GolfBookingView: () => null }));

import GolfCoursePage, { generateMetadata } from '@/app/[locale]/golf/[slug]/page';
import GolfBookPage from '@/app/[locale]/golf/[slug]/book/page';
import GolfBookingPage from '@/app/[locale]/golf/bookings/[reference]/page';

const OURS = { slug: 'wack-wack', name: 'Wack Wack', partner: null };
const THEIRS = { slug: 'palm-ridge', name: 'Palm Ridge', partner: { id: 'deemples', name: 'Deemples', bookUrl: 'https://deemples.com/my/course/palm-ridge' } };

const answer = (course: object) =>
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ data: course }), { status: 200 })));
const coursePage = (slug: string) => GolfCoursePage({ params: Promise.resolve({ slug }), searchParams: Promise.resolve({}) });
const bookPage = () => GolfBookPage({
    params: Promise.resolve({ slug: 'wack-wack' }),
    searchParams: Promise.resolve({ teeTime: '00000000-0000-4000-8000-000000000000', players: '2' }),
});
const bookingPage = () => GolfBookingPage({ params: Promise.resolve({ reference: 'GLF-ABC123' }) });

beforeEach(() => vi.stubEnv('NEXT_PUBLIC_API_URL', 'http://api.test'));
afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
});

describe('the golf pages while our own golf is hidden', () => {
    it("answers one of our own courses' page as not there, and names no course in its title", async () => {
        answer(OURS);
        await expect(coursePage('wack-wack')).rejects.toThrow('NEXT_NOT_FOUND');
        expect((await generateMetadata({ params: Promise.resolve({ slug: 'wack-wack' }) })).title).toBe('metaTitle');
    });

    it("opens a partner's course page", async () => {
        answer(THEIRS);
        await expect(coursePage('palm-ridge')).resolves.toBeTruthy();
    });

    it("answers our booking form and a booking's page as not there", async () => {
        await expect(bookPage()).rejects.toThrow('NEXT_NOT_FOUND');
        await expect(bookingPage()).rejects.toThrow('NEXT_NOT_FOUND');
    });
});

describe('the golf pages once our own golf is shown', () => {
    beforeEach(() => vi.stubEnv('NEXT_PUBLIC_SHOW_OWN_GOLF', 'true'));

    it('opens one of our own courses, our booking form and a booking page', async () => {
        answer(OURS);
        await expect(coursePage('wack-wack')).resolves.toBeTruthy();
        await expect(bookPage()).resolves.toBeTruthy();
        await expect(bookingPage()).resolves.toBeTruthy();
    });
});
```

- [ ] **Step 2: Run them and watch them fail.**

Run: `pnpm vitest run src/features/golf/__tests__/golf-pages.test.tsx 2>&1 | sed 's/\x1b\[[0-9;]*m//g' | grep -E "×|✓|Tests |Error"`
Expected:
- these fail: our course page resolves instead of throwing, the title names the course, and the book and booking pages resolve;
- the partner page and every "shown" test pass.

- [ ] **Step 3: The course page.** In `src/app/[locale]/golf/[slug]/page.tsx`:

1. Add the import:

```ts
import { courseShown } from '@/features/golf/lib/partner';
```

2. In `lookUp`, replace the line `return body.data?.slug === slug ? body.data : null;` with:

```ts
        if (body.data?.slug !== slug) return null;
        // One of our own courses while ours are kept and not shown (ADR-0010) is as missing as one never published.
        return courseShown(body.data) ? body.data : 'missing';
```

- [ ] **Step 4: The booking form.** In `src/app/[locale]/golf/[slug]/book/page.tsx`:

1. Add the import:

```ts
import { ownGolfVisible } from '@/shared/lib/features';
```

2. Make the first line of `GolfBookPage`'s body:

```ts
    // Our own booking is kept and not shown (ADR-0010): golf is booked on Deemples' site.
    if (!ownGolfVisible()) notFound();
```

- [ ] **Step 5: A booking's page.** In `src/app/[locale]/golf/bookings/[reference]/page.tsx`:

1. Add the imports:

```ts
import { notFound } from 'next/navigation';
import { ownGolfVisible } from '@/shared/lib/features';
```

2. Make the first line of `GolfBookingPage`'s body:

```ts
    // Our own booking is kept and not shown (ADR-0010).
    if (!ownGolfVisible()) notFound();
```

- [ ] **Step 6: Run the tests and watch them pass.**

Run: `pnpm vitest run src/features/golf/__tests__/golf-pages.test.tsx 2>&1 | sed 's/\x1b\[[0-9;]*m//g' | grep -E "×|Tests "`
Expected: 4 passed.

- [ ] **Step 7: Commit.**

```bash
git add "src/app/[locale]/golf/[slug]/page.tsx" "src/app/[locale]/golf/[slug]/book/page.tsx" "src/app/[locale]/golf/bookings/[reference]/page.tsx" src/features/golf/__tests__/golf-pages.test.tsx
git commit -m "feat(golf): our own course pages and booking pages are not there while ours are hidden" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4: Trips without a Golf tab

**Files:**
- Modify: `src/features/trips/components/trips-list.tsx`
- Create test: `src/features/trips/components/__tests__/trips-golf.test.tsx`

- [ ] **Step 1: Write the failing test.** Create `src/features/trips/components/__tests__/trips-golf.test.tsx`:

```tsx
/**
 * My Bookings while our own golf is kept and not shown (ADR-0010): no Golf tab, and our golf
 * bookings are not asked for. Once ours are shown, both are back.
 */
import React from 'react';
import { render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextIntlClientProvider } from 'next-intl';
import en from '@/locales/en.json';

const get = vi.fn();
vi.mock('@/shared/lib/http', () => ({
    http: { get: (...a: unknown[]) => get(...a), post: vi.fn() },
}));
const router = { push: vi.fn(), back: vi.fn(), replace: vi.fn() };
vi.mock('@/i18n/navigation', () => ({
    Link: ({ href, children, ...rest }: { href: string; children: React.ReactNode } & Record<string, unknown>) => (
        <a href={href} {...rest}>{children}</a>
    ),
    useRouter: () => router,
}));

import { TripsList } from '../trips-list';

const wrap = () =>
    render(<NextIntlClientProvider locale="en" messages={en as never}><TripsList /></NextIntlClientProvider>);
const tabs = () => within(screen.getByRole('group', { name: 'My Bookings' })).getAllByRole('button').map((b) => b.textContent ?? '');
const askedForGolf = () => get.mock.calls.some(([path]) => String(path).startsWith('/golf/'));

beforeEach(() => {
    vi.clearAllMocks();
    get.mockImplementation(async () => ({ success: true, data: [] }));
});
afterEach(() => vi.unstubAllEnvs());

describe('My Bookings and golf', () => {
    it('has no Golf tab, and asks for no golf bookings, while our own golf is hidden', async () => {
        wrap();
        await screen.findByRole('group', { name: 'My Bookings' });
        expect(tabs().some((t) => t.startsWith('Golf'))).toBe(false);
        expect(askedForGolf()).toBe(false);
    });

    it('has both once our own golf is shown', async () => {
        vi.stubEnv('NEXT_PUBLIC_SHOW_OWN_GOLF', 'true');
        wrap();
        await screen.findByRole('group', { name: 'My Bookings' });
        expect(tabs().some((t) => t.startsWith('Golf'))).toBe(true);
        expect(askedForGolf()).toBe(true);
    });
});
```

- [ ] **Step 2: Run it and watch the first test fail.**

Run: `pnpm vitest run src/features/trips/components/__tests__/trips-golf.test.tsx 2>&1 | sed 's/\x1b\[[0-9;]*m//g' | grep -E "×|✓|Tests "`
Expected: the "hidden" test fails, because a Golf tab exists and `/golf/bookings` was asked for. The "shown" test passes.

- [ ] **Step 3: Implement.** In `src/features/trips/components/trips-list.tsx`:

1. Add the import:

```ts
import { ownGolfVisible } from '@/shared/lib/features';
```

2. In the effect, replace the line `fetchMyGolfBookings().then(g => { if (current) setGolf(g); }).catch(() => { if (current) setGolf([]); });` with:

```ts
        // Only while our own golf is shown (ADR-0010): golf is booked on Deemples' site otherwise.
        if (ownGolfVisible()) fetchMyGolfBookings().then(g => { if (current) setGolf(g); }).catch(() => { if (current) setGolf([]); });
```

3. Just before `return (` in the component that renders the tabs (the one holding `const counts`), add:

```ts
    // Golf has a tab only while our own golf is shown (ADR-0010).
    const tabs = ownGolfVisible() ? TABS : TABS.filter(tab => tab.id !== 'golf');
```

4. Replace `{TABS.map(tab => {` with `{tabs.map(tab => {`.

- [ ] **Step 4: Run the Trips tests and watch them pass.**

Run: `pnpm vitest run src/features/trips 2>&1 | sed 's/\x1b\[[0-9;]*m//g' | grep -E "×|Test Files|Tests "`
Expected: all pass.

- [ ] **Step 5: Commit.**

```bash
git add src/features/trips/components/trips-list.tsx src/features/trips/components/__tests__/trips-golf.test.tsx
git commit -m "feat(golf): My Bookings has no Golf tab while our own golf is hidden" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 5: The golf search's placement, and a redirect path for the app's router

**Files:**
- Modify: `src/features/referrals/lib/partners.ts`
- Test: `src/features/referrals/__tests__/partners.test.ts`, `src/features/referrals/__tests__/deemples.test.ts`

- [ ] **Step 1: Write the failing tests.**

In `src/features/referrals/__tests__/partners.test.ts`, add `partnerRedirectPath` to the import, then append:

```ts
describe('the golf search as a placement', () => {
    it('is one', () => {
        expect(isReferralPlacement('golf_search')).toBe(true);
    });

    it("is carried on our redirect page's path for the app's own router, which adds the locale itself", () => {
        const course = 'https://deemples.com/my/course/palm-ridge';
        expect(partnerRedirectPath('deemples', course, 'golf_search'))
            .toBe(`/go/deemples?to=${encodeURIComponent(course)}&from=golf_search`);
        expect(partnerRedirectPath('deemples', course)).toBe(`/go/deemples?to=${encodeURIComponent(course)}`);
    });
});
```

In `src/features/referrals/__tests__/deemples.test.ts`, append inside the file's top-level `describe` (before its closing `});`):

```ts
    it("credits the golf search by Deemples' utm_content", () => {
        expect(new URL(withDeemplesTags(COURSE, 'golf_search')).searchParams.get('utm_content')).toBe('golf_search');
    });
```

- [ ] **Step 2: Run them and watch them fail.**

Run: `pnpm vitest run src/features/referrals/__tests__/partners.test.ts src/features/referrals/__tests__/deemples.test.ts 2>&1 | sed 's/\x1b\[[0-9;]*m//g' | grep -E "×|Tests "`
Expected: FAIL: `partnerRedirectPath` is not a function, `isReferralPlacement('golf_search')` is false, and the deemples test fails type-wise only. Vitest doesn't type-check, so it may pass already; that is fine.

- [ ] **Step 3: Implement.** In `src/features/referrals/lib/partners.ts`:

1. Change the placements line to:

```ts
export const REFERRAL_PLACEMENTS = ['map_menu', 'list_section', 'course_page', 'golf_search'] as const;
```

2. Replace `partnerRedirectHref` with:

```ts
const redirectQuery = (deepLink: string, placement?: ReferralPlacement): string => {
    const query = new URLSearchParams({ to: deepLink });
    if (placement) query.set('from', placement);
    return query.toString();
};

/**
 * Our "Taking you to …" page for a partner's link, in the page's language, with where on our pages
 * it was clicked when that is said.
 */
export function partnerRedirectHref(
    partner: ReferralPartnerId, deepLink: string, locale: Locale, placement?: ReferralPlacement,
): string {
    return `${getPathname({ href: `/go/${partner}`, locale })}?${redirectQuery(deepLink, placement)}`;
}

/** The same page for the app's own router (`useRouter` from `@/i18n/navigation`), which adds the locale itself. */
export function partnerRedirectPath(partner: ReferralPartnerId, deepLink: string, placement?: ReferralPlacement): string {
    return `/go/${partner}?${redirectQuery(deepLink, placement)}`;
}
```

- [ ] **Step 4: Run the referral tests and watch them pass.**

Run: `pnpm vitest run src/features/referrals 2>&1 | sed 's/\x1b\[[0-9;]*m//g' | grep -E "×|Test Files|Tests "`
Expected: all pass.

- [ ] **Step 5: Commit.**

```bash
git add src/features/referrals/lib/partners.ts src/features/referrals/__tests__/partners.test.ts src/features/referrals/__tests__/deemples.test.ts
git commit -m "feat(referrals): the golf search as a placement, and our redirect page's path for the app's router" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 6: The strings for Book on Deemples

**Files:**
- Modify: `src/locales/en.json`, `ko.json`, `ja.json`, `zh.json`, `src/locales/NEEDS_NATIVE_REVIEW.md`

- [ ] **Step 1: Write the locale editing script.** Save it as `C:\Users\USER\AppData\Local\Temp\claude\s\607563105810\scratchpad\edit-locales.mjs`. It refuses a file it cannot write back byte for byte.

```js
// node edit-locales.mjs <edits.json>, run from the app-v2 worktree. <edits.json>: { "<lang>": { "set": { "a.b.c": "text" }, "delete": ["a.b.d"] } }
import fs from 'node:fs';

const edits = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
for (const [lang, { set = {}, delete: remove = [] }] of Object.entries(edits)) {
    const file = `src/locales/${lang}.json`;
    const raw = fs.readFileSync(file, 'utf8');
    const eol = raw.includes('\r\n') ? '\r\n' : '\n';
    const write = (data) => JSON.stringify(data, null, 4).replace(/\n/g, eol) + eol;
    const data = JSON.parse(raw);
    if (write(data) !== raw) throw new Error(`${file} would not round-trip; edit it by hand`);
    for (const path of remove) {
        const keys = path.split('.');
        const parent = keys.slice(0, -1).reduce((node, k) => node[k], data);
        if (!(keys.at(-1) in parent)) throw new Error(`${file}: no ${path}`);
        delete parent[keys.at(-1)];
    }
    for (const [path, text] of Object.entries(set)) {
        const keys = path.split('.');
        const parent = keys.slice(0, -1).reduce((node, k) => node[k], data);
        parent[keys.at(-1)] = text;
    }
    fs.writeFileSync(file, write(data));
    console.log(`${file}: set ${Object.keys(set).length}, deleted ${remove.length}`);
}
```

- [ ] **Step 2: Write and apply the edits.** Save as `C:\Users\USER\AppData\Local\Temp\claude\s\607563105810\scratchpad\locales-book-note.json`:

```json
{
    "en": { "set": {
        "golf.teeTimes.partner.priceNote": "Price per player as {partner} charges it, required extras included. An odd-sized party may pay a little more.",
        "golf.teeTimes.partner.bookNote": "You'll pick your tee time and pay on {partner}."
    } },
    "ko": { "set": {
        "golf.teeTimes.partner.priceNote": "{partner}에서 받는 1인당 요금이며 필수 추가 요금이 포함되어 있습니다. 홀수 인원은 요금이 조금 더 붙을 수 있습니다.",
        "golf.teeTimes.partner.bookNote": "티타임 선택과 결제는 {partner}에서 진행됩니다."
    } },
    "ja": { "set": {
        "golf.teeTimes.partner.priceNote": "{partner}が請求する1名あたりの料金です（必須の追加料金込み）。奇数の人数では少し高くなる場合があります。",
        "golf.teeTimes.partner.bookNote": "ティータイムの選択とお支払いは{partner}で行います。"
    } },
    "zh": { "set": {
        "golf.teeTimes.partner.priceNote": "按 {partner} 的收费计算的每人价格，已含必选附加费用。单数人数可能会稍贵一些。",
        "golf.teeTimes.partner.bookNote": "您将在 {partner} 选择开球时间并付款。"
    } }
}
```

Run: `node "C:/Users/USER/AppData/Local/Temp/claude/s/607563105810/scratchpad/edit-locales.mjs" "C:/Users/USER/AppData/Local/Temp/claude/s/607563105810/scratchpad/locales-book-note.json"`
Expected: four lines, `set 2, deleted 0`. Then `git diff --stat src/locales` shows only the four JSON files with small changes.

- [ ] **Step 3: The review list.** In `src/locales/NEEDS_NATIVE_REVIEW.md`:

1. Replace the whole row that starts with `` | `golf.teeTimes.partner.priceNote` `` with:

```
| `golf.teeTimes.partner.priceNote` | Price per player as {partner} charges it, required extras included. An odd-sized party may pay a little more. | {partner}에서 받는 1인당 요금이며 필수 추가 요금이 포함되어 있습니다. 홀수 인원은 요금이 조금 더 붙을 수 있습니다. | {partner}が請求する1名あたりの料金です（必須の追加料金込み）。奇数の人数では少し高くなる場合があります。 | 按 {partner} 的收费计算的每人价格，已含必选附加费用。单数人数可能会稍贵一些。 |
```

2. Add after the row that starts with `` | `golf.teeTimes.partner.newTab` ``:

```
| `golf.teeTimes.partner.bookNote` | You'll pick your tee time and pay on {partner}. | 티타임 선택과 결제는 {partner}에서 진행됩니다. | ティータイムの選択とお支払いは{partner}で行います。 | 您将在 {partner} 选择开球时间并付款。 |
```

- [ ] **Step 4: Run the locale tests.**

Run: `pnpm vitest run src/features/golf/__tests__/golf-locales.test.ts src/locales 2>&1 | sed 's/\x1b\[[0-9;]*m//g' | grep -E "×|Test Files|Tests "`
Expected: all pass.

- [ ] **Step 5: Commit.**

```bash
git add src/locales/en.json src/locales/ko.json src/locales/ja.json src/locales/zh.json src/locales/NEEDS_NATIVE_REVIEW.md
git commit -m "feat(golf): say where the golfer picks the time, under Book on Deemples" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 7: The course page of a partner course: times shown, not picked

**Files:**
- Modify: `src/features/golf/components/tee-time-picker.tsx`, `src/features/golf/components/partner-booking.tsx`
- Test: `src/features/golf/__tests__/tee-time-picker.partner.test.tsx` (rewrite), `src/features/golf/__tests__/partner-booking.test.tsx` (trim)

- [ ] **Step 1: Rewrite the partner picker tests.** Replace the whole of `src/features/golf/__tests__/tee-time-picker.partner.test.tsx` with:

```tsx
import React from 'react';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderWithIntl } from '@/shared/testing/renderWithIntl';
import { useSearchStore } from '@/shared/stores/search.store';
import en from '@/locales/en.json';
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
 * The booking band on a partner's course (spec 2026-12-29-golf-deemples-only §5): its days and its
 * tee times with their prices, shown and not picked, since the golfer books and pays on the partner's
 * site and picks the time there; and one Book on Deemples, always there, through our redirect page.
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

/** A tee time's box, by its clock time. */
const slot = async (time: RegExp) => (await screen.findByText(time)).closest('[data-key]') as HTMLElement;
const book = () => screen.getAllByRole('link', { name: /^Book on Deemples/ });

describe('TeeTimePicker on a partner course', () => {
    it('greys the days the partner has no tee times on', async () => {
        renderWithIntl(<TeeTimePicker course={course} />);
        await slot(/^8:50/);
        expect(screen.getByRole('button', { name: '25 December 2026' })).toBeDisabled();
        expect(screen.getByRole('button', { name: '26 December 2026' })).toBeEnabled();
    });

    it('shows the times with their prices, and lets none be picked', async () => {
        renderWithIntl(<TeeTimePicker course={course} />);
        expect(within(await slot(/^8:50/)).getByText('MYR 230.00')).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: /^8:50/ })).toBeNull();
        expect(screen.queryByText(en.golf.teeTimes.pickHint)).toBeNull();
        expect(screen.getByText(/^Price per player as Deemples charges it/)).toBeInTheDocument();
        expect(screen.queryByText(/Total for/)).toBeNull();
        expect(api.fetchTeeTimeQuote).not.toHaveBeenCalled();
    });

    it('marks a time the party is too small for, and says the minimum', async () => {
        const user = userEvent.setup();
        renderWithIntl(<TeeTimePicker course={course} />);
        expect(await slot(/^8:50/)).not.toHaveAttribute('aria-disabled');
        await user.click(screen.getByRole('button', { name: '1' }));
        await waitFor(() => expect(api.fetchTeeTimes).toHaveBeenLastCalledWith('palm-ridge-golf-club', { date: '2026-12-24', players: 1, currency: 'MYR' }));
        await waitFor(() => expect(screen.getByText(/^8:50/).closest('[data-key]')).toHaveAttribute('aria-disabled', 'true'));
        expect(within(await slot(/^8:50/)).getByText('2 players minimum')).toBeInTheDocument();
    });

    it("names each time's holes when a day mixes them", async () => {
        answer([offer(), offer({ id: 'dm-102', localTime: '09:00', startsAt: '2026-12-24T01:00:00Z', partner: details({ holes: 9 }) })]);
        renderWithIntl(<TeeTimePicker course={course} />);
        expect(within(await slot(/^8:50/)).getByText('18 holes')).toBeInTheDocument();
        expect(within(await slot(/^9:00/)).getByText('9 holes')).toBeInTheDocument();
    });

    it('does not name the holes when every time has the same', async () => {
        renderWithIntl(<TeeTimePicker course={course} />);
        expect(within(await slot(/^8:50/)).queryByText(/holes/)).toBeNull();
    });

    it("offers the partner's site before any time is picked, in a new tab, through our redirect page", async () => {
        renderWithIntl(<TeeTimePicker course={course} />);
        await slot(/^8:50/);
        expect(book()).toHaveLength(1);
        expect(book()[0]).toHaveAttribute('href', BOOK_HREF);
        expect(book()[0]).toHaveAttribute('target', '_blank');
        expect(book()[0]).toHaveAttribute('rel', 'sponsored noopener');
        expect(screen.getByText("You'll pick your tee time and pay on Deemples.")).toBeInTheDocument();
    });

    it('keeps the day and the party in the address, and no time, even from a link that had one', async () => {
        const user = userEvent.setup();
        renderWithIntl(<TeeTimePicker course={course} initial={{ date: '2026-12-24', players: 2, time: 'dm-101' }} />);
        await slot(/^8:50/);
        await waitFor(() => expect(nav.replace).toHaveBeenLastCalledWith('/golf/palm-ridge-golf-club?date=2026-12-24&players=2', { scroll: false }));
        await user.click(screen.getByRole('button', { name: '3' }));
        await waitFor(() => expect(nav.replace).toHaveBeenLastCalledWith('/golf/palm-ridge-golf-club?date=2026-12-24&players=3', { scroll: false }));
    });

    it("offers the partner's site on a day without tee times", async () => {
        answer([]);
        renderWithIntl(<TeeTimePicker course={course} />);
        expect(await screen.findByText(en.golf.teeTimes.none)).toBeInTheDocument();
        expect(book()[0]).toHaveAttribute('href', BOOK_HREF);
    });

    it("still offers the partner's site, once, when its tee times do not load", async () => {
        api.fetchTeeTimes.mockRejectedValue(new Error('503'));
        renderWithIntl(<TeeTimePicker course={course} />);
        expect(await screen.findByText("Tee times didn't load.")).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
        expect(book()).toHaveLength(1);
        expect(book()[0]).toHaveAttribute('href', BOOK_HREF);
    });

    it('offers every day of its window when nothing came back, to try another', async () => {
        vi.useFakeTimers({ toFake: ['Date'] });
        vi.setSystemTime(new Date('2026-12-24T02:00:00Z'));
        try {
            api.fetchTeeTimes.mockRejectedValue(new Error('503'));
            const user = userEvent.setup();
            renderWithIntl(<TeeTimePicker course={{ ...course, bookingWindowDays: 3 }} />);
            await screen.findByText("Tee times didn't load.");
            expect(screen.getByRole('button', { name: '24 December 2026' })).toBeEnabled();
            expect(screen.getByRole('button', { name: '26 December 2026' })).toBeEnabled();
            expect(screen.queryByRole('button', { name: '27 December 2026' })).toBeNull();

            await user.click(screen.getByRole('button', { name: '26 December 2026' }));
            await waitFor(() => expect(api.fetchTeeTimes).toHaveBeenLastCalledWith('palm-ridge-golf-club', { date: '2026-12-26', players: 2, currency: 'MYR' }));
        } finally {
            vi.useRealTimers();
        }
    });
});
```

- [ ] **Step 2: Trim the partner booking tests.** In `src/features/golf/__tests__/partner-booking.test.tsx`:
- delete the whole `describe('PartnerOfferSummary', …)` block;
- change the import to `import { BookOnPartner } from '@/features/golf/components/partner-booking';`;
- delete the now-unused `import type { PartnerOfferDetails } …` line and any `details` helper used only by the deleted block;
- change the file's comment line to `/** "Book on Deemples ↗". */`.

- [ ] **Step 3: Run the partner picker tests and watch them fail.**

Run: `pnpm vitest run src/features/golf/__tests__/tee-time-picker.partner.test.tsx 2>&1 | sed 's/\x1b\[[0-9;]*m//g' | grep -E "×|✓|Tests "`
Expected: FAIL. The new tests fail: times are still buttons, there is no Book link before picking, there is no `bookNote`, and the error state shows two Book links. "greys the days" and "offers every day of its window" still pass.

- [ ] **Step 4: Implement in `src/features/golf/components/tee-time-picker.tsx`.**

1. Change the partner-booking import to:

```ts
import { BookOnPartner } from '@/features/golf/components/partner-booking';
```

2. After the `IDLE` constant, add:

```ts
/** A partner's tee time: shown, not picked (spec 2026-12-29-golf-deemples-only §5), so no hover. */
const STILL = 'border-slate-200 text-slate-800 dark:border-white/10 dark:text-slate-100';
```

3. Replace the last paragraph of the `TeeTimePicker` doc comment (the one starting `A partner's course (api-v2 CONTEXT.md, "Partner Course"; spec 2026-12-23…`) with:

```ts
 * A partner's course (api-v2 CONTEXT.md, "Partner Course"; spec 2026-12-29-golf-deemples-only §5) is
 * booked and paid on the partner's site, where the golfer picks the time: here its days and tee times
 * are shown, closed days and times under the party's minimum greyed, and nothing is picked or quoted.
 * One "Book on {partner}" is always under them, whatever the day holds or if it did not load.
```

4. Replace `const [picked, setPicked] = useState<string | undefined>(initial.time);` with:

```ts
    // A partner's tee time is not picked here, so a link's `time` means nothing on its course.
    const [picked, setPicked] = useState<string | undefined>(isPartner ? undefined : initial.time);
```

5. Delete these three statements and their two comment lines:

```ts
    // A partner's price is in the offer's currency, the visitor's when it could be restated; what the
    // partner will charge is in the course's.
    const partnerDetails = pickedOffer?.partner ?? null;
    const shownCurrency = pickedOffer?.currency ?? partnerDetails?.local.currency ?? null;
```

6. In the intro block:
   - replace the line `{partnerDetails?.holes != null && \` · ${t('holes', { holes: partnerDetails.holes })}\`}` with nothing (delete it);
   - replace

```tsx
                            {partnerDetails && shownCurrency ? (
                                <PartnerOfferSummary details={partnerDetails} currency={shownCurrency} />
                            ) : (
                                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">{t('teeTimes.chargedAfter')}</p>
                            )}
```

   with

```tsx
                            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">{t('teeTimes.chargedAfter')}</p>
```

   - and replace

```tsx
                            <p className="text-sm text-slate-600 dark:text-slate-300">{t('teeTimes.pickHint')}</p>
```

   with

```tsx
                            {!partner && <p className="text-sm text-slate-600 dark:text-slate-300">{t('teeTimes.pickHint')}</p>}
```

7. In the error block, delete these two lines (the band's own Book button, step 9, covers this state):

```tsx
                        {/* The partner's own site may answer when its tee times do not reach us. */}
                        {partner && <div className="pt-2"><BookOnPartner partner={partner} city={course.city} date={shownDate} /></div>}
```

8. Replace the whole `{day.teeTimes.map((offer) => { … })}` callback inside the times' `SideScroller` with:

```tsx
                        {day.teeTimes.map((offer) => {
                            const chosen = offer.id === picked;
                            const under = players < minPlayers(offer);
                            // Too few spots for this party, under a partner's minimum, or no price to charge: shown, not bookable.
                            const unavailable = !fits(offer, players) || offer.allInPerPlayer == null;
                            const quiet = chosen ? 'opacity-90' : 'text-slate-500 dark:text-slate-400';
                            const box = 'flex w-28 shrink-0 snap-start flex-col items-start rounded-xl border px-3 py-2 text-left';
                            const body = (
                                <>
                                    <span className="text-sm font-semibold">{clockTime(offer.localTime, locale)}</span>
                                    {showHoles && offer.partner?.holes != null && (
                                        <span className={cn('text-[11px]', quiet)}>{t('holes', { holes: offer.partner.holes })}</span>
                                    )}
                                    <span className={cn('text-[11px]', quiet)}>
                                        {under
                                            ? t('teeTimes.partner.minPlayers', { count: minPlayers(offer) })
                                            : t('teeTimes.spotsLeft', { count: offer.spotsLeft })}
                                    </span>
                                    <span className="mt-0.5 text-xs font-medium">{price(offer)}</span>
                                </>
                            );
                            // A partner's time is booked on its site: shown here, never picked.
                            if (partner) {
                                return (
                                    <div
                                        key={offer.id}
                                        data-key={offer.id}
                                        aria-disabled={unavailable || undefined}
                                        className={cn(box, STILL, unavailable && 'opacity-40')}
                                    >{body}</div>
                                );
                            }
                            return (
                                <button
                                    key={offer.id}
                                    data-key={offer.id}
                                    type="button"
                                    aria-pressed={chosen}
                                    disabled={unavailable}
                                    onClick={() => setPicked(chosen ? undefined : offer.id)}
                                    className={cn(box, 'cursor-pointer transition-colors disabled:cursor-not-allowed disabled:opacity-40', chosen ? CHOSEN : IDLE)}
                                >{body}</button>
                            );
                        })}
```

9. Replace the whole last block, `{hasTimes && partner && partnerDetails && shownCurrency && ( … )}`, with:

```tsx
            {partner && (
                <div className="mt-3 flex flex-wrap items-center justify-end gap-x-4 gap-y-2 border-t border-slate-100 pt-4 dark:border-white/10">
                    <BookOnPartner partner={partner} city={course.city} date={shownDate} className="w-full sm:w-auto" />
                    <p className="w-full text-right text-[11px] text-slate-500 dark:text-slate-400">
                        {t('teeTimes.partner.bookNote', { partner: partner.name })}
                    </p>
                </div>
            )}
```

10. Delete the `TeeTimeQuote`-unrelated leftovers the compiler now names as unused, if any. `money` and `pickedOffer` are still used by our own courses' branch.

- [ ] **Step 5: Remove `PartnerOfferSummary`.** In `src/features/golf/components/partner-booking.tsx`:
- delete the `MUTED` constant and the whole `PartnerOfferSummary` function with its doc comment;
- change the imports to drop `money` and `PartnerOfferDetails`, so they read:

```ts
import { ArrowUpRight } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import type { Locale } from '@/i18n/routing';
import { cn } from '@/shared/lib/cn';
import { trackReferralLinkClicked } from '@/features/referrals/lib/analytics';
import { partnerRedirectHref } from '@/features/referrals/lib/partners';
import type { CoursePartner } from '@/features/golf/types';
```

- [ ] **Step 6: Run the golf tests, type-check and lint.**

Run: `pnpm vitest run src/features/golf 2>&1 | sed 's/\x1b\[[0-9;]*m//g' | grep -E "×|Test Files|Tests "`
Expected: all pass, including the unchanged own-course picker tests in `tee-time-picker.test.tsx`.

Run: `pnpm type-check 2>&1 | tail -5; npx eslint src/features/golf`
Expected: no errors.

- [ ] **Step 7: Commit.**

```bash
git add src/features/golf/components/tee-time-picker.tsx src/features/golf/components/partner-booking.tsx src/features/golf/__tests__/tee-time-picker.partner.test.tsx src/features/golf/__tests__/partner-booking.test.tsx
git commit -m "feat(golf): a partner course's tee times are shown, not picked, with Book on Deemples always there" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 8: The golf search asks only for the course

**Files:**
- Modify: `src/features/golf/components/golf-sentence.tsx`
- Test: `src/features/golf/__tests__/golf-sentence.test.tsx` (rewrite)

- [ ] **Step 1: Rewrite the tests.** Replace the whole of `src/features/golf/__tests__/golf-sentence.test.tsx` with:

```tsx
import React from 'react';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithIntl, withIntl } from '@/shared/testing/renderWithIntl';
import { formatCurrency } from '@/shared/lib/format';
import en from '@/locales/en.json';
import { useSearchStore } from '@/shared/stores/search.store';
import type { GolfCourse } from '@/features/golf/types';

const push = vi.hoisted(() => vi.fn());
vi.mock('@/i18n/navigation', () => ({
    Link: ({ children, href, ...rest }: { children: React.ReactNode; href: string }) => <a href={href} {...rest}>{children}</a>,
    useRouter: () => ({ push }),
    getPathname: ({ href }: { href: string }) => href,
}));
const api = vi.hoisted(() => ({ fetchGolfCatalogue: vi.fn() }));
vi.mock('@/features/golf/api/golf.api', () => api);

import { GolfSentence } from '@/features/golf/components/golf-sentence';
import { GOLF_FACE, lastGolfSearch } from '@/features/golf/lib/last-search';

/**
 * Golf's search sentence (spec 2026-12-29-golf-deemples-only §4): "Tee off at [course]." GO sends a
 * partner course's golfer straight to the partner, through our redirect page, and opens one of our
 * own courses' page. It asks for no day and no party: the partner's site cannot take either from a link.
 */

const course = (over: Partial<GolfCourse> = {}): GolfCourse => ({
    id: '1', slug: 'wack-wack', name: 'Wack Wack', country: 'Philippines', city: 'Mandaluyong', address: null,
    description: '', holes: 36, par: 72, greenFeeFrom: 120000, currency: 'KRW', imageUrls: [],
    amenities: [], status: 'published', createdAt: '', updatedAt: '', timezone: 'Asia/Manila', bookingWindowDays: 60, freeCancelHours: 48,
    scheduleCount: 1, bookable: true, ...over,
});
const sky = course({ id: '2', slug: 'sky72', name: 'Sky72', city: 'Incheon', country: 'South Korea', greenFeeFrom: null });
const BOOK_URL = 'https://deemples.com/my/course/palm-ridge-golf-club';
const palm = course({
    id: '3', slug: 'palm-ridge-golf-club', name: 'Palm Ridge', city: 'Kuala Lumpur', country: 'Malaysia',
    partner: { id: 'deemples', name: 'Deemples', bookUrl: BOOK_URL },
});

const G = en.search.golf;
const go = () => screen.getByRole('button', { name: en.landing.search.go });

beforeEach(() => {
    push.mockReset();
    api.fetchGolfCatalogue.mockReset();
    useSearchStore.setState({ userCurrency: 'KRW' });
    window.dataLayer = [];
});

describe('GolfSentence', () => {
    it('reads as a sentence with one blank, the course', () => {
        renderWithIntl(<GolfSentence courses={[course()]} />);
        expect(screen.getByText('the course')).toBeInTheDocument();
        expect(screen.queryByText('the first open day')).toBeNull();
        expect(screen.queryByText(/players?$/)).toBeNull();
    });

    it('will not go anywhere without a course: it shakes and opens the course list', async () => {
        renderWithIntl(<GolfSentence courses={[course()]} />);
        await userEvent.setup().click(go());
        expect(screen.getByRole('textbox', { name: G.findCourse })).toBeInTheDocument();
        expect(push).not.toHaveBeenCalled();
    });

    it("sends a partner course's golfer straight to the partner, through our redirect page, and counts the click", async () => {
        const user = userEvent.setup();
        renderWithIntl(<GolfSentence courses={[palm]} />);
        await user.click(screen.getByText('the course'));
        await user.click(screen.getByRole('button', { name: /Palm Ridge/ }));
        expect(screen.getByText('Palm Ridge')).toBeInTheDocument();

        await user.click(go());
        expect(push).toHaveBeenCalledWith(`/go/deemples?to=${encodeURIComponent(BOOK_URL)}&from=golf_search`);
        expect(window.dataLayer).toEqual([{
            event: 'referral_link_clicked', referral_partner: 'deemples', category: 'golf_tee_time', placement: 'golf_search',
            city: 'Kuala Lumpur',
        }]);
    });

    it("opens one of our own courses' page, where the day and party are picked", async () => {
        const user = userEvent.setup();
        renderWithIntl(<GolfSentence courses={[course(), sky]} />);
        await user.click(screen.getByText('the course'));
        const row = screen.getByRole('button', { name: /Wack Wack/ });
        expect(row).toHaveTextContent(`from ${formatCurrency(120000, 'KRW')}`);
        await user.click(row);

        await user.click(go());
        expect(push).toHaveBeenCalledWith('/golf/wack-wack');
        expect(window.dataLayer).toEqual([]);
    });

    it('is the search the course page goes back to', async () => {
        sessionStorage.clear();
        renderWithIntl(<GolfSentence courses={[course()]} coursePick={{ slug: 'wack-wack' }} />);
        expect(lastGolfSearch()).toBe('/golf');

        await userEvent.setup().click(go());
        expect(lastGolfSearch()).toBe(GOLF_FACE);
    });

    it('takes a course picked outside it, and says which course it holds', async () => {
        const onCourseChange = vi.fn();
        renderWithIntl(<GolfSentence courses={[course()]} coursePick={{ slug: 'wack-wack' }} onCourseChange={onCourseChange} />);
        expect(screen.getByText('Wack Wack')).toBeInTheDocument();
        await waitFor(() => expect(onCourseChange).toHaveBeenLastCalledWith('wack-wack'));
    });

    it('narrows the list as the visitor types', async () => {
        const user = userEvent.setup();
        renderWithIntl(<GolfSentence courses={[course(), sky]} />);
        await user.click(screen.getByText('the course'));
        await user.type(screen.getByRole('textbox', { name: G.findCourse }), 'korea');
        expect(screen.getByRole('button', { name: /Sky72/ })).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: /Wack Wack/ })).toBeNull();

        await user.clear(screen.getByRole('textbox', { name: G.findCourse }));
        await user.type(screen.getByRole('textbox', { name: G.findCourse }), 'zzz');
        expect(screen.getByText('No course matches “zzz”.')).toBeInTheDocument();
    });

    it('names a course with no city by its country alone', async () => {
        const user = userEvent.setup();
        renderWithIntl(<GolfSentence courses={[course({ id: '4', slug: 'palm-hills', name: 'Palm Hills', city: '', country: 'Malaysia' })]} />);
        await user.click(screen.getByText('the course'));
        const row = screen.getByRole('button', { name: /Palm Hills/ });
        expect(within(row).getByText('Malaysia')).toBeInTheDocument();
        expect(row).not.toHaveTextContent('·');
    });

    it('says when the courses are still coming, and when there are none, and always offers the catalogue', async () => {
        const user = userEvent.setup();
        const { rerender } = renderWithIntl(<GolfSentence courses={null} />);
        await user.click(screen.getByText('the course'));
        expect(screen.getByText(G.loading)).toBeInTheDocument();
        expect(screen.getByRole('link', { name: G.allCourses })).toHaveAttribute('href', '/golf');

        rerender(withIntl(<GolfSentence courses={[]} />));
        expect(screen.getByText(G.none)).toBeInTheDocument();
        expect(screen.getByRole('link', { name: G.allCourses })).toBeInTheDocument();
    });

    it("asks for the catalogue itself, in the visitor's currency, when it was not handed one", async () => {
        api.fetchGolfCatalogue.mockResolvedValue({ courses: [course()], countries: [] });
        const user = userEvent.setup();
        renderWithIntl(<GolfSentence />);
        await waitFor(() => expect(api.fetchGolfCatalogue).toHaveBeenCalledWith({ currency: 'KRW' }));
        await user.click(screen.getByText('the course'));
        expect(await screen.findByRole('button', { name: /Wack Wack/ })).toBeInTheDocument();
    });
});
```

- [ ] **Step 2: Run them and watch the new ones fail.**

Run: `pnpm vitest run src/features/golf/__tests__/golf-sentence.test.tsx 2>&1 | sed 's/\x1b\[[0-9;]*m//g' | grep -E "×|✓|Tests "`
Expected: FAIL for these:
- "one blank": the date and players are still shown;
- "straight to the partner": it pushes `/golf/palm-ridge-golf-club?players=2`;
- "our own courses' page": it pushes `?players=2`.

- [ ] **Step 3: Implement.** In `src/features/golf/components/golf-sentence.tsx`, replace everything from the first line down to (not including) the comment `/** The travellers panel's round − / + button. */` with the code below. Then delete the `Stepper` function and its comment. `CoursePanel` and its comment stay as they are.

```tsx
'use client';

import React, { useCallback, useEffect, useRef, useState, useTransition } from 'react';
import { useTranslations } from 'next-intl';
import { Link, useRouter } from '@/i18n/navigation';
import { formatCurrency } from '@/shared/lib/format';
import { GRADIENT_TEXT, GoPill, NotePanel, PROSE, SearchMiniIcon, Slot, Token, useProseWidth } from '@/features/search/components/prose-parts';
import { trackReferralLinkClicked } from '@/features/referrals/lib/analytics';
import { partnerRedirectPath } from '@/features/referrals/lib/partners';
import { GOLF_FACE, rememberGolfSearch } from '@/features/golf/lib/last-search';
import { coursePlace } from '@/features/golf/lib/place';
import { useGolfCourses } from '@/features/golf/lib/use-golf-courses';
import type { GolfCourse } from '@/features/golf/types';

type Panel = 'course' | null;

/** How many matching courses the panel lists at once. */
const LISTED = 8;

const SECTION_LABEL: React.CSSProperties = {
    fontSize: '11px', fontWeight: 700, letterSpacing: '.08em', textTransform: 'uppercase',
    color: 'rgba(241,245,249,0.42)', marginBottom: '10px',
};

/**
 * Golf's search sentence, in the landing page's search bar: "Tee off at [course]." (spec
 * 2026-12-29-golf-deemples-only §4). GO on a partner's course sends the golfer straight to it on the
 * partner's site, through our redirect page in the same tab, and counts the click; the partner's site
 * cannot take a day or a party from a link, so the sentence asks for neither. GO on one of our own
 * courses, listed only where our own golf is shown (ADR-0010), opens its page, where both are picked.
 *
 * The bar draws the tabs above it and declares the keyframes its tokens use; everything else golf
 * asks is here. `courses` comes from whoever mounts the bar (the landing page's Golf face, which
 * shares it with its course pills); left out, the sentence asks for the catalogue itself.
 */
export function GolfSentence({
    courses: given,
    coursePick,
    onCourseChange,
}: {
    courses?: GolfCourse[] | null;
    coursePick?: { slug: string } | null;
    onCourseChange?: (slug: string | null) => void;
}) {
    const tAll = useTranslations();
    const router = useRouter();
    const fetched = useGolfCourses(given === undefined);
    const courses = given === undefined ? fetched : given;

    const [slug, setSlug] = useState<string | null>(null);
    const [panel, setPanel] = useState<Panel>(null);
    const [query, setQuery] = useState('');
    const [searching, startSearch] = useTransition();
    const [shake, setShake] = useState(false);
    const [hint, setHint] = useState(true);

    const proseRef = useRef<HTMLDivElement>(null);
    const shakeT = useRef<ReturnType<typeof setTimeout>>();

    const course = courses?.find((c) => c.slug === slug) ?? null;

    // A press anywhere outside the sentence closes its panel; the hint stops nagging after a while.
    useEffect(() => {
        const close = (e: MouseEvent) => {
            // On a phone the open panel is a sheet in <body>, outside the sentence; a press in it
            // is still a press in the sentence.
            if ((e.target as Element).closest?.('.imm-note')) return;
            if (proseRef.current && !proseRef.current.contains(e.target as Node)) setPanel(null);
        };
        document.addEventListener('mousedown', close);
        const hintT = setTimeout(() => setHint(false), 6000);
        return () => {
            document.removeEventListener('mousedown', close);
            clearTimeout(shakeT.current);
            clearTimeout(hintT);
        };
    }, []);

    // A pick from outside fills the token: the pills sit under GO.
    useEffect(() => {
        if (!coursePick) return;
        setSlug(coursePick.slug);
        setQuery('');
        setPanel(null);
    }, [coursePick]);

    useEffect(() => {
        onCourseChange?.(course?.slug ?? null);
    }, [course?.slug, onCourseChange]);

    const open = useCallback((name: Exclude<Panel, null>) => (e: React.MouseEvent) => {
        e.stopPropagation();
        setPanel((p) => (p === name ? null : name));
        setHint(false);
    }, []);

    const pickCourse = (c: GolfCourse) => {
        setSlug(c.slug);
        setQuery('');
        setPanel(null);
    };

    const go = (e: React.MouseEvent) => {
        e.stopPropagation();
        if (!course) {
            setShake(true);
            setPanel('course');
            clearTimeout(shakeT.current);
            shakeT.current = setTimeout(() => setShake(false), 500);
            return;
        }
        if (searching) return;
        setPanel(null);
        rememberGolfSearch(GOLF_FACE);
        const partner = course.partner;
        if (partner) {
            trackReferralLinkClicked({
                partner:   partner.id,
                category:  'golf_tee_time',
                placement: 'golf_search',
                city:      course.city || null,
                checkIn:   null,
                checkOut:  null,
            });
            startSearch(() => router.push(partnerRedirectPath(partner.id, partner.bookUrl, 'golf_search')));
            return;
        }
        startSearch(() => router.push(`/golf/${course.slug}`));
    };

    const courseValue = course ? course.name : tAll('search.prose.theCourse');
    const width = useProseWidth(proseRef, [courseValue]);

    return (
        <>
            <div ref={proseRef} style={PROSE}>
                {tAll('search.prose.teeOffAt')}
                {' '}

                <Slot>
                    <Token filled={!!course} hint={hint} order={0} onClick={open('course')}>{courseValue}</Token>
                    {'.'}
                    {panel === 'course' && (
                        <NotePanel>
                            <CoursePanel courses={courses} query={query} onQueryChange={setQuery} onPick={pickCourse} />
                        </NotePanel>
                    )}
                </Slot>
            </div>

            <GoPill
                onClick={go}
                searching={searching}
                shake={shake}
                width={width}
                label={tAll('landing.search.go')}
                searchingLabel={tAll('landing.search.searchingGolf')}
            />
        </>
    );
}

```

- [ ] **Step 4: Run the tests, type-check and lint.**

Run: `pnpm vitest run src/features/golf src/features/search src/features/landing 2>&1 | sed 's/\x1b\[[0-9;]*m//g' | grep -E "×|Test Files|Tests "`
Expected: all pass.

Run: `pnpm type-check 2>&1 | tail -5; npx eslint src/features/golf src/features/referrals`
Expected: no errors. If `prose-parts` exports that were used only here (`CalendarGrid`, `fmtDate`, `leadingMark`, `startOfDay`, `FILL`) are still used elsewhere, leave them. Check with `grep -rn "CalendarGrid\|leadingMark\|startOfDay" src --include=*.tsx | grep -v prose-parts`.

- [ ] **Step 5: Commit.**

```bash
git add src/features/golf/components/golf-sentence.tsx src/features/golf/__tests__/golf-sentence.test.tsx
git commit -m "feat(golf): the golf search asks only for the course, and goes straight to Deemples" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 9: Retire the strings nothing uses any more

**Files:**
- Modify: `src/locales/{en,ko,ja,zh}.json`, `src/locales/NEEDS_NATIVE_REVIEW.md`, `src/locales/__tests__/landing-journey-keys.test.ts`

- [ ] **Step 1: Confirm nothing uses them.**

Run:

```bash
for k in prose.onDay prose.forPlayers prose.firstOpenDay prose.players golf.whenPlay golf.anyDayNote golf.howMany golf.fewer golf.more partner.groups partner.payAtCourse partner.sharedBy partner.total partner.charges partner.repick; do printf '%s: ' "$k"; grep -rn "$k\b\|'${k##*.}'" src --include=*.tsx --include=*.ts | grep -v "__tests__\|\.test\." | grep -c "${k%%.*}" ; done
```

Expected: `0` for each. If one is not 0, read the match. Keep the key if it is a real use (for example `t('total')` in another namespace is not one).

- [ ] **Step 2: Delete them.** Save as `C:\Users\USER\AppData\Local\Temp\claude\s\607563105810\scratchpad\locales-retire.json`:

```json
{
    "en": { "delete": ["search.prose.onDay", "search.prose.forPlayers", "search.prose.firstOpenDay", "search.prose.players", "search.golf.whenPlay", "search.golf.anyDayNote", "search.golf.howMany", "search.golf.fewer", "search.golf.more", "golf.teeTimes.partner.groups", "golf.teeTimes.partner.payAtCourse", "golf.teeTimes.partner.sharedBy", "golf.teeTimes.partner.total", "golf.teeTimes.partner.charges", "golf.teeTimes.partner.repick"] },
    "ko": { "delete": ["search.prose.onDay", "search.prose.forPlayers", "search.prose.firstOpenDay", "search.prose.players", "search.golf.whenPlay", "search.golf.anyDayNote", "search.golf.howMany", "search.golf.fewer", "search.golf.more", "golf.teeTimes.partner.groups", "golf.teeTimes.partner.payAtCourse", "golf.teeTimes.partner.sharedBy", "golf.teeTimes.partner.total", "golf.teeTimes.partner.charges", "golf.teeTimes.partner.repick"] },
    "ja": { "delete": ["search.prose.onDay", "search.prose.forPlayers", "search.prose.firstOpenDay", "search.prose.players", "search.golf.whenPlay", "search.golf.anyDayNote", "search.golf.howMany", "search.golf.fewer", "search.golf.more", "golf.teeTimes.partner.groups", "golf.teeTimes.partner.payAtCourse", "golf.teeTimes.partner.sharedBy", "golf.teeTimes.partner.total", "golf.teeTimes.partner.charges", "golf.teeTimes.partner.repick"] },
    "zh": { "delete": ["search.prose.onDay", "search.prose.forPlayers", "search.prose.firstOpenDay", "search.prose.players", "search.golf.whenPlay", "search.golf.anyDayNote", "search.golf.howMany", "search.golf.fewer", "search.golf.more", "golf.teeTimes.partner.groups", "golf.teeTimes.partner.payAtCourse", "golf.teeTimes.partner.sharedBy", "golf.teeTimes.partner.total", "golf.teeTimes.partner.charges", "golf.teeTimes.partner.repick"] }
}
```

Leave out any key that Step 1 showed to be in use.

Run: `node "C:/Users/USER/AppData/Local/Temp/claude/s/607563105810/scratchpad/edit-locales.mjs" "C:/Users/USER/AppData/Local/Temp/claude/s/607563105810/scratchpad/locales-retire.json"`
Expected: four lines, `set 0, deleted 15`.

- [ ] **Step 3: The review list and the key test.**
- In `src/locales/NEEDS_NATIVE_REVIEW.md`, delete the row of each deleted key. Each row starts with `` | `<key>` ``.
- In `src/locales/__tests__/landing-journey-keys.test.ts`, change the line

```ts
    ...['teeOffAt', 'onDay', 'forPlayers', 'theCourse', 'firstOpenDay', 'players'].map((k) => `search.prose.${k}`),
```

to

```ts
    ...['teeOffAt', 'theCourse'].map((k) => `search.prose.${k}`),
```

- Then run `grep -rn "onDay\|forPlayers\|firstOpenDay\|whenPlay\|anyDayNote\|howMany\|partner.repick\|partner.charges" src/locales/__tests__` and remove any other mention of a deleted key the same way.

- [ ] **Step 4: Run the locale and golf tests.**

Run: `pnpm vitest run src/locales src/features/golf src/features/landing src/features/search 2>&1 | sed 's/\x1b\[[0-9;]*m//g' | grep -E "×|Test Files|Tests "`
Expected: all pass.

- [ ] **Step 5: Commit.**

```bash
git add src/locales/en.json src/locales/ko.json src/locales/ja.json src/locales/zh.json src/locales/NEEDS_NATIVE_REVIEW.md src/locales/__tests__/landing-journey-keys.test.ts
git commit -m "chore(golf): retire the search's day and party strings and the picked time's summary" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 10: The build setting and the records

**Files:**
- Modify: `Dockerfile`, `.github/workflows/deploy-dev.yml`, `.env.example`, `CONTEXT.md`, `docs/superpowers/specs/2026-12-29-golf-deemples-only-design.md`, `docs/superpowers/specs/2026-12-23-golf-deemples-partner-design.md`
- Create: `docs/adr/0010-golf-is-deemples-only.md`

- [ ] **Step 1: Dockerfile.** After the line `ARG NEXT_PUBLIC_SHOW_GOLF`, add:

```dockerfile
# Our own golf courses and booking, kept and not shown (ADR-0010): `true` shows them, anything else,
# including unset, hides them, in every environment. A build arg because the browser reads it too.
ARG NEXT_PUBLIC_SHOW_OWN_GOLF
```

- [ ] **Step 2: deploy-dev.yml.** After the line `NEXT_PUBLIC_SHOW_GOLF=${{ vars.NEXT_PUBLIC_SHOW_GOLF }}`, add, with the same indentation:

```yaml
            # Our own golf courses and booking (ADR-0010): kept in the code, hidden unless this is `true`.
            NEXT_PUBLIC_SHOW_OWN_GOLF=${{ vars.NEXT_PUBLIC_SHOW_OWN_GOLF }}
```

- [ ] **Step 3: .env.example.** After the line `NEXT_PUBLIC_SHOW_LOUNGES=`, add:

```
# Our own golf courses and booking (ADR-0010). Golf is sold through Deemples; ours stay hidden unless
# "true", in local development too.
NEXT_PUBLIC_SHOW_OWN_GOLF=
```

- [ ] **Step 4: The ADR.** Create `docs/adr/0010-golf-is-deemples-only.md`:

```markdown
# Golf is Deemples-only: our own booking is kept, not shown

**Status:** accepted · 2026-12-29

Our golf offers are affiliate offers. A golfer books and pays for a tee time on Deemples' site,
and Deemples pays us a share. So no golfer books golf on our site.

Our own golf (courses our team adds in the admin screens, booked and paid with us) is built,
tested and working. **It stays in the code and is not shown.** `ownGolfVisible()` in
`shared/lib/features.ts`, read from `NEXT_PUBLIC_SHOW_OWN_GOLF`, is false unless a deployment
sets it to `true`. While it is false:

- the course list, the golf search, the landing page's golf face and the suggestion after a hotel
  booking list Deemples' courses only (`fetchGolfCatalogue`);
- one of our own course pages, our booking form and a booking's page answer as not found;
- My Bookings has no Golf tab;
- AirangGo hides golf entirely (`golfVisible()`), because Deemples' courses are CheapestGo's
  only (api-v2 ADR-0007) and AirangGo would have none.

The admin golf screens stay, and api-v2 does not change. Our own courses stay unpublished in
production, so nothing of ours can be booked even by calling the API directly.

## Why hidden rather than deleted

The same reason as ADR-0009. Deleting the booking and restoring it later is a merge against
months of drift. Hiding it costs one switch, and keeps the work for the day we sell our own tee
times again.

## Why hidden in local development too

The other switches show their feature in development so that nobody has to remember a variable.
This one does not. Our own booking is not part of the product any more, and it was seen in local
development and taken for the real thing. Working on it means setting the variable on purpose.

## What a golfer sees instead

- **The golf search asks only for the course.** GO sends the golfer to the course's page on
  Deemples, through `/go/deemples` (placement `golf_search`).
- **A Deemples course page shows its tee times and prices without letting one be picked**, and
  always offers Book on Deemples (placement `course_page`).
- Deemples' site takes no date or party from a link (checked on its sandbox, 2026-12-29), so
  links carry the course only.
```

- [ ] **Step 5: CONTEXT.md.** Replace the paragraph that starts `The one exception is a partner's golf courses (Deemples):` (three lines, ending `switch hides ours and theirs.`) with:

```markdown
The one exception is golf. It is sold through a partner, Deemples, whose courses api-v2 shows on
CheapestGo only (api-v2 ADR-0007). Our own courses and booking are built and kept, and shown nowhere
(ADR-0010), so AirangGo has no golf to sell and hides it. The golf switch still decides whether golf is
on sale at all.
```

- [ ] **Step 6: The specs.**
- In `docs/superpowers/specs/2026-12-29-golf-deemples-only-design.md` §5, replace `Under it: "You'll pick your tee time and pay on Deemples, in {currency}."` with `Under it: "You'll pick your tee time and pay on Deemples." (No currency: a course's currency is the visitor's display currency when api-v2 could convert it, and with no time picked there is no other source.)`.
- In `docs/superpowers/specs/2026-12-23-golf-deemples-partner-design.md`, add as the second line, after the title:

```markdown
> **Superseded in part (2026-12-29):** golf is Deemples-only and our own booking is hidden. The golf search asks only for the course, and a Deemples course's tee times are shown, not picked. See `2026-12-29-golf-deemples-only-design.md` and ADR-0010.
```

- [ ] **Step 7: Commit.**

```bash
git add Dockerfile .github/workflows/deploy-dev.yml .env.example CONTEXT.md docs/adr/0010-golf-is-deemples-only.md docs/superpowers/specs/2026-12-29-golf-deemples-only-design.md docs/superpowers/specs/2026-12-23-golf-deemples-partner-design.md
git commit -m "docs(golf): ADR-0010, golf is Deemples-only and our own booking is kept, not shown" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 11: Verify

- [ ] **Step 1: The whole suite, type-check and lint.**

Run:
- `pnpm vitest run 2>&1 | sed 's/\x1b\[[0-9;]*m//g' > "C:/Users/USER/AppData/Local/Temp/claude/s/607563105810/scratchpad/app-tests-only.log"; grep -E "^ FAIL|Test Files|Tests " "C:/Users/USER/AppData/Local/Temp/claude/s/607563105810/scratchpad/app-tests-only.log"`
- `pnpm type-check`
- `pnpm lint`

Expected:
- every test passes;
- a timeout in a file that does not touch golf is re-run on its own before counting as a failure (known load-flaky files: `Journey.i18n`, `use-auth`, `retired-v1-endpoints`, `flight-results-*`, `step-search`);
- type-check and lint pass.

- [ ] **Step 2: Manual QA against the Deemples sandbox, without touching the user's servers.**
- The user's app runs on :3002 and their API on :4000. Leave both alone.
- Start a second API on :4100 from `c:/Users/USER/Documents/GitHub/cheapestgo-api-v2-nearby`, in the background:

```bash
PORT=4100 CORS_ORIGIN=http://localhost:3012 GOLF_PARTNER=deemples DEEMPLES_API_URL=https://stunning-sunrise-8159mdcnvhkf.vapor-farm-a1.com DEEMPLES_SITE_URL=https://stunning-sunrise-8159mdcnvhkf.vapor-farm-a1.com DEEMPLES_ORIGIN=v2.cheapestgo.com SITE_URL=http://localhost:3012 npx ts-node -r tsconfig-paths/register src/server.ts
```

- Start the app on :3012 from the worktree, in the background:

```bash
NEXT_DIST_DIR=.next-qa-golf NEXT_PUBLIC_SHOW_GOLF=true NEXT_PUBLIC_API_URL=http://localhost:4100/api/v2 npx next dev --turbo --port 3012
```

- Check in the browser, using DOM checks (`browser_evaluate`):
  - `/golf` lists partner courses only: no Japan, Philippines or Korea chips, and none of the 10 sample courses.
  - The landing page's golf search reads "Tee off at [course]." Picking a Deemples course and pressing GO lands, in the same tab, on the sandbox course page with `utm_source=cheapestgo&utm_medium=referral&utm_content=golf_search`.
  - A Deemples course page:
    - its times are not buttons;
    - 1 player greys A'Famosa's times with "2 players minimum";
    - Book on Deemples is under the times, with the note;
    - pressing it opens the sandbox page with `utm_content=course_page` in a new tab;
    - a course with no open days (`331-golf-club`) shows the button too.
  - `/golf/fuji-lakeside-golf-club` (one of ours), `/golf/fuji-lakeside-golf-club/book?teeTime=00000000-0000-4000-8000-000000000000` and `/golf/bookings/GLF-TEST` answer "not found".
  - My Bookings (signed out, it sends to sign-in) needs no check beyond the unit test.
- Never open a real deemples.com page with our tags.

- [ ] **Step 3: Clean up.**
- Stop the two QA servers by their task ids.
- Run `git checkout tsconfig.json` if Next changed it.
- Delete `.next-qa-golf`.
- Leave the user's :4000 API and :3002 app running.

- [ ] **Step 4: Report.** Cover:
- what passed;
- the currency deviation in the note;
- that api-v2 is unchanged;
- the question for Daleen (spec §7);
- that nothing is pushed.
