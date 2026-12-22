"use client";

import React, { Suspense } from 'react';
import { usePathname } from '@/i18n/navigation';
import { LandingFooter } from '@/features/landing/components/landing-footer';

const FooterContent = () => {
    const pathname = usePathname();
    if (pathname === '/') return null;
    // `app-footer` is the hook a screen that owns the whole viewport hides it by — the
    // search page's map view (`.map-immersive` in globals.css).
    return (
        <div className="app-footer">
            <LandingFooter tone="default" />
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
