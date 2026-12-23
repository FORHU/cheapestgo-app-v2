'use client';

import type { CSSProperties } from 'react';
import Image from 'next/image';
import type { BrandArt } from '@/shared/lib/brand';
import { cn } from '@/shared/lib/cn';

/**
 * A brand's drawn wordmark (`BrandProfile.wordmark`), in the file made for the ground under it.
 *
 * `onDark` is for a surface that is dark in either theme — the landing page — and takes the art
 * drawn for a dark ground. `default` follows the theme: both files, one shown per theme by the
 * same `dark` class the rest of the site uses. The theme is that class on <html>, not the
 * browser's own preference, so a `<picture>` with a media query could not make the choice.
 *
 * `height` is the drawn height in pixels and what the file is fetched at (and twice it, for a
 * sharp screen). `className` may set a different height per breakpoint; keep `height` at the
 * largest of them so the fetched file is never the smaller one. The width always follows the
 * height, from the file's own aspect ratio.
 */
export function BrandLogo({ art, alt, height, tone = 'default', className }: {
    art:        BrandArt;
    /** The brand's name: the image is the only place the name is written. */
    alt:        string;
    height:     number;
    tone?:      'default' | 'onDark';
    className?: string;
}) {
    const width = Math.round((height * art.width) / art.height);
    const props = {
        width,
        height,
        style: {
            // The drawn height in CSS, not left to the `height` attribute: Tailwind's base styles
            // give every img `height: auto`, which beats the attribute, and the logo then came
            // out at the size of whichever file the browser fetched — 256px wide where 155 was
            // meant. Through a variable rather than an inline `height`, so a `className` height
            // still wins.
            '--logo-h': `${height}px`,
            // The width from the declared size rather than the fetched file's own: a resized
            // file's height is rounded, so its proportions are a hair off, and the width came out
            // a pixel wider than declared — which next/image reports as an image squashed on
            // one side.
            aspectRatio: `${width} / ${height}`,
        } as CSSProperties,
    };
    const sized = 'h-[var(--logo-h)] w-auto';
    if (tone === 'onDark') {
        return <Image src={art.dark} alt={alt} {...props} className={cn('block', sized, className)} />;
    }
    return (
        <>
            <Image src={art.light} alt={alt} {...props} className={cn('block dark:hidden', sized, className)} />
            <Image src={art.dark} alt={alt} {...props} className={cn('hidden dark:block', sized, className)} />
        </>
    );
}
