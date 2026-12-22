/**
 * The brand's logo, as every header, footer and sign-in screen draws it.
 *
 * jsdom lays nothing out, so these check what the browser is given to size the image with. That
 * is where it went wrong: the `height` attribute alone loses to Tailwind's `img { height: auto }`,
 * and the sign-in screen's logo came out 256px wide where 155 was meant.
 */

import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { BrandLogo } from './BrandLogo';
import { brandProfile } from '@/shared/lib/brand';

const art = brandProfile('CheapestGo').wordmark;

describe('BrandLogo', () => {
    it('sizes the image in CSS, which a class can still override', () => {
        render(<BrandLogo art={art} alt="CheapestGo" height={28} tone="onDark" />);
        const img = screen.getByRole('img', { name: 'CheapestGo' });

        expect(img.className).toContain('h-[var(--logo-h)]');
        expect(img.style.getPropertyValue('--logo-h')).toBe('28px');
        // The width follows from the declared size, so the two always agree.
        expect(img.getAttribute('width')).toBe('155');
        expect(img.style.aspectRatio).toBe('155 / 28');
    });

    it('lets a caller’s height class win over the default', () => {
        render(<BrandLogo art={art} alt="CheapestGo" height={32} tone="onDark" className="h-7 md:h-8" />);
        const img = screen.getByRole('img', { name: 'CheapestGo' });

        expect(img.className).toContain('h-7');
        expect(img.className).not.toContain('h-[var(--logo-h)]');
    });

    it('draws for a dark ground with the light-lettered file alone', () => {
        render(<BrandLogo art={art} alt="CheapestGo" height={20} tone="onDark" />);
        const imgs = screen.getAllByRole('img', { name: 'CheapestGo' });

        expect(imgs).toHaveLength(1);
        expect(imgs[0].getAttribute('src')).toContain('cheapestgo-wordmark-dark.png');
    });

    it('follows the theme with both files, one shown per theme', () => {
        render(<BrandLogo art={art} alt="CheapestGo" height={20} />);
        const [light, dark] = screen.getAllByRole('img', { name: 'CheapestGo' });

        expect(light.getAttribute('src')).toContain('cheapestgo-wordmark-light.png');
        expect(light.className).toContain('dark:hidden');
        expect(dark.getAttribute('src')).toContain('cheapestgo-wordmark-dark.png');
        expect(dark.className).toContain('dark:block');
    });
});
