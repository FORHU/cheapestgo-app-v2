# The landing page's Golf tab shows course cards — design

**Date:** 2026-12-29 · **Status:** approved by the user, 2026-12-29 · **Builds on:**
`2026-12-29-golf-deemples-only-design.md` and ADR-0010 (golf is Deemples-only).

## Why

The user, on the landing page's Golf tab: "Instead of a search for the golf, implement a card based
layout for it." Since golf became Deemples-only, that tab asked one question (which course) in a
search field, with four picture tiles under it, and its GO button sent the golfer to the course on
Deemples. Golfers now browse the courses as cards instead.

## Decisions (the user, 2026-12-29)

1. **A card opens our course page** (`/golf/<slug>`): its tee times to look at, the price per player,
   and Book on Deemples, as the cards on `/golf` do. Picked over "a card goes straight to Deemples".
2. **Country chips over one sideways row of course cards.** Picked over "eight cards, then See all"
   and "one card per country".

## What the golfer sees

Under the tabs (Stays, Flights, Golf, Lounges), unchanged:

- **Country chips.** "All countries" (`golf.allCountries`), then each country with courses, most
  courses first and ties A–Z (`countriesWithCourses`). Shown only when the courses are in more
  than one country. One line, which scrolls sideways where it does not fit. Each chip is a button
  with `aria-pressed`; the chosen one is filled, the others are glass. "All countries" starts chosen.
- **One sideways row of course cards**: up to 12 courses of the chosen country (every country under
  "All countries"), in catalogue order, which is A–Z by name as api-v2 sends them and `/golf` shows
  them. The row is a list labelled "Golf courses" (`golf.title`). Choosing another chip puts the row
  back at its start.
- **A card** is a link to `/golf/<slug>`, set as the tiles it replaces were: the course's first photo
  (or the green ground with a flag when it has none), darkened at the foot, and on it the name, the
  place (`coursePlace`: city · country, no empty city), "from {price}"
  (`landing.journey.strip.from`) when the course has a green fee, and "Indoor golf"
  (`golf.indoor`) for an indoor venue. Tapping it remembers the Golf tab (`rememberGolfSearch(GOLF_FACE)`),
  so the course page's back arrow returns there, as GO did.
- **The end card.** When the chosen chip ("All countries" included) has more than 12 courses, the row
  ends with a link card:
  "See all courses" (`golf.seeAll`) over the count, "283 courses" (`golf.count`) or "91 courses in
  Thailand" (`golf.countIn`). It opens `/golf`, or `/golf?country=<country>` for a country.
- **Under the row:** the arrows at the left ("Scroll left" / "Scroll right", `common.scrollLeft` /
  `common.scrollRight`), and "All courses →" (`search.golf.allCourses`, to `/golf`) at the right.
  An arrow moves the row a little under its width, smoothly unless the visitor asks for reduced
  motion. Each arrow is disabled at its end; both are hidden when every card fits, and on touch
  screens (`pointer: coarse`), where the row is swiped.
- **While the courses load** (`null`): four placeholder cards, and "Loading courses…"
  (`search.golf.loading`) for screen readers. **With none** (`[]`, also when api-v2 cannot be
  reached): "No courses are open for booking yet." (`search.golf.none`), with no chips or arrows.
- Prices are in the visitor's Display Currency, asked of api-v2 as now (`useGolfCourses`).

The search field, its typo-forgiving course search, "Or pick one" and "Find tee times" are gone from
the Golf tab.

## How it is built

- **New `src/features/golf/components/golf-course-cards.tsx`**, `GolfCourseCards({ courses })`. Left
  out, `courses` is asked for (`useGolfCourses()`), for a bar switched to Golf in place that nobody
  handed a catalogue; handed (`null` or a list), it is used as given.
- **`ImmersiveSearchBar`**: the Golf tab renders `GolfCourseCards` (with `golfCourses`), Lounges its
  sentence, and Stays and Flights `StepSearch`.
- **`StepSearch` asks for Stays and Flights only.** Its golf mode goes: the `course` step, the golf GO
  (the hand-off to Deemples, its `referral_link_clicked` event and placement), the `courses` prop and
  the imports only golf used.
- **Deleted:** `golf-course-step.tsx` and `course-match.ts` (nothing else searches courses), with
  their tests. `countriesWithCourses`, which the chips use, moves to `place.ts` beside `coursePlace`.
- **`Journey`**: `GolfSurface` still hands the bar its catalogue; only its comment changes.
- **Referrals:** `golf_search` leaves `REFERRAL_PLACEMENTS`, since nothing sends it any more, and so
  does `partnerRedirectPath`, which only the golf GO used. An old `/go/deemples?…&from=golf_search`
  link still opens Deemples, without `utm_content`.
- **Look:** the hero's glass, as the search it replaces: white type on the photograph, `BRAND` tokens,
  inline styles where `golf-course-step.tsx` used them. Cards about 208 × 148 px on a desktop and
  168 × 128 px on a phone, settled in the browser.

## Strings

Nothing new: every string above is reused.

Removed from `en`, `ja`, `ko` and `zh`, and from `NEEDS_NATIVE_REVIEW.md`, since nothing reads them
any more:

- `search.golf.findCourse`, `noMatch`, `whereWePlay`, `courseCount`, `closeMatches`, `courses`
  (`courses` was already unread);
- `search.steps.course`, `askCourse`, `searchTeeTimes`;
- `landing.search.searchingGolf`;
- `search.prose.teeOffAt`, `theCourse`, left behind when staging removed the golf sentence.

`src/locales/__tests__/landing-journey-keys.test.ts` lists the search bar's strings; its list
follows.

## ADR-0010

A dated update: the landing page's Golf tab shows course cards that open our course page, so the
course page's Book on Deemples is the one hand-off to Deemples; "the golf search asks only for the
course, and GO goes to Deemples as `golf_search`" no longer holds.

## Out of scope

- `/golf`, the course page and its Book on Deemples: unchanged.
- No event for a card tap; the hand-off is tracked on the course page (`course_page`).
- Choosing which courses lead the row: catalogue order for now.

## Testing

- `golf-course-cards.test.tsx`, written to fail first:
  - chips appear only for more than one country, most courses first;
  - choosing one narrows the row;
  - the row holds 12 cards, then the end card with its count and link;
  - no end card when everything fits;
  - a card links to `/golf/<slug>` with its name, place, price and indoor label;
  - tapping it remembers the Golf tab;
  - the loading and empty states;
  - the arrows' labels.
- `ImmersiveSearchBar`: the Golf tab shows the cards, and no course field or "Find tee times".
- Removed with their code: the golf step-search tests, `matchCourses`' tests, and `golf_search` in
  the referral tests.
- The full suite with `TZ=UTC`, `tsc --noEmit`, `next lint`.
- In the browser on the 3012 preview, at 1440 × 900 and 390 × 844:
  - chips;
  - the arrows and swiping;
  - the end card;
  - a card opening the course page;
  - the course page's back arrow landing on the Golf tab.
