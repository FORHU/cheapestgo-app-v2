# syntax=docker/dockerfile:1

# Debian, not Alpine. package.json's pnpm.onlyBuiltDependencies allows builds for
# sharp, @swc/core, @parcel/watcher and unrs-resolver, all of which ship glibc
# prebuilt binaries.
# On musl/arm64 pnpm compiles them instead, which needs a toolchain this image
# does not carry and fails late with an error naming unrs-resolver rather than
# the package that actually needs it.
FROM node:24-bookworm-slim AS builder
WORKDIR /app

RUN corepack enable

# Manifests first so a source-only change does not reinstall. corepack reads
# package.json's packageManager field, so the image, CI and developers all run
# the same pnpm.
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile

COPY . .

# NEXT_PUBLIC_* are inlined into the client bundle by `next build`, so they have
# to be present now — passing them to `docker run` later leaves the browser
# calling http://localhost:4000 and failing with no error in any server log.
ARG NEXT_PUBLIC_API_URL
ARG NEXT_PUBLIC_SITE_URL
ARG NEXT_PUBLIC_BRAND_NAME
ARG NEXT_PUBLIC_LOCALE
# The currency and market a visitor starts on, per brand (AirangGo KRW/KR, CheapestGo USD/US).
# Read at module scope by the search store, so Next inlines them at build time — supplying
# them at `docker run` is too late and the store silently keeps its USD/US fallback.
ARG NEXT_PUBLIC_DEFAULT_CURRENCY
ARG NEXT_PUBLIC_DEFAULT_COUNTRY
ARG NEXT_PUBLIC_MAPBOX_TOKEN
ARG NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY
ARG NEXT_PUBLIC_SENTRY_DSN
ARG NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION
# Travelpayouts Drive's script URL, for site verification on the landing page only. Empty is off.
ARG NEXT_PUBLIC_TRAVELPAYOUTS_DRIVE_SRC
# The staff hostname (ADR-0006). Read by middleware, which Next inlines at build time like
# any other NEXT_PUBLIC_* value — so it is a build arg, not a runtime env var. Empty means
# not configured, and the back office stays on the storefront.
ARG NEXT_PUBLIC_STAFF_HOST
# Golf is built but not on sale in production: `true` shows it, anything else — including
# unset, which is production — hides it. A build arg because `golfVisible()` decides the
# landing's stage faces and the search bar's tabs at module scope.
ARG NEXT_PUBLIC_SHOW_GOLF
# Our own golf courses and booking, kept in the code and not shown (ADR-0010): `true` shows them;
# anything else, including unset, hides them, in every environment. Golf is sold through Deemples.
ARG NEXT_PUBLIC_SHOW_OWN_GOLF
# Airport lounges under the flight results: `true` shows them, anything else, including unset, hides
# them. A build arg because the section runs in the browser (`loungesVisible()`), where Next inlines it.
ARG NEXT_PUBLIC_SHOW_LOUNGES
# Klook's offers on the hotel search, and Aviasales' fares on the flight search: `true` shows each,
# anything else, including unset, hides it (klookVisible, flightReferralsVisible).
ARG NEXT_PUBLIC_SHOW_KLOOK
ARG NEXT_PUBLIC_SHOW_FLIGHT_REFERRALS
# "Continue with SHOPRO" on AirangGo: `true` shows it, anything else hides it. Turned on only
# where the API holds SHOPRO's credentials (shoproSignInVisible in shared/lib/features.ts).
ARG NEXT_PUBLIC_SHOPRO_SIGN_IN

ENV NEXT_TELEMETRY_DISABLED=1
RUN pnpm build

# ---------------------------------------------------------------------------
# No `output: "standalone"` in next.config.ts, so the runner needs the real
# node_modules rather than a self-contained server bundle. If standalone is ever
# turned on, this stage shrinks to copying .next/standalone and .next/static.
#
# corepack has to be enabled again: each FROM starts from a clean filesystem.
FROM node:24-bookworm-slim AS runner
WORKDIR /app

RUN corepack enable

ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3002 \
    HOSTNAME=0.0.0.0

# glibc gives each busy thread its own memory pool and seldom hands them back, so resizing
# pictures leaves the process holding hundreds of MB it no longer uses. Two pools are enough.
ENV MALLOC_ARENA_MAX=2

COPY --from=builder /app/package.json /app/pnpm-lock.yaml ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/.next ./.next
COPY --from=builder /app/public ./public

# next.config.ts is needed at runtime, not only at build: it carries the
# rewrites() that proxy /api/v2/photos, the next-intl plugin wiring, and the
# images config. Without it those silently stop working while the pages still
# render.
COPY --from=builder /app/next.config.ts ./
COPY --from=builder /app/src/i18n ./src/i18n

EXPOSE 3002
CMD ["pnpm", "start"]
