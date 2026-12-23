"use client";

import React, { Suspense } from 'react';
import { usePathname } from '@/i18n/navigation';
import { LandingFooter } from '@/features/landing/components/landing-footer';
import { BRAND } from '@/shared/lib/palette';

/**
 * The one footer every page ends on: the landing page's, on the landing page's dark canvas.
 *
 * It used to follow the app theme (`tone="default"`), so the same footer was dark on the landing
 * page and a white strip everywhere else in the light theme — two footers, as far as a visitor
 * could tell. It is now the landing page's on every page, whatever the theme.
 *
 * `reach-nav-gutter` (globals.css): below `lg` the app shell keeps a gutter under the page for the
 * bottom nav, and the footer reaches down over it, or the gutter shows the light app background
 * as a pale band under the dark footer.
 */
const FooterContent = () => {
    const pathname = usePathname();
    // The landing page draws this same footer itself, inside its own canvas.
    if (pathname === '/') return null;
    // `app-footer` is the hook a screen that owns the whole viewport hides it by — the
    // search page's map view (`.map-immersive` in globals.css).
    return (
        <div className="app-footer reach-nav-gutter" style={{ background: BRAND.canvas }}>
            <LandingFooter />
        </div>
    );
};

export function Footer() {
    return (
        <Suspense fallback={null}>
            <FooterContent />
        </Suspense>
    );
}
