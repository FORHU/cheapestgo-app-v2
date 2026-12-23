'use client';

import type { CSSProperties } from 'react';
import { BrandLogo } from '@/shared/components/BrandLogo';
import { useBrandName, useBrandProfile } from '@/shared/components/BrandProvider';
import { cn } from '@/shared/lib/cn';

/**
 * How much of the box the logo fills.
 *
 * Every caller sized its box for the name as it used to be set in type, whose letters ran from
 * the top of the capitals to the foot of the "g" over 52% of the box's height (23px at 44). Both
 * brands' logos run over 72% of theirs (224 of 312px), so drawn at the box's full height they
 * would come out about 40% larger than the space each caller left for them. At 72% the letters
 * stand as tall as the typeset name's did.
 *
 * A class written out in full, because Tailwind only builds the classes it finds spelled out in
 * the source.
 */
const ART_FILL_CLASS = 'h-[72%]';

/**
 * The brand's logo (`BrandProfile.wordmark`), centred in a box `height` pixels high.
 *
 * `className` sizes the box, so a caller can change its height per breakpoint
 * (`h-8 sm:h-10`); `height` is the box's height where no class says otherwise.
 *
 * `tone` is the ground's: `onDark` for the landing page, which is dark whatever the theme, and
 * takes the logo drawn for a dark ground; `default` follows the theme, for a page that is light
 * in light mode.
 */
export function LogoWordmark({ height = 24, className, tone = 'onDark' }: {
    height?: number;
    className?: string;
    tone?: 'default' | 'onDark';
}) {
    // The brand being shown, not the one the build was made for — the two differ on a
    // deployment with the brand preview on.
    const name = useBrandName();
    const { wordmark: art } = useBrandProfile();
    return (
        // The height through a variable rather than an inline `height`: an inline style beats
        // every class, and `className` has to be able to size the box per breakpoint.
        <span
            className={cn('inline-flex shrink-0 items-center h-[var(--logo-box)]', className)}
            style={{ '--logo-box': `${height}px` } as CSSProperties}
        >
            <BrandLogo
                art={art}
                alt={name}
                tone={tone}
                // The box's height, not the art's: a little more file than is drawn, and the
                // declared size then differs from the drawn one on both sides. Declared at the
                // drawn height, the height would round back to it and the width would not,
                // which next/image reports as an image squashed on one side.
                height={height}
                className={ART_FILL_CLASS}
            />
        </span>
    );
}
