import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { describe, it, expect } from 'vitest';

/**
 * Travelpayouts Drive can rewrite links and add blocks to any page it runs on. It is there only
 * so Travelpayouts can verify the site, so it is rendered by the landing page and nowhere else:
 * never on checkout, payment, booking, account or /admin pages (Grokbot spec, decision 8).
 * Putting it anywhere else should be a decision someone makes, not an import that slips in.
 */

const ROOT = process.cwd();

function sourceFiles(dir: string): string[] {
    return readdirSync(dir).flatMap((name) => {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) return sourceFiles(path);
        return /\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
    });
}

describe('Travelpayouts Drive placement', () => {
    it('is rendered by the landing page and nowhere else', () => {
        const users = sourceFiles(join(ROOT, 'src'))
            .filter((f) => !f.endsWith(`${sep}travelpayouts-drive.tsx`))
            .filter((f) => readFileSync(f, 'utf8').includes('TravelpayoutsDrive'))
            .map((f) => relative(ROOT, f).split(sep).join('/'));
        expect(users).toEqual(['src/app/[locale]/page.tsx']);
    });
});
