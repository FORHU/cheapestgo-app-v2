# Golf is built, and not sold in production

**Status:** accepted · 2026-12-01 · amended by [ADR-0010](0010-golf-is-deemples-only.md): golf is
sold through Deemples, and our own courses and booking are kept and not shown

Golf is finished. Courses, a course page, a booking form, a booking's own page, the admin
screens behind them and the tee-time suggestion after a stay all exist and all work. It is not
ready to be sold, and a visitor to cheapestgo.com or airanggo.com must not be able to reach it
— while the people building it must be able to look at it on a real deployment rather than on
a branch running locally.

**Production offers no way in; staging offers all of them. Nothing is deleted or disabled.**

On the web this is `golfVisible()` in `shared/lib/features.ts`, read from
`NEXT_PUBLIC_SHOW_GOLF`. **Unset means hidden.** On mobile it is `golfVisible` in
`shared/flags/features.dart`, derived from `AppEnvironment` — a release build is production and
hides it, a staging or development build does not. Mobile needs no variable of its own because
the question is exactly "is this the build we sell?", and that is already answered.

Four surfaces close together on the web, and they have to agree: the golf **face** of the
`stays` stage on the landing, the Golf tab in the search bar, the `/golf` route tree, and the
tee-time link offered after a stay is booked. Three on mobile: the Golf segment on the landing,
the Golf half of Stay & Play, and the `/golf` route.

## Why hidden rather than deleted

Deleting it and restoring it later is a merge against six months of drift in search, checkout
and the landing's choreography. The code is already written and already passing its tests;
what is not ready is the commercial side. A flag costs two functions and keeps the thing we
would otherwise have to rebuild.

## Why unset means hidden

The dangerous direction is one-way. Golf looks finished, so a deployment that shows it by
mistake does not look broken — it looks like a product on sale that nobody meant to sell, and
the way anyone finds out is a customer trying to book a tee time. A default of *shown* would
put it in front of customers the first time somebody stood up a production environment and did
not know to switch it off. A default of *hidden* fails the other way: somebody wonders where
golf went on staging and sets a variable.

Development and the test run are the exception and show it without configuration, so that
working on golf does not require remembering a variable that exists only to hide it. Note that
a **staging build is a production build** as far as Node is concerned, so staging shows golf
because somebody set the variable — not by accident of how it was built.

## Hiding the ways in is not the same as closing the door

Removing a tab stops people *finding* golf. It does not stop a typed address, an old bookmark,
a notification or a crawler. So the route tree closes too: a layout at the root of
`app/[locale]/golf` calls `notFound()`, which covers every page under it including ones added
later without anyone remembering this decision. `notFound` rather than a redirect, because on
these deployments the page genuinely is not there — a redirect would tell a crawler the
address had moved and leave `/golf` in an index, while a 404 lets it drop. Mobile redirects
`/golf` home instead, and clamps `/stay?tab=golf`, because an app has no index to fall out of.

## What this cost to get right

Two faults, both of which would have shipped silently:

Golf is a **face** of the `stays` stage, not a stage of its own. Adding `'golf'` to
`HIDDEN_STAGES` reads correctly and does nothing, because `reflow` filters on stage id and no
stage has that id.

`SEARCH_STOP` in `Journey.tsx` found its stage *by* the golf face — `STAGES.findIndex(s =>
s.faces?.golf)`. With the face gone that is `-1 + 1 = 0`, docking the search on the hero and
breaking the landing on exactly the deployments that hide golf. It now looks for the stage by
id.

The general shape: hiding a feature breaks whatever was using it as a landmark.

## Considered and rejected

**A brand profile field**, beside `offersLocaleAndCurrency`. Rejected because this is not a
question about a brand. Both brands will sell golf, and both hide it today; the axis is how
finished it is, not who is selling it.

**Deciding from the hostname.** Rejected as brittle in the direction that matters: a new
domain, a preview URL or a local alias would all read as "not staging" and could go either way
without anybody choosing.

**Leaving the routes open and only removing the links.** Rejected because the tee-time link
was already shipped, and an old one in somebody's inbox would land on a bookable golf page on
production.

**A runtime flag through `FlagKey` on mobile.** Rejected because that store is for experiments
that vary per person. This does not vary per person; it varies per build, and baking it in at
build time means there is no state to get wrong on a handset.
