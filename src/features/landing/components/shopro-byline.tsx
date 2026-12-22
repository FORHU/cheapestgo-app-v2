'use client';

import { cn } from '@/shared/lib/cn';
import { SHOPRO_URL, SHOPRO_WORDMARK } from '@/shared/config/shopro';

/**
 * "by SHOPRO", set after the brand's wordmark in the header of a brand that is a SHOPRO service
 * (`shoproService`), so the lockup reads "AirangGo by SHOPRO".
 *
 * The mark is secondary to the wordmark: its letters stand a little over half as tall as the
 * wordmark's. On the narrowest phones it gets smaller rather than leaving, so the lockup
 * still says whose service this is.
 *
 * `tone` is the header's. `onDark` is the landing page, whose header is over a dark ground in
 * either theme, so it always takes the logo drawn for a dark ground, as the wordmark beside it
 * does. `default` follows the theme by the same `dark` class the rest of the site uses.
 *
 * A link to SHOPRO's site once `SHOPRO_URL` is set; until then the mark alone.
 */
export function ShoproByline({ tone }: { tone: 'default' | 'onDark' }) {
    const mark = <ShoproMark tone={tone} />;
    return (
        // AirangGo's logo is artwork that runs to the edge of its box — the paper plane's tail
        // ends at its right side — so "by" stands 6px clear of it, a little less than the 8px
        // between "by" and the mark. (It used to tuck 6px back into the box, when the name was
        // set in type and the box ran about 14px past its "Go".) Moved down 2px so "by" and the
        // mark sit on the logo's baseline rather than its middle.
        <span className="flex shrink-0 translate-y-0.5 items-center gap-2 ml-1.5 max-[359px]:gap-1.5 max-[359px]:ml-1">
            <span
                className={cn(
                    'text-xs leading-none font-medium max-[359px]:text-[10px]',
                    tone === 'onDark' ? 'text-[#94a3b8]' : 'text-slate-500 dark:text-[#94a3b8]',
                )}
            >
                by
            </span>
            {SHOPRO_URL ? (
                <a href={SHOPRO_URL} aria-label="SHOPRO" className="flex shrink-0 items-center rounded-sm">
                    {mark}
                </a>
            ) : (
                mark
            )}
        </span>
    );
}

/**
 * The image's height. At 14px the mark's ink is 13px tall, 56% of the wordmark's 23px (the top
 * of its "G" to the foot of its "g", at the header's 44px). On the narrowest phones, 12px.
 */
const MARK_HEIGHT = 'h-[14px] max-[359px]:h-[12px]';

function ShoproMark({ tone }: { tone: 'default' | 'onDark' }) {
    const size = { width: SHOPRO_WORDMARK.width, height: SHOPRO_WORDMARK.height };
    if (tone === 'onDark') {
        return (
            // eslint-disable-next-line @next/next/no-img-element -- a small SVG, nothing for next/image to optimise
            <img src={SHOPRO_WORDMARK.dark} alt="SHOPRO" {...size} className={cn('block w-auto', MARK_HEIGHT)} />
        );
    }
    return (
        <>
            {/* eslint-disable-next-line @next/next/no-img-element -- a small SVG, nothing for next/image to optimise */}
            <img src={SHOPRO_WORDMARK.light} alt="SHOPRO" {...size} className={cn('block w-auto dark:hidden', MARK_HEIGHT)} />
            {/* eslint-disable-next-line @next/next/no-img-element -- a small SVG, nothing for next/image to optimise */}
            <img src={SHOPRO_WORDMARK.dark} alt="SHOPRO" {...size} className={cn('hidden w-auto dark:block', MARK_HEIGHT)} />
        </>
    );
}
