'use client';

import { useEffect, useState } from 'react';
import { AD_BREAKPOINTS, type AdBreakpoint } from '../config/ad-sizes';

const QUERIES = {
    desktop: `(min-width: ${AD_BREAKPOINTS.desktop}px)`,
    tablet:  `(min-width: ${AD_BREAKPOINTS.tablet}px)`,
} as const;

function current(): AdBreakpoint {
    if (typeof window.matchMedia !== 'function') {
        const w = window.innerWidth;
        return w >= AD_BREAKPOINTS.desktop ? 'desktop' : w >= AD_BREAKPOINTS.tablet ? 'tablet' : 'mobile';
    }
    if (window.matchMedia(QUERIES.desktop).matches) return 'desktop';
    return window.matchMedia(QUERIES.tablet).matches ? 'tablet' : 'mobile';
}

/**
 * The page's breakpoint for ad sizes: phone under 768px, tablet from 768px, desktop from 1024px.
 * Null on the server and the first browser render, which do not know the width; the slot's space is
 * reserved by CSS at every width meanwhile, so nothing moves when this arrives.
 */
export function useAdBreakpoint(): AdBreakpoint | null {
    const [breakpoint, setBreakpoint] = useState<AdBreakpoint | null>(null);
    useEffect(() => {
        const read = () => setBreakpoint(current());
        read();
        if (typeof window.matchMedia !== 'function') return;
        const lists = Object.values(QUERIES).map(q => window.matchMedia(q));
        for (const l of lists) l.addEventListener?.('change', read);
        return () => { for (const l of lists) l.removeEventListener?.('change', read); };
    }, []);
    return breakpoint;
}
