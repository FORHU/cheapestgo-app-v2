# Golf is Deemples-only: our own booking is kept, not shown

**Status:** accepted · 2026-12-29 · amends [ADR-0009](0009-golf-is-built-but-not-sold-in-production.md)

Our golf offers are affiliate offers. A golfer picks a tee time and pays for it on Deemples' site,
and Deemples pays us a share. So no golfer books golf on our site.

Our own golf is built, tested and working: courses our team adds in the admin screens, booked
and paid with us. **It stays in the code and is not shown.** `ownGolfVisible()` in
`shared/lib/features.ts` reads `NEXT_PUBLIC_SHOW_OWN_GOLF` and is false unless a deployment sets
it to `true`. While it is false:

- the course list, the landing page's course cards and the tee-time suggestion after a flight
  booking list Deemples' courses only (`fetchGolfCatalogue`);
- one of our own course pages, our booking form and a booking's page answer as not found;
- My Bookings has no Golf tab and does not ask for golf bookings;
- AirangGo hides golf entirely (`golfVisible()`): Deemples' courses are CheapestGo's only
  (api-v2 ADR-0007), so AirangGo would have none to sell.

The admin golf screens stay as they are. api-v2 does not change: it still answers for our own
courses, and the app neither asks for them nor shows them. ADR-0009's switch still decides
whether golf is on sale at all.

## Why hidden rather than deleted

For the same reason as ADR-0009. Deleting the booking and restoring it later means merging
against months of drift. Hiding it costs one switch, and keeps the work for the day we sell
our own tee times again.

## Why hidden in local development too

The other switches show their feature in local development, so that nobody has to remember a
variable. This one does not. Our own booking is no longer part of the product, and in local
development it was seen and taken for the real thing. Working on it means setting the variable
on purpose.

## What a golfer sees instead

- **The landing page's Golf tab shows the courses as cards** (since 2026-12-29: spec
  `2026-12-29-golf-landing-course-cards-design.md`). A card opens the course's page on our site.
  Before that it was a search that asked only for the course, whose GO went to the course on
  Deemples through `/go/deemples`, credited as `golf_search`; that placement is retired.
- **A Deemples course page shows its tee times and prices, but none can be picked**, and always
  offers Book on Deemples, credited as `course_page`.
- Deemples' site does not read a date or a party from a link (checked on its sandbox on
  2026-12-29), so our links carry the course only. If Deemples adds that, the course page can
  pass on the day and party it shows.

The mobile app is unchanged. Its golf is hidden on release builds (ADR-0009), and ADR-0008's
list of screens that mobile must match does not include golf.
