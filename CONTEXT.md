# CheapestGo Domain Glossary

## cheapest-go-app (V1)
The original monolithic Next.js frontend. Source of truth for **feature behaviour**, not for design. Uses Tailwind v4, next-intl (en/ko/ja/zh), Lucia auth, and a rich landing page. V2 reproduces what V1 *does*; it does not reproduce how V1 looks.
_Avoid_: "pixel-perfect clone", "visual clone" — V2 owns its own design (see **Design Independence**).

## cheapestgo-app-v2 (V2)
The refactored frontend using a feature-based folder structure (`src/features/`, `src/shared/`). Owns its own design, and is being brought to **Functional Parity** with V1 through the Feature Port. Connects to `cheapestgo-api-v2` (separate backend).

## On Sale
Whether a finished part of the product is offered to paying visitors on a given deployment. Built and
on sale are different states, and the gap between them is where something waits while the commercial
side catches up: it works, it is tested, and no customer can reach it. Golf is there now — present and
usable on staging, with no way in at all on production. A thing not on sale is hidden completely, never
shown as unavailable: a disabled tab invites the question that hiding it exists to avoid.
_Avoid_: "disabled", "coming soon" — neither is what this means; the surface is absent, not refused.
_Avoid_: deciding it per brand. Both brands sell the same catalogue; this is about readiness, not audience.

## Design Independence
V2 has its own design and keeps it. The **Feature Port** carries capabilities across — search, quote, prebook, book, cancel, refund, amend, policies — and leaves V1's layout, components, and styling behind. V1's landing sections, RoomCard, checkout components and legal pages are read as *specifications of behaviour*, never copied as markup.
_Avoid_: "UI Migration" — the port is not a UI migration. _Avoid_: judging a slice by whether it resembles V1 on screen; judge it by whether it does the same thing.

## Journey
The landing page's opening sequence: a scroll-driven descent through everything CheapestGo sells —
stays, flights, AI planning — ending where the visitor chooses. It stands where the looping backdrop
video used to. The visitor is not shown the product one slide at a time; they assemble a trip while
descending, and arrive holding it.
_Avoid_: "hero video" — a hero repeats on its own; the Journey only moves when scrolled.
_Avoid_: "carousel" — nothing cycles, and nothing returns.

## Stage
One step of the **Journey**, owning a span of **Journey Progress**: Stays, Flights, AI, then Options.
Each stage puts one real product surface in front of the visitor and writes one **Pass Line**. A
stage is a place in the descent, not a section of a document.
_Avoid_: "slide" — a slide is crossed in one step and carries nothing forward.

## Journey Progress
How far the visitor has scrolled through the **Journey**, as 0 → 1 across a scroll track several
viewport-heights tall. Every moving part reads this one number: which **Showcase** is lit, which
search is docked, which **Pass Line** has been written.
_Avoid_: deriving it per component — one value is computed and passed down, or the layers drift
apart by a frame and visibly disagree mid-scroll.

## Boarding Pass
The artefact the **Journey** builds. It docks on screen and fills as the visitor descends, one
**Pass Line** per **Stage**, and at the end its button runs exactly the search it describes. It is
what stops the scroll being decorative: the visitor leaves with a trip rather than an impression
of one.
_Avoid_: treating it as a graphic — every line on it is real search state, and the final button
must run that state rather than a generic search.

## Pass Line
One row a **Stage** writes onto the **Boarding Pass** — a destination and nights, a route, a
suggestion the AI made. Pre-filled so the pass is alive for someone who only scrolls, and replaced
the moment the visitor types their own value.
_Avoid_: showing a line whose stage has not been reached; the pass fills in step with the descent.

## Showcase
What a **Stage** puts behind its search surface — destination photography for Stays, flight motion
for Flights. It exists to make the product legible, not to be looked at: it sits behind the thing
the visitor came to use.
_Avoid_: procedural geometry — the reference design's own primitives are what "not cartoonized"
rules out.

## Locale Segment
Every visitor-facing page lives under `app/[locale]`, so the language is part of the URL: `/ko/property/123`. English is unprefixed. The locale is never read from a cookie — a cookie that outranked the prefix would make a link someone shares render in the recipient's language rather than the sender's. `/admin` sits outside the segment: it is staff-facing and English-only.
_Avoid_: `next/link` and `next/navigation` for `Link`, `useRouter`, `usePathname` or `redirect` — those come from `@/i18n/navigation` and carry the prefix. `useSearchParams`, `useParams` and `notFound` are not locale-aware and stay on `next/navigation`.

