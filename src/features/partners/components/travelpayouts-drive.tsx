import React from 'react';
import Script from 'next/script';
import { env } from '@/shared/lib/env';

/**
 * Travelpayouts Drive, loaded so Travelpayouts can verify that we own the site. It has to stay
 * installed for the site to stay verified (Travelpayouts support, 2026-12-09).
 *
 * Rendered by the landing page and nowhere else, and `drive-placement.test.ts` keeps it that
 * way. Drive can rewrite a page's links and add blocks to it, which must never happen on
 * checkout, payment, booking, account or /admin pages. Keep its link switching and
 * recommendation blocks switched off in the Travelpayouts dashboard; this tag only loads
 * the script.
 *
 * The dashboard's snippet is an inline loader that appends this same script with `async` and
 * `data-cmp-ab="2"`. Its other attributes (`nowprocket`, `data-noptimize`, …) only tell
 * WordPress optimisers to leave it alone, and mean nothing here.
 *
 * Off unless NEXT_PUBLIC_TRAVELPAYOUTS_DRIVE_SRC is set (a build arg, like every NEXT_PUBLIC_*).
 */
export function TravelpayoutsDrive({ src = env.NEXT_PUBLIC_TRAVELPAYOUTS_DRIVE_SRC }: { src?: string }) {
    if (!src) return null;
    return <Script id="travelpayouts-drive" src={src} strategy="afterInteractive" data-cmp-ab="2" />;
}
