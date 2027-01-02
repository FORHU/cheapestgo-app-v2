'use client';

import React, { useState } from 'react';
import { Plane } from 'lucide-react';
import { cn } from '@/shared/lib/cn';

// The pieces of the flight card that other cards draw too: the trip cards. Apart from the card
// itself, so a page that shows only these does not load it.

/** Select Now, and the stop marker on the route line: the brand gradient. */
export const CHIP = 'bg-linear-to-r from-blue-600 to-cyan-500 text-white';

// ─── Airline wordmark ─────────────────────────────────────────────────────────

/**
 * The card's plate: the airline's logo in a white disc.
 *
 * The disc is what lets a logo show in its own colours on either plate. Tinted
 * white to sit straight on the dark plate, a logo drawn on a solid shape (Scoot's)
 * came out as a white blob; untinted, a dark one had nothing to stand out against.
 * White is the ground every airline draws its mark for.
 *
 * The square edition from pics.avs.io — a wide mark centred in a transparent
 * square, so it sits across the disc's middle. The two-letter code holds the disc
 * until the image lands, and stays if it never does.
 *
 * Exported for the trip cards, which draw a booked flight the way it was found.
 */
export function AirlineBadge({ code, name, className }: { code: string; name: string; className?: string }) {
    const [loaded, setLoaded] = useState(false);
    const [failed, setFailed] = useState(false);
    const iata = (code ?? '').toUpperCase().slice(0, 3);
    const showLogo = !!iata && !failed;

    return (
        <span
            className={cn(
                'relative flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-full bg-white shadow-sm ring-1 ring-black/5 transition-transform duration-500 group-hover:scale-[1.04] md:size-[120px] md:shadow-md',
                className,
            )}
        >
            {showLogo && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                    src={`https://pics.avs.io/200/200/${iata}.png`}
                    alt={name}
                    className={cn('size-full object-contain p-1 md:p-2', !loaded && 'invisible')}
                    onLoad={() => setLoaded(true)}
                    onError={() => setFailed(true)}
                />
            )}
            {(!showLogo || !loaded) && (
                <span aria-hidden={showLogo} className="absolute text-[13px] font-bold tracking-wide text-slate-700 md:text-[22px]">
                    {iata || name.slice(0, 2).toUpperCase()}
                </span>
            )}
        </span>
    );
}

// ─── Route line ───────────────────────────────────────────────────────────────

/**
 * The line between departure and arrival: a glowing streak of the brand
 * gradient, with a plane flying it towards the destination and a dot at the
 * midpoint for a connection.
 *
 * The track is taller than the line so the plane has room, and clipped so the
 * plane enters from behind the departure end rather than over the clock; its
 * negative margin keeps the card's rhythm what it was with a 1px rule. The
 * motion itself is `.route-flight` in globals.css: the plane waits at the
 * departure end and flies only while the card is hovered.
 *
 * Without the plane it is the line a hotel stay's card draws between check-in
 * and check-out (`booking-card.tsx`) — same streak, nothing flying it.
 */
export function RouteLine({ stops, plane = true }: { stops: number; plane?: boolean }) {
    return (
        <span aria-hidden className="relative -my-[7px] block h-4 w-full overflow-hidden">
            <span
                className={cn(
                    'absolute inset-x-0 top-1/2 h-px -translate-y-1/2',
                    'bg-linear-to-r from-blue-500/40 via-cyan-400/70 to-blue-500/40',
                    'shadow-[0_0_6px_rgba(var(--brand-rgb,37,99,235),0.35)] dark:shadow-[0_0_8px_rgba(var(--brand-glow-rgb,34,211,238),0.55)]',
                )}
            />
            {stops > 0 && (
                <span className={cn('absolute top-1/2 left-1/2 h-[7px] w-[7px] -translate-x-1/2 -translate-y-1/2 rounded-full', CHIP)} />
            )}
            {plane && (
                <span className="route-flight absolute inset-0">
                    {/* The streak the plane leaves behind it. */}
                    <span className="absolute top-1/2 right-2 h-[2px] w-2/5 -translate-y-1/2 rounded-full bg-linear-to-r from-transparent to-cyan-400 shadow-[0_0_8px_rgba(var(--brand-glow-rgb,34,211,238),0.8)]" />
                    <Plane
                        size={14}
                        className="absolute top-1/2 right-0 -translate-y-1/2 rotate-45 fill-current text-blue-600 drop-shadow-[0_0_4px_rgba(var(--brand-rgb,37,99,235),0.7)] dark:text-cyan-300 dark:drop-shadow-[0_0_5px_rgba(var(--brand-glow-rgb,34,211,238),0.9)]"
                    />
                </span>
            )}
        </span>
    );
}
