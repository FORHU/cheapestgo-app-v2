import { z } from 'zod';
import { AD_SIZES } from './ad-sizes';

/**
 * Creatives for the campaigns whose partner has no banner API (Travelpayouts programmes: Klook,
 * Aviasales), set at build time in NEXT_PUBLIC_AD_CREATIVES: one line of JSON, the campaign's id
 * (config/adCampaigns.ts) to its creatives.
 *
 *   NEXT_PUBLIC_AD_CREATIVES='{"klook":[{"size":"300x250","href":"https://klook.tpm.lv/…","image":"https://…/klook-300x250.png","alt":"Klook tours and activities"}]}'
 *
 *   size    one of the IAB sizes (config/ad-sizes.ts): the image must be exactly that size
 *   href    the tracked link from the programme's dashboard, unchanged (it carries our marker)
 *   image   the creative as issued: an https link, or one kept in public/images/partners/. Never
 *           resized, cropped or re-encoded: programmes forbid altering their creatives
 *   alt     what it says, for screen readers
 *   locale  optional, the creative's language (en, ko, ja, zh): a page in that language shows it
 *           first. One without shows on any page
 *   id      optional, a name for it in the analytics events; the size otherwise
 *
 * A NEXT_PUBLIC_* value is in every visitor's bundle; these are tracked links that every visitor
 * sees anyway. An entry that does not parse is left out, with a warning in the browser console.
 */
export const PARTNER_IMAGES = '/images/partners/';

const https = (u: string) => {
    try {
        return new URL(u).protocol === 'https:';
    } catch {
        return false;
    }
};

const Creative = z.object({
    size:   z.enum(AD_SIZES),
    href:   z.string().trim().refine(https, 'must be an https link'),
    image:  z.string().trim().refine(u => https(u) || u.startsWith(PARTNER_IMAGES), `must be an https link or in ${PARTNER_IMAGES}`),
    alt:    z.string().trim().min(1).max(120),
    locale: z.string().trim().min(2).optional(),
    id:     z.string().trim().min(1).max(80).optional(),
}).strict();

export type StaticCreative = z.output<typeof Creative>;

/** NEXT_PUBLIC_AD_CREATIVES, read: each campaign's creatives that parse, and what could not be, one line each. */
export function parseAdCreatives(raw: string | undefined): {
    creatives: Record<string, StaticCreative[]>;
    problems: string[];
} {
    const creatives: Record<string, StaticCreative[]> = {};
    const problems: string[] = [];
    if (!raw?.trim()) return { creatives, problems };

    let value: unknown;
    try {
        // A value kept in single quotes, as an env file keeps one line of JSON, is read without them.
        const text = raw.trim();
        value = JSON.parse(text.startsWith("'") && text.endsWith("'") ? text.slice(1, -1) : text);
    } catch {
        return { creatives, problems: ['NEXT_PUBLIC_AD_CREATIVES is not JSON'] };
    }
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
        return { creatives, problems: ['NEXT_PUBLIC_AD_CREATIVES must map campaign ids to lists of creatives'] };
    }
    for (const [campaign, list] of Object.entries(value)) {
        if (!Array.isArray(list)) {
            problems.push(`${campaign}: not a list`);
            continue;
        }
        creatives[campaign] = list.flatMap((entry, i) => {
            const parsed = Creative.safeParse(entry);
            if (parsed.success) return [parsed.data];
            const issue = parsed.error.issues[0];
            problems.push(`${campaign}[${i}] left out: ${issue.path.join('.')}: ${issue.message}`);
            return [];
        });
    }
    return { creatives, problems };
}

// Read literally, so Next inlines it at build time like every NEXT_PUBLIC_* value.
const parsed = parseAdCreatives(process.env.NEXT_PUBLIC_AD_CREATIVES);
if (parsed.problems.length > 0 && typeof window !== 'undefined') {
    for (const problem of parsed.problems) console.warn(`[ads] ${problem}`);
}

export const AD_CREATIVES: Readonly<Record<string, readonly StaticCreative[]>> = parsed.creatives;
