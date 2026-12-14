/**
 * The images transactional email points at must exist in `public/`.
 *
 * api-v2 renders confirmation emails with an absolute `${SITE_URL}/<file>` logo, so the file is
 * served by *this* app, not by the one that names it. `cheapestgo-favico.png` only ever existed
 * in v1's `public/`; the moment the apex moved to v2 on 2026-11-19, every confirmation email on
 * both storefronts carried a broken logo, and nothing noticed for three weeks — nothing fetches
 * what an email links to.
 *
 * Source of truth for the list is `BRAND_ICONS` in api-v2's `src/lib/email/templates.ts`. The
 * two repos deploy separately, so this cannot import it; adding a brand there means adding its
 * file here, and this test is what says so out loud.
 */

import { existsSync, readFileSync } from 'fs';
import { join } from 'path';
import { describe, expect, it } from 'vitest';

const PUBLIC = join(process.cwd(), 'public');

/** file → the brand whose email asks for it. */
const EMAIL_ICONS: Record<string, string> = {
    'cheapestgo-favico.png': 'CheapestGo',
    'Airang_Fav.png':        'AirangGo',
};

describe('assets transactional email depends on', () => {
    for (const [file, brand] of Object.entries(EMAIL_ICONS)) {
        it(`serves ${file} for ${brand}`, () => {
            expect(existsSync(join(PUBLIC, file)), `public/${file} is missing — ${brand} email logos will 404`).toBe(true);
        });

        // Rendered into a 26x26 box with border-radius:13px, i.e. a circle. A non-square source
        // is squashed rather than cropped, which looks like a mistake in every inbox.
        it(`${file} is square, so the circular crop does not squash it`, () => {
            const png = readFileSync(join(PUBLIC, file));
            expect(png.subarray(1, 4).toString('latin1'), `${file} is not a PNG`).toBe('PNG');
            expect(png.readUInt32BE(16), `${file} width/height differ`).toBe(png.readUInt32BE(20));
        });
    }
});
