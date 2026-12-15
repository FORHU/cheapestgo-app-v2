'use client';

import { useEffect, useRef } from 'react';
import { useMediaQuery } from '@/shared/hooks/useMediaQuery';
import { useSupportWidget } from '@/features/support/lib/supportWidget.store';

/**
 * Below `lg`, where the bottom nav is and the launcher would otherwise float 92px up in the corner
 * (SupportWidget). The exact complement of Tailwind's `lg:`, so no width is in both or neither.
 */
const BELOW_LG = 'not all and (min-width: 1024px)';

/**
 * A spot in a page's own chrome for the support launcher, in place of its corner.
 *
 * For a page whose chrome fills the corner the launcher floats in. The search map is one: on a
 * phone its cards sit just above the bottom nav, so the launcher rides in the cards' control row
 * beside the fold arrow instead of keeping the cards raised to clear it.
 *
 * Only below `lg`. From `lg` up there is no bottom nav, the launcher drops to the screen's corner,
 * and nothing here renders.
 *
 * The spot keeps the launcher's size when the launcher is not in it — it goes back to the corner
 * while the chat is open, above the panel — so the row does not close up and reopen around it.
 */
export function SupportDock() {
    const belowLg = useMediaQuery(BELOW_LG);
    const ref = useRef<HTMLSpanElement>(null);
    const claimDock = useSupportWidget((s) => s.claimDock);
    const releaseDock = useSupportWidget((s) => s.releaseDock);

    useEffect(() => {
        const el = ref.current;
        if (!belowLg || !el) return;
        claimDock(el);
        return () => releaseDock(el);
    }, [belowLg, claimDock, releaseDock]);

    if (!belowLg) return null;
    return <span ref={ref} className="grid h-11 w-11 shrink-0 place-items-center" />;
}