## Support Agent
A member of staff who answers customer tickets. Distinct from an **Admin**: both are staff and both work inside `/admin`, but a Support Agent reaches only the support desk, and the `support_agent` role is read from the database rather than from the session token — the token's role predates the role existing. Distinct again from a **Customer**, who may hold a session on the same platform and none of this authority.
_Avoid_: treating "staff" as one population when deciding what a screen may do — the roles differ and are checked separately. _Avoid_: reading authority from the token's `role` for support work; it can be stale.

## Staff Host
The single hostname staff work from, carrying every `/admin` screen for both **Admins** and **Support Agents**. Its own origin, and therefore its own session: a **Customer** session on the storefront host confers nothing here, and signing in happens separately.
This is a deliberate reversal. The staff door at `/support/login` is explicitly *not* a security boundary — it changes where you land, not what you may do, and the roles decide identically at both doors. The Staff Host **is** a boundary, and that is the point: it is the thing a network rule can be put in front of, which a path on the public storefront can never be.
_Avoid_: calling it the admin host — Support Agents live there too, and the name sets the wrong expectation about who signs in. _Avoid_: relying on it for authority. It controls who can *reach* a screen; the roles still decide what the screen may do.

## Stay Total
What the supplier quotes: the price of the **whole stay**, however many nights that is. The only
figure a supplier states and the only one a booking is made against.
_Avoid_: printing it beside "/ night" — a three-night stay then advertises at three times its
rate, which is what happened on the search card and the deals row on 2026-09-25.

## Nightly Rate
The **Stay Total** divided by the nights in the stay — what every price surface in the storefront
shows, because that is how travellers compare places to sleep. Divided **server-side**, so no
screen can forget and none can do it twice.
_Avoid_: dividing again in a component; the wire already carries this. _Avoid_: sending it to
checkout as though it were the stay — a summary prices a stay, so it is multiplied back up there.

## Room
The thing a traveller sleeps in — one physical product, whatever it costs. Its identity is the
supplier's room name with the rate suffix and the **offer qualifiers** taken out wherever they
appear, and the last remaining parenthetical lifted off onto the room's own detail line. TGX hangs
variant text in parentheses rather than putting it in a field, and sends more than one, so
`Standard Double room (full double bed) (bed type is subject to availability)` and `Standard
Double room (full double bed)` are the same Room. One Room is one card.
_Avoid_: reading a parenthetical as identity. On 2026-11-04 a Seoul hotel showed two "Deluxe Twin
room" cards, same photograph, same beds, differing only by whether `(twin beds)` had survived into
the title — which looked like a rendering fault and was reported as one.
_Avoid_: letting one card cover rooms that differ without saying so. ROYAL Hotel Seoul files `no
window` and `2 full double beds` under a single "Standard room"; unless that reaches the **Offer**
chips, a reader picks on price and gets the other one.

## Offer
One bookable price for a **Room**, on stated terms: board, refundability, cancellation deadline,
and the money. Several Offers for one Room is the normal case and each is separately buyable — at
Seoul Dalbit Dongdaemun the same double room sells at ₱2,425 non-refundable or ₱3,173 refundable
until the 18th. The traveller is choosing the terms, not the room.
_Avoid_: keeping only the cheapest Offer per Room. It reads as tidy and silently withdraws the
refundable one from sale.
_Avoid_: labelling an Offer by board alone. Two chips reading `Room only` at different prices tell
the traveller there is a difference and refuse to say what it is; whichever attributes vary within
a Room are the ones its Offers must show.

## Search Anchor
The place the traveller actually picked, and the point every result is measured from — a city, a
district or a landmark, never a bounding box. A search reaches well beyond the anchor on purpose,
because the alternative is deciding where a city ends by drawing a rectangle around it, and a
rectangle around Tokyo both excludes Fuchu and includes Kawasaki. How far a result sits from the
anchor is part of that result, and it is said out loud when it is far for the scale of the thing
anchored ([ADR-0051](../cheapest-go-app/docs/adr/0051-a-search-tells-the-traveller-how-far-it-reached.md)).
_Avoid_: reading "reached beyond the anchor" as "wrong". A Tokyo search returns Hachioji, Fussa and
Machida, 32–33 km out and all of them Tokyo; of 297 results on 2026-11-06, none were outside it.
_Avoid_: showing a result's distance without naming the anchor. "33 km from centre" does not say
the centre of what, and the traveller picked something with a name.
_Avoid_: anchoring a Province or Country search. The middle of Hokkaido is not a place anyone is
measuring from, and a distance from it is noise on every card.

