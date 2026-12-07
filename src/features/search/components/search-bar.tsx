'use client';

import { useLocale, useTranslations } from 'next-intl';
import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Hotel, MapPin, Search } from 'lucide-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { autocompleteDestinations, type DestinationSuggestion } from '../api/destinations.api';
import { exactDestination } from '../lib/stay-destination';
import { sortPalette } from './search-chrome';

/**
 * Four states, per the design:
 *
 *   inactive  — 'Where to next? Try "Phuket Town"...'   nothing searched yet
 *   selected  — empty field, caret, suggestions          focused
 *   searching — "Searching..."                           a search is in flight
 *   searched  — "Gangnam District | …"                   the current search
 *
 * Every state but `selected` renders muted text, so those three drive the
 * placeholder and leave the value empty. Focus deliberately clears the summary
 * rather than seeding the field with it: the design's selected state is an
 * empty bar, and typing over a long summary is worse anyway.
 *
 * A property suggestion carries its catalogue ID through to submission.
 */
export function SearchBar({
    summary, searching, theme, proximity, onSubmit,
}: {
    summary: string; searching: boolean; theme: 'light' | 'dark';
    proximity?: { lat: number; lng: number };
    onSubmit: (name: string, destination?: DestinationSuggestion) => void;
}) {
    const tAll = useTranslations();
    const [focused, setFocused] = useState(false);
    const [activeIndex, setActiveIndex] = useState(-1);
    const wrapRef = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLInputElement>(null);
    const dark = theme === 'dark';
    const p = sortPalette(theme);
    const muted = dark ? 'rgba(245,245,245,0.55)' : 'rgba(17,17,17,0.45)';
    /** Ties the input to its suggestion list for screen readers. Generated, not
     *  a constant: the id has to be unique if two bars ever share a page. */
    const listboxId = useId();

    const locale = useLocale();
    const client = useQueryClient();
    const [query, setQuery] = useState('');
    const [debounced, setDebounced] = useState('');
    const generation = useRef(0);
    useEffect(() => {
        const timer = setTimeout(() => setDebounced(query.trim()), 250);
        return () => clearTimeout(timer);
    }, [query]);
    useEffect(() => () => { generation.current++; }, []);
    const lookup = (text: string) => ({
        queryKey: ['stay-destinations', locale, text, proximity],
        staleTime: 300_000,
        retry: false as const,
        queryFn: async ({ signal }: { signal: AbortSignal }) => {
            const rows = await autocompleteDestinations(text, 'hotels', locale, signal, proximity);
            if (!rows) throw new Error('Destination lookup failed');
            return rows;
        },
    });
    const result = useQuery({ ...lookup(debounced), enabled: focused && debounced.length >= 2 });
    const current = debounced === query.trim();
    const suggesting = focused && query.trim().length >= 2 && (!current || result.isFetching);

    const state = focused ? 'selected' : searching ? 'searching' : summary ? 'searched' : 'inactive';
    const placeholder =
        state === 'searching' ? 'Searching...' :
        state === 'searched'  ? summary :
        state === 'inactive'  ? 'Where to next? Try "Phuket Town"...' : '';

    const suggestions = focused && current ? result.data ?? [] : [];

    const close = useCallback(() => {
        setFocused(false);
        setActiveIndex(-1);
        generation.current++;
        setQuery('');
    }, []);

    // Click-away closes the panel. Focus alone is not enough: picking a
    // suggestion uses mousedown, which fires before blur.
    useEffect(() => {
        if (!focused) return;
        const onDown = (e: MouseEvent) => {
            if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) close();
        };
        document.addEventListener('mousedown', onDown);
        return () => document.removeEventListener('mousedown', onDown);
    }, [focused, close]);

    const submit = (name: string, destination?: DestinationSuggestion) => {
        const trimmed = name.trim();
        if (!trimmed) return;
        inputRef.current?.blur();
        close();
        onSubmit(trimmed, destination);
    };

    const onKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === 'Escape') { inputRef.current?.blur(); close(); return; }
        if (!suggestions.length) return;
        if (e.key === 'ArrowDown') {
            e.preventDefault();
            setActiveIndex(i => (i + 1) % suggestions.length);
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActiveIndex(i => (i <= 0 ? suggestions.length : i) - 1);
        }
    };

    return (
        // Grows into the toolbar's free space but stops short of hogging it —
        // the design keeps the controls that follow close to the field. The cap
        // only applies once the bar is one row (`lg`); below that the field has
        // a row of its own and fills it, so dates sit at the row's end.
        //
        // A zero basis, so it is only ever the leftover width: with `auto` the
        // input's own default width counted, and on a phone narrower than about
        // 340px that pushed dates off the field's row onto one of its own.
        <div ref={wrapRef} className="relative min-w-0 lg:max-w-[470px]" style={{ flex: '1 1 0%' }}>
            <form
                onSubmit={async (e) => {
                    e.preventDefault();
                    const picked = activeIndex >= 0 ? suggestions[activeIndex] : undefined;
                    if (picked) return submit(picked.title, picked);
                    const text = query.trim();
                    if (!text) return;
                    if (text.length < 2) return submit(text);
                    const version = generation.current;
                    try {
                        const rows = await client.fetchQuery(lookup(text));
                        if (version !== generation.current) return;
                        const exact = exactDestination(text, rows);
                        if (exact) submit(exact.title, exact);
                        else if (!rows.some(s => s.type === 'hotel')) submit(text);
                    } catch { /* Keep the field open so the guest can retry. */ }
                }}
                // Shorter and smaller-typed on a phone than on the desktop bar it
                // shares a component with. The field used to be the taller of the
                // two — 44px against 40px — which put the single widest control on
                // the screen where there is least room for it.
                className="flex h-9 items-center gap-2 rounded-full px-3.5 md:h-10 md:gap-3 md:px-[18px]"
                style={{
                    background: p.field,
                    border: `1px solid ${p.border}`,
                    boxShadow: focused
                        ? `0 0 0 2px ${dark ? 'rgba(255,255,255,0.18)' : 'rgba(17,17,17,0.14)'}`
                        : 'none',
                    transition: 'box-shadow .15s',
                }}
            >
                <button type="submit" aria-label={tAll('search.steps.searchStays')}
                    onClick={() => { if (!focused) inputRef.current?.focus(); }}
                    className="flex h-full shrink-0 items-center" style={{ color: muted }}>
                    <Search size={14} className="md:size-4" />
                </button>
                <input
                    ref={inputRef}
                    value={focused ? query : ''}
                    onChange={(e) => { generation.current++; setQuery(e.target.value); setActiveIndex(-1); }}
                    onFocus={() => setFocused(true)}
                    onKeyDown={onKeyDown}
                    placeholder={placeholder}
                    aria-label={tAll('search.hotelsPlaceholder')}
                    aria-expanded={suggestions.length > 0}
                    aria-controls={suggestions.length ? listboxId : undefined}
                    aria-activedescendant={suggestions[activeIndex] ? `${listboxId}-${activeIndex}` : undefined}
                    aria-autocomplete="list"
                    role="combobox"
                    className="flex-1 min-w-0 bg-transparent outline-none text-[12px] md:text-[14px]"
                    style={{ color: p.text, caretColor: p.text }}
                />
                {focused && suggesting && (
                    <span className="animate-spin shrink-0" style={{
                        width: 13, height: 13, borderRadius: '50%',
                        border: `1.5px solid ${p.border}`, borderTopColor: p.text,
                    }} />
                )}
            </form>

            {focused && current && result.isError && <button className="absolute top-full z-50 rounded bg-white p-2 text-slate-900" type="button" onClick={() => result.refetch()}>{tAll('common.retry')}</button>}
            <AnimatePresence>
                {suggestions.length > 0 && (
                    <motion.ul
                        initial={{ opacity: 0, y: -6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        transition={{ duration: 0.12 }}
                        role="listbox"
                        id={listboxId}
                        className="absolute left-0 right-0 z-50 overflow-hidden"
                        style={{
                            top: '100%', marginTop: 8, borderRadius: 18,
                            background: p.menu, border: `1px solid ${p.border}`,
                            boxShadow: p.shadow,
                        }}
                    >
                        {suggestions.map((r, i) => (
                            <li key={r.id ?? `${r.type}-${r.title}-${r.subtitle}-${i}`} id={`${listboxId}-${i}`} role="option" aria-selected={i === activeIndex}>
                                <button
                                    type="button"
                                    // mousedown, not click: the input's blur would
                                    // otherwise tear the list down first.
                                    onMouseDown={(e) => { e.preventDefault(); submit(r.title, r); }}
                                    onMouseEnter={() => setActiveIndex(i)}
                                    className="flex w-full items-center gap-3 text-left"
                                    style={{
                                        padding: '11px 18px', fontSize: 13,
                                        color: p.text,
                                        opacity: i === activeIndex ? 1 : 0.75,
                                        background: i === activeIndex ? p.hover : 'transparent',
                                        cursor: 'pointer',
                                    }}
                                >
                                    {r.type === 'hotel' ? <Hotel size={14} /> : <MapPin size={14} />}
                                    <span className="min-w-0"><span className="block truncate">{r.title}</span><small className="block truncate">{r.subtitle}</small></span>
                                </button>
                            </li>
                        ))}
                    </motion.ul>
                )}
            </AnimatePresence>
        </div>
    );
}
