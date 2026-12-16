'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { cn } from '@/shared/lib/cn';

/** Cards a list of flight offers shows at first, and how many more each "Show More" adds. */
export const SHOW_MORE_STEP = 10;

/**
 * How many of a list's `total` cards are shown: ten, then ten more for each "Show More". Back to
 * ten when `resetKey` changes (a new search, sort or filter), so a new list starts at its top.
 *
 * The list's element goes on `listRef`, with its cards (`<article>`) as its direct children: after
 * "Show More", focus moves to the first card it added, so a keyboard or screen reader user carries
 * on reading where the new cards start rather than at a button that has moved below them, or at
 * nothing once the last group is in and the button is gone.
 */
export function useShowMore(total: number, resetKey: unknown) {
    const [count, setCount] = useState(SHOW_MORE_STEP);
    const listRef = useRef<HTMLDivElement>(null);
    const focusAt = useRef<number | null>(null);

    useEffect(() => { setCount(SHOW_MORE_STEP); }, [resetKey]);

    const shown = Math.min(count, total);

    useEffect(() => {
        const at = focusAt.current;
        if (at === null) return;
        focusAt.current = null;
        const card = listRef.current?.querySelectorAll<HTMLElement>(':scope > article')[at];
        if (!card) return;
        card.tabIndex = -1;
        card.focus({ preventScroll: true });
    }, [shown]);

    const showMore = () => {
        focusAt.current = shown;
        setCount(Math.min(shown + SHOW_MORE_STEP, total));
    };

    return { shown, showMore, listRef };
}

/** "Show More (N remaining)" under a list of flight offers; nothing once every card is shown. */
export function ShowMoreButton({ shown, total, onClick, className }: {
    shown: number;
    total: number;
    onClick: () => void;
    className?: string;
}) {
    const t = useTranslations('flights.results');
    const remaining = total - shown;
    if (remaining <= 0) return null;
    return (
        <div className={cn('flex justify-center', className)}>
            {/* The hotel results' "Show more", at a tappable height. */}
            <button
                type="button"
                onClick={onClick}
                className="min-h-11 rounded-full bg-linear-to-r from-blue-600 to-cyan-500 px-6 py-2.5 text-xs font-bold text-white transition-[transform,filter] hover:brightness-110 active:scale-95"
            >
                {t('showMore', { count: remaining })}
            </button>
        </div>
    );
}
