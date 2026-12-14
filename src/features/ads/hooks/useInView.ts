'use client';

import { useEffect, useRef, useState, type RefObject } from 'react';
import { VIEWABLE_MS, VIEWABLE_SHARE } from '../lib/analytics';

/**
 * Whether the element has come within `margin` of the viewport yet: a slot fetches its banner only
 * then, so a slot below the fold costs nothing until the reader scrolls toward it. True from the
 * start where there is no IntersectionObserver to ask. Not watched while `active` is false (the
 * element is not on the page yet).
 */
export function useNearViewport(ref: RefObject<Element | null>, active = true, margin = '300px 0px'): boolean {
    const [near, setNear] = useState(false);
    useEffect(() => {
        if (near || !active) return;
        if (typeof IntersectionObserver === 'undefined') {
            setNear(true);
            return;
        }
        const el = ref.current;
        if (!el) return;
        const io = new IntersectionObserver(entries => {
            if (entries.some(e => e.isIntersecting)) setNear(true);
        }, { rootMargin: margin });
        io.observe(el);
        return () => io.disconnect();
    }, [ref, active, margin, near]);
    return near;
}

/**
 * For an element whose place moves after the first paint: true once that place has been seen below
 * the viewport, where something can open there without moving anything the reader sees. Watches a
 * marker with no height that stands in for it until then. True from the start when not `enabled`,
 * and where there is no IntersectionObserver to ask.
 */
export function useBelowFold(ref: RefObject<Element | null>, enabled: boolean): boolean {
    const [below, setBelow] = useState(!enabled);
    useEffect(() => {
        if (below) return;
        if (typeof IntersectionObserver === 'undefined') {
            setBelow(true);
            return;
        }
        const el = ref.current;
        if (!el) return;
        const io = new IntersectionObserver(entries => {
            if (entries.some(e => !e.isIntersecting && e.boundingClientRect.top >= (e.rootBounds?.bottom ?? window.innerHeight))) {
                setBelow(true);
            }
        });
        io.observe(el);
        return () => io.disconnect();
    }, [ref, below]);
    return below;
}

/**
 * Calls `onSeen` once the element has been at least half in view for a second, the IAB's viewable
 * impression; once per `key` (a new creative counts again). Never without an IntersectionObserver.
 */
export function useViewable(ref: RefObject<Element | null>, key: string | null, onSeen: () => void): void {
    const seen = useRef<string | null>(null);
    const latest = useRef(onSeen);
    latest.current = onSeen;

    useEffect(() => {
        const el = ref.current;
        if (!el || !key || seen.current === key || typeof IntersectionObserver === 'undefined') return;
        let timer: ReturnType<typeof setTimeout> | undefined;
        const io = new IntersectionObserver(entries => {
            const visible = entries.some(e => e.isIntersecting && e.intersectionRatio >= VIEWABLE_SHARE);
            if (visible && timer === undefined) {
                timer = setTimeout(() => {
                    seen.current = key;
                    latest.current();
                    io.disconnect();
                }, VIEWABLE_MS);
            } else if (!visible && timer !== undefined) {
                clearTimeout(timer);
                timer = undefined;
            }
        }, { threshold: [0, VIEWABLE_SHARE] });
        io.observe(el);
        return () => {
            clearTimeout(timer);
            io.disconnect();
        };
    }, [ref, key]);
}
