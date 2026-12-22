'use client';

import { useCallback, useEffect, useState } from 'react';

/**
 * The `top` for a sticky panel that must stay whole, however tall it gets.
 *
 * A panel that fits pins at `preferredTop`. One taller than the window would pin there too and
 * lose its foot below the screen, so instead its top goes up past the window by the difference:
 * it scrolls with the page until its bottom is `bottomGap` above the window's foot, and holds
 * there. That is what lets the filters sidebar show all of itself without a scroll box of its own.
 *
 * Re-measured when the panel changes height (a section opening, the panel collapsing to its
 * handle) and when the window does. Pass `ref` to the sticky element and put `top` on it.
 */
export function useStickyTop(preferredTop: number, bottomGap: number) {
    const [el, setEl] = useState<HTMLElement | null>(null);
    const [top, setTop] = useState(preferredTop);

    const ref = useCallback((node: HTMLElement | null) => setEl(node), []);

    useEffect(() => {
        if (!el) { setTop(preferredTop); return; }

        const read = () => {
            const room = window.innerHeight - el.offsetHeight - bottomGap;
            setTop(Math.min(preferredTop, room));
        };
        read();
        const ro = new ResizeObserver(read);
        ro.observe(el);
        window.addEventListener('resize', read);
        return () => {
            ro.disconnect();
            window.removeEventListener('resize', read);
        };
    }, [el, preferredTop, bottomGap]);

    return { ref, top };
}
