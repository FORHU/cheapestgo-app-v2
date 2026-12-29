import React from 'react';
import { notFound } from 'next/navigation';
import { loungesVisible } from '@/shared/lib/features';

/**
 * Lounges' front door, closed where lounges are not shown (`NEXT_PUBLIC_SHOW_LOUNGES`), by golf's
 * rule (`golf/layout.tsx`): hiding the Lounges tab and the home page's face only stops people
 * finding the page; this stops them reaching it by its address or an old link. `notFound` rather
 * than a redirect, because on those deployments the page genuinely is not there.
 */
export default function LoungesLayout({ children }: { children: React.ReactNode }) {
    if (!loungesVisible()) notFound();
    return <>{children}</>;
}