## Display Currency
What a price is *shown* in across the storefront — the one the viewer picked, and the one every
screen from search to the payment button must agree on. The picker offers only currencies that
can actually be charged, so the currency on screen is always one Stripe can bill.
_Avoid_: computing a price from it in the browser — api-v2 converts its own recorded quote, and
two independent conversions drift apart into a price-changed prompt. What the browser converts
is a placeholder to fill the gap before the server answers, never a figure anyone pays.

## Supplier Currency
What the provider (OTV/TGX, Duffel) quoted. Authoritative for the *price* and the basis api-v2
charges from — and invisible to the customer, who never chose it.
_Avoid_: carrying it into checkout as though it were the **Charge Currency**. A room advertised
at ₩69,680 a night opened a checkout quoting PHP on 2026-09-25, because the link to it named the
supplier's currency: the same money, with nothing on screen to say why it had changed.

## Charge Currency
What Stripe bills, which is the customer's **Display Currency**. One booking has exactly one,
and a refund is issued in it so the customer sees no FX drift.
_Avoid_: reading it off the rate table — holding a rate for a currency does not make it
chargeable.

## Functional Parity
The bar the Feature Port is held to: every capability V1 has, V2 has, behaving the same way. It is parity of behaviour and API surface, not of appearance. V2-unique AI features (ChatWonder, Voice Layer) remain Phase 2 and are outside it.
_Avoid_: treating parity as finished because the endpoint exists — it is parity of behaviour, and an endpoint that is a version behind is not at parity.

## ChatWonder AI
Third-party AI chat engine provided by **forhu.ai**. Powers the conversational interface in Phase 2. Exposes a WebSocket endpoint for real-time streaming (`wss://chat-dev.forhu.ai/chat-stream`) and a REST API (`https://chat-dev.forhu.ai`). The frontend connects directly via WebSocket; the backend also calls it via REST for server-side orchestration. Not to be confused with an in-house model — CheapestGo does not train or fine-tune this model.

## Generative UI
The hybrid interface pattern described in the product roadmap: AI understands natural-language user intent and responds with structured, interactive UI components (itinerary cards, bookable flight/hotel widgets, maps) rather than plain text. Distinct from a traditional chatbot. The FE is responsible for rendering these components; the AI (ChatWonder) returns structured data that drives the component selection.

## Picked for your trip
The strip of picks on the hotel search, flight search and property pages, served by
`POST /api/v2/recommendations` in api-v2. Given a trip, it returns a few picks in a fixed order:
CheapestGo's own cheapest hotel and flight, the cheapest partner fare, then one partner offer of
each other kind — Traveloka (Partnerize), Travelpayouts programs (Aviasales, Booking.com, Trip.com
flights, GetYourGuide) and direct programs (ComfortPass) — every partner pick carrying an
affiliate or referral link. It began as **Grokbot**, ranked by xAI's Grok; Grok was removed on
2026-12-10 and no LLM is involved. Spec: `docs/superpowers/specs/2026-12-04-grokbot-recommender-design.md`.
_Avoid_: calling it Grokbot or a chatbot. _Avoid_: letting it run a hotel or flight search; it
uses results the page already has, which is what keeps it inside the **TGX Scheduling Constraint**.

## Price comparison
The "Compare prices" section on the hotel and flight search pages, above **Picked for your
trip**, served by `POST /api/v2/recommendations/compare` in api-v2. For the trip on the page it
ranks, per night for stays and per traveller for flights, CheapestGo's cheapest price (from the
results the page already has) with every priced fare an affiliate partner has: on flights, up to
ten Aviasales flights cached for the searched date (one row per flight, at the cheapest agency's
fare), each with its flight number, departure time, stops and length. The five cheapest rows and
ours show; the rest wait behind "Show all". Partners that publish no price (Traveloka, Booking.com,
Trip.com) are listed as links to check. Every partner row and link is a referral link. A plain
function ranks them; no LLM is involved. A compared offer is one price for the trip, not an
**Offer** in the Room sense. Spec: `docs/superpowers/specs/2026-12-10-price-comparison-design.md`.
_Avoid_: letting it run a hotel or flight search; it compares results the page already has, which
is what keeps it inside the **TGX Scheduling Constraint**.

## Phase 1 — Lowest-Fare Engine
The current build target: a global flight and hotel search/booking platform competitive with Skyscanner. Establishes the user base and collects behavioral data for Phase 2 AI training. Revenue via booking commissions.

## Phase 2 — AI Travel Agent
Integration of ChatWonder AI into the travel booking flow. Features: natural language search, long-term user memory (travel preferences, loyalty status, calendar), proactive suggestions, Generative UI output, and voice input/output (AWS voice services). Revenue via ancillary sales (insurance, tours) and subscriptions.

