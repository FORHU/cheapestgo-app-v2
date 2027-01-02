import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { brandProfile } from '@/shared/lib/brand';
import { BRAND, BRAND_STOPS, brandHex, brandTheme } from '@/shared/lib/palette';

/**
 * AirangGo's purple is declared in a stylesheet, which no component test sees. These read the file:
 * that it touches AirangGo only, that it agrees with the hex handed to Mapbox and Stripe, and that
 * what it puts text on, or in, can still be read.
 */
const css = readFileSync(join(process.cwd(), 'src/app/brand-shopro.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selector, body]) => ({
    selectors: selector!.split(',').map((s) => s.trim()),
    vars: Object.fromEntries([...body!.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/g)].map(([, k, v]) => [k!, v!.trim()])),
}));
const ROOT = "html[data-accent='shopro']";
const rule = (selector: string) => rules.filter((r) => r.selectors.includes(selector)).map((r) => r.vars);

const light: Record<string, string> = Object.assign({}, ...rule(ROOT));
const dark: Record<string, string> = Object.assign({}, light, ...rule(`${ROOT}.dark`));
const themes = { light, dark };

function luminance(hex: string): number {
    const [r, g, b] = [1, 3, 5].map((i) => {
        const c = parseInt(hex.slice(i, i + 2), 16) / 255;
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}
function contrast(a: string, b: string): number {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (hi! + 0.05) / (lo! + 0.05);
}
const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ');

describe('which brand wears SHOPRO’s purple', () => {
    it('is AirangGo, and CheapestGo keeps its blue', () => {
        expect(brandProfile('AirangGo').accent).toBe('shopro');
        expect(brandProfile('CheapestGo').accent).toBe('blue');
        expect(brandProfile(undefined).accent).toBe('blue');
    });

    it('is the only one the stylesheet can reach: every selector asks for the attribute', () => {
        expect(rules.length).toBeGreaterThan(0);
        for (const { selectors } of rules) for (const s of selectors) expect(s.startsWith(ROOT)).toBe(true);
    });

    it('leaves CheapestGo’s own colours written in the palette, as what is painted without it', () => {
        expect(BRAND_STOPS).toEqual({ from: 'var(--brand-from,#2563eb)', to: 'var(--brand-to,#06b6d4)' });
        expect(BRAND.primary).toBe('var(--brand-primary,#3b82f6)');
        expect(BRAND.primaryStrong).toBe('var(--brand-primary-strong,#2563eb)');
        expect(BRAND.accent).toBe('var(--brand-accent,#60a5fa)');
        expect(brandTheme('light').link).toBe(BRAND.primaryStrong);
        expect(brandHex('blue', 'light')).toMatchObject({ from: '#2563eb', to: '#06b6d4', primary: '#3b82f6', link: '#2563eb' });
        expect(brandHex('blue', 'dark').link).toBe('#60a5fa');
    });
});

describe.each(['light', 'dark'] as const)('SHOPRO’s purple in the %s theme', (theme) => {
    const v = themes[theme];

    it('is SHOPRO’s own on a filled button', () => {
        expect(v['--color-blue-600']).toBe(theme === 'light' ? '#7040cf' : '#8454da');
        expect(v['--brand-from']).toBe(v['--color-blue-600']);
        expect(v['--brand-to']).toBe(v['--color-cyan-500']);
    });

    it('is the same purple in the hex Mapbox and Stripe are handed', () => {
        const hex = brandHex('shopro', theme);
        expect(hex.from).toBe(v['--brand-from']);
        expect(hex.to).toBe(v['--brand-to']);
        expect(hex.primary).toBe(v['--brand-primary']);
        expect(hex.link).toBe(theme === 'light' ? v['--brand-primary-strong'] : v['--brand-accent']);
        expect(hex.primaryWash.replace(/\s/g, '')).toBe(`rgba(${v['--brand-primary-rgb']!.replace(/\s/g, '')},0.18)`);
    });

    it('spells each colour the same way as channels', () => {
        expect(v['--brand-rgb']).toBe(channels(v['--brand-from']!));
        expect(v['--brand-primary-rgb']).toBe(channels(v['--brand-primary']!));
        expect(v['--brand-accent-rgb']).toBe(channels(v['--brand-accent']!));
        expect(v['--brand-glow-rgb']).toBe(channels(v['--brand-glow']!));
    });

    it('sets every variable the palette reads', () => {
        const read = [...Object.values(BRAND), ...Object.values(BRAND_STOPS)]
            .flatMap((value) => [...value.matchAll(/var\((--brand-[a-z-]+)/g)].map((m) => m[1]!));
        for (const name of read) expect(v[name], name).toBeTruthy();
    });

    // 4.5:1 is WCAG AA for text of any size.
    it('holds white text on a button, at rest and under the pointer', () => {
        for (const fill of ['--color-blue-600', '--color-blue-700', '--color-cyan-500', '--brand-from', '--brand-to', '--primary']) {
            expect(contrast('#ffffff', v[fill]!), fill).toBeGreaterThanOrEqual(4.5);
        }
    });

    it('can be read as a link or a label on the grounds the theme puts it on', () => {
        const pairs: [string, string][] = theme === 'light'
            ? [
                ...['#ffffff', '#f8fafc', '#f1f5f9', v['--color-blue-50']!].map((ground): [string, string] => ['--color-blue-600', ground]),
                ['--color-blue-700', v['--color-blue-100']!],
                ['--color-blue-800', v['--color-blue-50']!],
                ['--color-alabaster-accent', '#ffffff'],
            ]
            : ['#020617', '#0f172a', '#1e293b'].flatMap((ground) =>
                ['--color-blue-400', '--color-blue-300', '--color-blue-200', '--color-sky-400', '--color-sky-300',
                    '--color-obsidian-accent', '--brand-accent', '--brand-text-from'].map((name): [string, string] => [name, ground]));
        for (const [name, ground] of pairs) expect(contrast(v[name]!, ground), `${name} on ${ground}`).toBeGreaterThanOrEqual(4.5);
    });
});

describe('a blue that means something', () => {
    it('is given back to a booking’s status, so it is not the purple of a pending refund', () => {
        const kept = rule(`${ROOT} .keep-blue`)[0]!;
        // The steps the status badges are drawn in (FlightBookingCard).
        for (const step of ['100', '400', '700', '900']) {
            expect(kept[`--color-blue-${step}`], step).toBeTruthy();
            expect(kept[`--color-blue-${step}`]).not.toBe(light[`--color-blue-${step}`]);
        }
    });
});
