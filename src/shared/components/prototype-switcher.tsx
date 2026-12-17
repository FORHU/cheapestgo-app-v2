'use client';

import React, { useCallback, useEffect } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

/**
 * PROTOTYPE tooling — throwaway. The floating bar that flips a page between UI variants
 * (`?variant=`), with its arrows or the ← → keys. Never drawn on a production build. Delete it with
 * the last prototype that uses it (today: app/[locale]/flights/search/lounges-prototype.tsx).
 *
 * The page holds the variant in its own state (`onChange`); the bar also writes it to the URL with
 * `history.replaceState`, so a reload or a shared link opens the same one. (Next's router does not
 * follow `replaceState` on a page under next-intl's rewrites, so `useSearchParams` alone would not
 * see the change.)
 */
export function PrototypeSwitcher({ label, variants, current, onChange }: {
    label: string;
    variants: Array<{ key: string; name: string }>;
    current: string;
    onChange: (key: string) => void;
}) {
    const index = Math.max(0, variants.findIndex(v => v.key === current));

    const go = useCallback((step: number) => {
        const next = variants[(index + step + variants.length) % variants.length];
        onChange(next.key);
        const url = new URL(window.location.href);
        url.searchParams.set('variant', next.key);
        window.history.replaceState(window.history.state, '', url);
    }, [index, variants, onChange]);

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            const target = e.target as HTMLElement | null;
            if (target?.closest('input, textarea, select, [contenteditable="true"], [role="tablist"]')) return;
            if (e.key === 'ArrowLeft') go(-1);
            if (e.key === 'ArrowRight') go(1);
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [go]);

    if (process.env.NODE_ENV === 'production') return null;
    const shown = variants[index];

    return (
        <div
            role="toolbar"
            aria-label={`${label} variants`}
            className="fixed left-1/2 z-[80] flex -translate-x-1/2 items-center gap-1 rounded-full bg-slate-950 p-1 text-white shadow-xl ring-2 ring-fuchsia-500 bottom-[calc(env(safe-area-inset-bottom,0px)+140px)] lg:bottom-4"
        >
            <button type="button" onClick={() => go(-1)} aria-label="Previous variant" className="grid size-8 place-items-center rounded-full hover:bg-white/15">
                <ChevronLeft className="size-4" aria-hidden />
            </button>
            <span className="min-w-0 px-2 text-center text-[12px] leading-tight">
                <span className="block whitespace-nowrap text-[10px] font-semibold uppercase tracking-wide text-fuchsia-300">Prototype · {label}</span>
                <span className="block whitespace-nowrap font-semibold">
                    {shown.key} — {shown.name} <span className="font-normal text-white/60">({index + 1}/{variants.length})</span>
                </span>
            </span>
            <button type="button" onClick={() => go(1)} aria-label="Next variant" className="grid size-8 place-items-center rounded-full hover:bg-white/15">
                <ChevronRight className="size-4" aria-hidden />
            </button>
        </div>
    );
}
