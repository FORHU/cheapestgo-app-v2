'use client';

import { useDeclareChromeTone } from '@/shared/components/ChromeToneContext';

/**
 * Tells the app furniture (the bottom nav) that this screen is dark whatever the theme is, the
 * way the landing page is. A component of its own so a server page can say it.
 */
export function DarkChrome() {
    useDeclareChromeTone('dark');
    return null;
}
