'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { cn } from '@/shared/lib/cn';
import { env } from '@/shared/lib/env';

/**
 * Who took a photo api-v2 found for us, shown beside it.
 *
 * Google's Places terms require a Places photo to be shown with its author's credit, and Commons
 * photos are licensed on condition that the author and licence are named. api-v2 answers the credit
 * for the very query an image asked for (`/photos/destination/credit`, `/photos/poi?…&full=true`),
 * as plain data, so nothing here renders anyone else's markup.
 */
export interface PhotoCreditData {
    name:    string;
    url:     string | null;
    source:  'google' | 'wikimedia';
    license: string | null;
}

/** Where to ask for the credit of an image api-v2 serves; null for any other image (ours, a supplier's). */
export function photoCreditUrl(src: string | null | undefined): { url: string; kind: 'destination' | 'poi' } | null {
    if (!src) return null;
    let url: URL;
    try {
        const base = typeof window !== 'undefined' ? window.location.origin : (env.NEXT_PUBLIC_SITE_URL || 'https://cheapestgo.com');
        url = new URL(src, base);
    } catch {
        return null;
    }
    if (url.pathname.endsWith('/photos/destination')) {
        url.pathname = `${url.pathname}/credit`;
        url.searchParams.delete('fallback');
        return { url: url.toString(), kind: 'destination' };
    }
    if (url.pathname.endsWith('/photos/poi') && !url.searchParams.has('photo_reference')) {
        url.searchParams.set('full', 'true');
        return { url: url.toString(), kind: 'poi' };
    }
    return null;
}

const isCredit = (v: unknown): v is PhotoCreditData =>
    !!v && typeof v === 'object' && typeof (v as PhotoCreditData).name === 'string' && (v as PhotoCreditData).name.length > 0
    && ((v as PhotoCreditData).source === 'google' || (v as PhotoCreditData).source === 'wikimedia');

/** One request per credit for the page's life: several cards often show the same photo. */
const asked = new Map<string, Promise<PhotoCreditData | null>>();

function fetchCredit(target: { url: string; kind: 'destination' | 'poi' }): Promise<PhotoCreditData | null> {
    let pending = asked.get(target.url);
    if (!pending) {
        pending = fetch(target.url)
            .then((r) => (r.ok ? r.json() : null))
            .then((body: { credit?: unknown; photoCredit?: unknown } | null) => {
                const credit = target.kind === 'destination' ? body?.credit : body?.photoCredit;
                return isCredit(credit) ? credit : null;
            })
            .catch(() => {
                asked.delete(target.url); // a failed request may be asked again later
                return null;
            });
        asked.set(target.url, pending);
    }
    return pending;
}

/** The credit for an image, once api-v2 has answered; null for an image that needs none. */
export function usePhotoCredit(src: string | null | undefined): PhotoCreditData | null {
    const [credit, setCredit] = useState<PhotoCreditData | null>(null);
    const target = photoCreditUrl(src)?.url ?? null;
    useEffect(() => {
        setCredit(null);
        const t = photoCreditUrl(src);
        if (!t) return;
        let live = true;
        fetchCredit(t).then((c) => { if (live) setCredit(c); });
        return () => { live = false; };
    }, [target]); // eslint-disable-line react-hooks/exhaustive-deps
    return credit;
}

/** "Photo: Ana Reyes · Google Maps", "Photo: Jo Cruz, CC BY-SA 4.0 · Wikimedia Commons". */
export function useCreditLine(credit: PhotoCreditData | null): string | null {
    const t = useTranslations('photoCredit');
    if (!credit) return null;
    if (credit.source === 'google') return t('google', { name: credit.name });
    return credit.license ? t('wikimedia', { name: credit.name, license: credit.license }) : t('wikimediaNoLicense', { name: credit.name });
}

/**
 * The credit line for an image, in a small dark label over the photo's corner by default. Plain text:
 * the cards it sits on are links and buttons already, and a link inside one is not allowed.
 */
export function PhotoCredit({ src, className, overlay = true }: {
    src: string | null | undefined;
    className?: string;
    /** On the photo, in a dark label; or as a plain line of text beside it. */
    overlay?: boolean;
}) {
    const line = useCreditLine(usePhotoCredit(src));
    if (!line) return null;
    return (
        <span
            title={line}
            className={cn(
                'block truncate leading-tight',
                overlay
                    ? 'pointer-events-none absolute right-1.5 bottom-1.5 z-10 max-w-[90%] rounded bg-black/55 px-1.5 py-0.5 text-[10px] text-white/90'
                    : 'text-[10px] text-slate-500 dark:text-slate-400',
                className,
            )}
        >
            {line}
        </span>
    );
}
