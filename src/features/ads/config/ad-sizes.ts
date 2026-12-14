/**
 * The IAB banner sizes an ad slot takes. api-v2 keeps the same list (src/lib/recommendations/
 * banners.ts AD_SIZES) and answers a request by size only for these; keep the two in step.
 *
 *   728x90   leaderboard, desktop
 *   320x50   leaderboard, phone
 *   320x100  large mobile banner, and the billboard's phone form
 *   970x250  billboard, desktop
 *   300x250  medium rectangle
 *   300x600  half page, desktop only
 *
 * The phone sizes come first in every slot's thinking: AirangGo launches mobile-first.
 */
export const AD_SIZES = ['728x90', '320x50', '320x100', '970x250', '300x250', '300x600'] as const;
export type AdSize = (typeof AD_SIZES)[number];

/** Too tall for a phone's screen: a slot shows it from the desktop breakpoint only. */
export const DESKTOP_ONLY_SIZES: readonly AdSize[] = ['300x600'];

/** A size's width and height in pixels. */
export function dimensionsOf(size: AdSize): { width: number; height: number } {
    const [width, height] = size.split('x').map(Number);
    return { width, height };
}

/**
 * The page widths a slot changes size at, the site's own (Tailwind's `md` and `lg`): a phone is
 * under 768px, a tablet from 768px, a desktop from 1024px.
 */
export const AD_BREAKPOINTS = { tablet: 768, desktop: 1024 } as const;
export type AdBreakpoint = 'mobile' | 'tablet' | 'desktop';
export const AD_BREAKPOINT_NAMES: readonly AdBreakpoint[] = ['mobile', 'tablet', 'desktop'];

/**
 * The size a slot takes at each breakpoint, e.g. `{ desktop: '728x90', mobile: '320x50' }`. A
 * tablet takes the phone's size unless it names its own. A breakpoint with no size (or `null`)
 * shows nothing there.
 */
export interface AdSizeMap {
    mobile?: AdSize | null;
    tablet?: AdSize | null;
    desktop?: AdSize | null;
}

/** The size a slot shows at a breakpoint, or null where it shows nothing. */
export function sizeAt(sizes: AdSizeMap, breakpoint: AdBreakpoint): AdSize | null {
    const size = breakpoint === 'desktop' ? sizes.desktop
        : breakpoint === 'tablet' ? (sizes.tablet !== undefined ? sizes.tablet : sizes.mobile)
        : sizes.mobile;
    if (!size) return null;
    return breakpoint !== 'desktop' && DESKTOP_ONLY_SIZES.includes(size) ? null : size;
}
