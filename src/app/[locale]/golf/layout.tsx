import React from 'react';
import { notFound } from 'next/navigation';
import { golfVisible } from '@/shared/lib/features';

/**
 * Golf's front door, closed where golf is not on sale.
 *
 * Here rather than in each page because it has to cover the whole subtree: the list, a course,
 * its booking form and a booking's own page today, and whatever is added later without anyone
 * remembering this rule. A layout is the one place a route tree can be shut in full.
 *
 * `notFound` rather than a redirect, because on these deployments the page genuinely is not
 * there: a redirect would tell a crawler the address moved and leave `/golf` in an index,
 * while 404 lets it drop. Removing the tab and the stage only stops people *finding* golf;
 * this is what stops them reaching it by typing the address or following an old link.
 *
 * Nothing under here is deleted or disabled — on staging the same tree serves normally, which
 * is the point.
 */
export default function GolfLayout({ children }: { children: React.ReactNode }) {
    if (!golfVisible()) notFound();
    return <>{children}</>;
}