## Phase 3 — AI Commerce Super-Platform
Expansion from travel into e-commerce using travel intent as a purchase signal. Agentic commerce where the AI proactively suggests products relevant to an upcoming trip. Uses MCP, Universal Commerce Protocol, and Agent Payment Protocol for cross-platform agent interoperability.

## Chat Session Context
The set of user parameters collected before a ChatWonder chat session begins. Passed as initial context to ChatWonder to personalize the conversation. Fields: **travel date(s)**, **destination/location**, **traveler gender**, **traveler age**, **party size** (number of people). This is not fetched from the BE at runtime — it is collected from the user via an intake form on the FE before the WebSocket connection opens.

## V2 Phase 1 Scope (confirmed)

### In scope — must ship before V2 launch
- All admin panels fully implemented (Duffel dashboard, TGX admin, Stripe admin, communication, user promote/ban). V1 `/api/internal/auto-recover` and `/api/fn/` function runner folded into admin panel actions — no generic function runner in V2.
- Mapbox map on search page (clustering, markers, click-to-filter) and property page sidebar
- SSE streaming hotel search (progressive results + per-hotel price resolution) — see ADR-0003, supersedes the earlier blocking-response deferral
- POI discovery on property page (Google Places)
- ETG hotel reviews on property page
- PWA: service worker + install prompt
- Voucher system: validate, list, and record-on-booking endpoints
- User preferences: GET/PUT cabin class, seat, meal preference
- Booking amend: local DB update for contact details + special requests (no TGX call)
- All safe cron jobs (see Cron Jobs section)
- Error monitoring: CloudWatch Logs on EC2 via winston-cloudwatch; Vercel Analytics on frontend
- Flight post-booking: cancel (unified Duffel+Mystifly), void/reissue/refund as Mystifly-only stubs returning 503 until live key
- Image handling: hotel + destination images via Next.js `<Image>` with `remotePatterns` (no proxy); only Google Places photos proxied through V2 API to protect API key

### Deferred — not in Phase 1
- PDF invoice generation (print-friendly HTML page is acceptable fallback)
- Weather widget on property page
- Push notifications / Expo device token registration
- AI search bar (ChatWonder, Voice Layer) — Phase 2
- Hotel price alerts — TGX constraint blocks automated polling
- Sentry — replaced by CloudWatch + Vercel Analytics
- Mobile `/register-device` endpoint — push notifications deferred

## Infrastructure (Production)
- **Database:** AWS RDS (PostgreSQL)
- **API server:** AWS EC2 (Express.js V2 API)
- **Frontend:** Vercel (Next.js V2 App)
- **Logging:** CloudWatch Logs via winston-cloudwatch on EC2

## Voice Layer
AWS services (region: ap-southeast-1) used for voice input and output in the chat interface. Likely Amazon Transcribe (speech-to-text) and Amazon Polly (text-to-speech). Distinct from ChatWonder AI, which handles text reasoning.

## Price Alert
A user-saved route + cabin class combination for which CheapestGo monitors flight fares and emails the user when the price drops below their last-seen price or a target they set. **Scope: flights only.** Hotel price alerts are not supported — TGX prohibits automated/scheduled search calls (searches must be user-initiated with real intent), so periodic hotel price polling is contractually illegal.

## TGX Scheduling Constraint
TravelgateX (OTV/WorldOTA) prohibits automated, scheduled, or background API calls that are not triggered by real user intent. This means: no cron-based hotel search, no hotel cache warming, no hotel deal syncing via TGX. All TGX calls must originate from a live user action. Any cron job that would require calling the TGX search API is out of scope for V2. User-initiated calls (search, quote, book, cancel) are fully permitted.

## Cron Jobs (V2 Scope)
Jobs that are safe and in-scope for V2 API (all DB-only or non-TGX providers):
- `check-price-alerts` — flights only (Duffel/Mystifly)
- `cleanup-sessions` — DB housekeeping
- `cache-cleanup` — DB housekeeping
- `duffel-balance-check` — Duffel API
- `poll-pending-tickets` — Duffel/Mystifly
- `sync-flight-deals` — Duffel
- `refresh-popular-flights` — Duffel
- `cleanup-orphaned-duffel-orders` — Duffel
- `etg-reviews-sync` — ETG/WorldOTA content API (read-only hotel data, not booking/search)
- `otv-credit-check` — DB-only (counts TGX bookings in local DB; no TGX API call)

Jobs that are **out of scope** due to TGX constraint:
- `sync-hotel-deals` (V2 stub) — would require TGX polling; drop it
- `warm-hotel-cache` (V1 fn) — TGX polling; do not port to V2
