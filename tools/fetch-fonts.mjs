/**
 * Refresh the self-hosted copies of the four families in src/app/fonts.
 *
 *   node tools/fetch-fonts.mjs
 *
 * These were served by next/font/google until 2026-12-15, when that loader — which fetches
 * each family's CSS from fonts.googleapis.com *during* the build — started failing on the
 * GitHub runners' egress IPs and took every deploy down with it. A build must not depend on
 * a third party being reachable, so the files are committed and `next/font/local` serves them.
 *
 * Only the latin subset, which is all `subsets: ['latin']` ever asked Google for. Google
 * serves all four as variable fonts, so one file covers each family's whole weight range;
 * the ranges here must stay in step with the `weight` given in src/app/layout.tsx.
 */

import { writeFileSync, mkdirSync } from 'node:fs';

// Google serves woff2 only to a UA it believes supports it.
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 '
         + '(KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

const FAMILIES = [
    { query: 'Plus+Jakarta+Sans:ital,wght@0,200..800;1,200..800', name: 'PlusJakartaSans' },
    { query: 'JetBrains+Mono:ital,wght@0,100..800;1,100..800',    name: 'JetBrainsMono'   },
    { query: 'Fredoka:wght@300..700',                             name: 'Fredoka'         },
    { query: 'Open+Sans:ital,wght@0,300..800;1,300..800',         name: 'OpenSans'        },
];

const DIR = new URL('../src/app/fonts/', import.meta.url);

const get = (url) => fetch(url, { headers: { 'User-Agent': UA } });

mkdirSync(DIR, { recursive: true });

for (const { query, name } of FAMILIES) {
    const res = await get(`https://fonts.googleapis.com/css2?family=${query}&display=swap`);
    if (!res.ok) throw new Error(`${name}: css2 answered ${res.status}`);
    const css = await res.text();

    // Every @font-face is preceded by a /* subset */ comment naming what it covers.
    let written = 0;
    for (const block of css.split('/*').slice(1)) {
        if (block.slice(0, block.indexOf('*/')).trim() !== 'latin') continue;
        const url = block.match(/url\((https:\/\/[^)]+\.woff2)\)/)?.[1];
        if (!url) continue;
        const file = `${name}${/font-style:\s*italic/.test(block) ? '-Italic' : ''}.woff2`;
        const bytes = Buffer.from(await get(url).then(r => r.arrayBuffer()));
        // woff2 begins "wOF2". Anything else means Google served a page, not a font.
        if (bytes.subarray(0, 4).toString('latin1') !== 'wOF2') throw new Error(`${file}: not a woff2`);
        writeFileSync(new URL(file, DIR), bytes);
        console.log(file.padEnd(30), `${(bytes.length / 1024).toFixed(1)} KiB`);
        written++;
    }
    if (written === 0) throw new Error(`${name}: no latin face in the css2 response`);
}
