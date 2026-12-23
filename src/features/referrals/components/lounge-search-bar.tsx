'use client';

import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { ChevronDown, ChevronLeft, MapPin, PlaneLanding, PlaneTakeoff, Users } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { useTheme } from '@/shared/components/ThemeContext';
import { cn } from '@/shared/lib/cn';
import { BarSheet, opensAsSheet } from '@/features/search/components/bar-sheet';
import { useAirportSuggestions } from '../hooks/useAirportSuggestions';
import { MAX_LOUNGE_PEOPLE, type LoungeSearch, type LoungeWay } from '../lib/lounges-page';

export type LoungeBarPanel = 'way' | 'airport' | 'people';

const PILL = cn(
    'flex h-11 min-w-0 cursor-pointer items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold text-slate-800 outline-none md:gap-2 md:px-4 md:text-sm',
    'transition-colors hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-blue-500 dark:text-slate-100 dark:hover:bg-white/10',
);
const MUTED = 'text-slate-500 dark:text-slate-400';
const POPOVER = cn(
    'absolute top-full left-0 z-40 mt-2 w-[min(360px,calc(100vw-2rem))] rounded-2xl p-3',
    'bg-white shadow-[0_12px_32px_rgba(15,23,42,0.18)] ring-1 ring-slate-200 dark:bg-slate-800 dark:ring-white/10',
);

/**
 * The lounges page's search: which way through the airport, which airport, and how many people.
 * Each is a button that opens its panel under it, or a sheet along the foot of a phone's screen.
 *
 * A change searches at once (a way or an airport picked; the people once they are Done), as a new
 * address, the way the flight results bar does. Opened from a flight, the page keeps its back arrow
 * here; a change in the bar makes it a lounge search of its own, which has none.
 *
 * Which panel is open is the page's, so its "Pick an airport" and "Change airport" can open the
 * airport one. With no airport yet, a way or people chosen is held for the airport picked after.
 */
export function LoungeSearchBar({
    airport, airportName, way, people, backHref, open, onOpen, onSearch,
}: {
    /** An IATA code; null before one is picked. */
    airport: string | null;
    /** "Manila (MNL)" once api-v2 has named the city; null until then. */
    airportName: string | null;
    way: LoungeWay;
    people: number;
    /** The flight search the page was opened from; null for a lounge search. */
    backHref: string | null;
    open: LoungeBarPanel | null;
    onOpen: (panel: LoungeBarPanel | null) => void;
    onSearch: (next: LoungeSearch & { airport: string }) => void;
}) {
    const t = useTranslations('search.lounges');
    const tPage = useTranslations('flights.lounges.page');
    const { theme } = useTheme();
    const wrapRef = useRef<HTMLDivElement>(null);
    const sheetRef = useRef<HTMLDivElement>(null);
    const [held, setHeld] = useState({ way, people });
    useEffect(() => setHeld({ way, people }), [way, people]);

    // Decided as a panel opens, never on the server, where none is open.
    const sheet = useMemo(() => open !== null && opensAsSheet(), [open]);

    useEffect(() => {
        if (!open) return;
        // A sheet is rendered into <body>, outside the bar; a press in it is not outside.
        const onDown = (e: MouseEvent) => {
            const target = e.target as Node;
            if (!wrapRef.current?.contains(target) && !sheetRef.current?.contains(target)) onOpen(null);
        };
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onOpen(null); };
        document.addEventListener('mousedown', onDown);
        document.addEventListener('keydown', onKey);
        return () => {
            document.removeEventListener('mousedown', onDown);
            document.removeEventListener('keydown', onKey);
        };
    }, [open, onOpen]);

    const search = (change: Partial<LoungeSearch>) => {
        const next = { airport: change.airport ?? airport, way: change.way ?? held.way, people: change.people ?? held.people };
        onOpen(null);
        if (!next.airport) {
            setHeld({ way: next.way, people: next.people });
            return;
        }
        if (next.airport === airport && next.way === way && next.people === people) return;
        onSearch({ ...next, airport: next.airport });
    };

    const toggle = (panel: LoungeBarPanel) => () => onOpen(open === panel ? null : panel);
    const shownWay = airport ? way : held.way;
    const shownPeople = airport ? people : held.people;

    const panels: Record<LoungeBarPanel, { title: string; body: React.ReactNode }> = {
        way: {
            title: t('wayQuestion'),
            body: <WayPanel way={shownWay} onPick={w => search({ way: w })} />,
        },
        airport: {
            title: t('airport'),
            body: <AirportPanel onPick={code => search({ airport: code })} />,
        },
        people: {
            title: t('howMany'),
            body: <PeoplePanel people={shownPeople} onDone={n => search({ people: n })} />,
        },
    };

    const trigger = (panel: LoungeBarPanel, icon: React.ReactNode, label: React.ReactNode, grow = false) => (
        <div className={cn('relative min-w-0', grow && 'flex-1')}>
            <button
                type="button"
                onClick={toggle(panel)}
                aria-haspopup="dialog"
                aria-expanded={open === panel}
                className={cn(PILL, grow && 'w-full', open === panel && 'bg-slate-100 dark:bg-white/10')}
            >
                <span aria-hidden className={cn('shrink-0', MUTED)}>{icon}</span>
                <span className="min-w-0 truncate">{label}</span>
                {/* Not on a phone, whose row has no room for three, as the flight bar's pills have none. */}
                <ChevronDown aria-hidden className={cn('size-4 shrink-0 max-md:hidden', MUTED)} />
            </button>
            {open === panel && !sheet && (
                <div role="dialog" aria-label={panels[panel].title} className={POPOVER}>
                    {panels[panel].body}
                </div>
            )}
        </div>
    );

    return (
        <div ref={wrapRef} className="flex items-center gap-2 md:gap-3">
            {backHref && (
                <Link
                    href={backHref}
                    aria-label={tPage('backToFlights')}
                    className="flex size-11 shrink-0 items-center justify-center rounded-full bg-white text-slate-700 shadow-sm transition-colors outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-blue-500 dark:bg-slate-800 dark:text-white dark:hover:bg-slate-700"
                >
                    <ChevronLeft size={20} aria-hidden />
                </Link>
            )}
            <div
                role="search"
                aria-label={tPage('searchBar')}
                className="flex min-w-0 flex-1 items-center gap-0.5 rounded-full bg-white p-1 shadow-sm md:max-w-[720px] md:gap-1 dark:bg-slate-800"
            >
                {trigger(
                    'way',
                    shownWay === 'in' ? <PlaneLanding className="size-4" /> : <PlaneTakeoff className="size-4" />,
                    t(shownWay === 'in' ? 'justLanded' : 'flyingOut'),
                )}
                {trigger(
                    'airport',
                    <MapPin className="size-4" />,
                    airport ? (
                        <>
                            {/* A phone has room for the code alone, as the flight bar gives it. */}
                            <span aria-hidden className="md:hidden">{airport}</span>
                            <span className="max-md:sr-only">{airportName ?? airport}</span>
                        </>
                    ) : (
                        <span className={MUTED}>{t('airport')}</span>
                    ),
                    true,
                )}
                {trigger(
                    'people',
                    <Users className="size-4" />,
                    <>
                        {/* The number alone beside the people icon on a phone, so the airport's
                            code keeps its room beside the back arrow; read in full. */}
                        <span aria-hidden className="md:hidden">{shownPeople}</span>
                        <span className="max-md:sr-only">{t('people', { count: shownPeople })}</span>
                    </>,
                )}
            </div>
            {open && sheet && (
                <BarSheet open title={panels[open].title} tone={theme === 'dark' ? 'dark' : 'light'} onClose={() => onOpen(null)} sheetRef={sheetRef}>
                    <div className="px-1 pb-2">{panels[open].body}</div>
                </BarSheet>
            )}
        </div>
    );
}

/** Through the airport on the way out, or having just landed there. */
function WayPanel({ way, onPick }: { way: LoungeWay; onPick: (way: LoungeWay) => void }) {
    const t = useTranslations('search.lounges');
    const options: { value: LoungeWay; icon: React.ReactNode; title: string; note: string }[] = [
        { value: 'out', icon: <PlaneTakeoff className="size-5" />, title: t('flyingOut'), note: t('flyingOutNote') },
        { value: 'in', icon: <PlaneLanding className="size-5" />, title: t('justLanded'), note: t('justLandedNote') },
    ];
    return (
        <div role="radiogroup" aria-label={t('wayQuestion')} className="flex flex-col gap-1">
            {options.map(o => (
                <button
                    key={o.value}
                    type="button"
                    role="radio"
                    aria-checked={way === o.value}
                    onClick={() => onPick(o.value)}
                    className={cn(
                        'flex min-h-14 w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-blue-500',
                        way === o.value ? 'bg-blue-50 dark:bg-blue-500/15' : 'hover:bg-slate-50 dark:hover:bg-white/5',
                    )}
                >
                    <span aria-hidden className={way === o.value ? 'text-blue-600 dark:text-blue-400' : MUTED}>{o.icon}</span>
                    <span className="min-w-0">
                        <span className="block text-sm font-semibold text-slate-900 dark:text-slate-50">{o.title}</span>
                        <span className={cn('block text-[13px]', MUTED)}>{o.note}</span>
                    </span>
                </button>
            ))}
        </div>
    );
}

/** An airport: the popular ones, then what the airport index finds for what is typed. */
function AirportPanel({ onPick }: { onPick: (code: string) => void }) {
    const t = useTranslations('search.lounges');
    const tAll = useTranslations();
    const listId = useId();
    const [query, setQuery] = useState('');
    const [active, setActive] = useState(-1);
    const { typed, offered, loading } = useAirportSuggestions(query);
    // A new list starts with nothing highlighted. By what it lists: the array itself is new each render.
    const listed = offered.map(s => s.code).join();
    useEffect(() => setActive(-1), [listed]);

    const onKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            const chosen = offered[active >= 0 ? active : 0];
            if (chosen?.code && (typed || active >= 0)) onPick(chosen.code);
            return;
        }
        if (!offered.length) return;
        if (e.key === 'ArrowDown') {
            e.preventDefault();
            setActive(i => (i + 1) % offered.length);
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActive(i => (i <= 0 ? offered.length : i) - 1);
        }
    };

    return (
        <div className="flex flex-col">
            <input
                value={query}
                onChange={e => { setQuery(e.target.value); setActive(-1); }}
                onKeyDown={onKeyDown}
                placeholder={tAll('search.cityAirportPlaceholder')}
                aria-label={t('airport')}
                role="combobox"
                aria-expanded={offered.length > 0}
                aria-controls={listId}
                aria-autocomplete="list"
                aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
                autoFocus
                className="mb-2 h-11 w-full rounded-xl bg-slate-100 px-3.5 text-[15px] text-slate-900 outline-none placeholder:text-slate-400 focus-visible:ring-2 focus-visible:ring-blue-500 dark:bg-slate-900 dark:text-slate-50 dark:placeholder:text-slate-500"
            />
            {!typed && <p className={cn('px-2 pt-1 pb-1 text-[11px] tracking-[0.13em] uppercase', MUTED)}>{tAll('search.popularAirports')}</p>}
            {typed && !loading && offered.length === 0 && (
                <p className={cn('px-2 py-3 text-[13px]', MUTED)}>{tAll('search.noAirportsMatch', { query: query.trim() })}</p>
            )}
            <ul role="listbox" id={listId} aria-label={t('airport')} className="max-h-[320px] overflow-y-auto">
                {offered.map((s, i) => (
                    <li
                        key={`${s.code}-${i}`}
                        id={`${listId}-${i}`}
                        role="option"
                        aria-selected={i === active}
                        // A click is enough: nothing closes when the field loses focus.
                        onClick={() => onPick(s.code!)}
                        onMouseEnter={() => setActive(i)}
                        className={cn(
                            'flex min-h-12 cursor-pointer items-center gap-3 rounded-xl px-2 py-1.5',
                            i === active && 'bg-slate-100 dark:bg-white/10',
                        )}
                    >
                        <span className="flex h-7 w-10 shrink-0 items-center justify-center rounded-md bg-slate-100 text-[11px] font-bold tracking-wide text-slate-700 dark:bg-white/10 dark:text-slate-200">
                            {s.code}
                        </span>
                        <span className="min-w-0">
                            <span className="block truncate text-[13px] font-semibold text-slate-900 dark:text-slate-50">{s.title}</span>
                            <span className={cn('block truncate text-[11px]', MUTED)}>{s.subtitle}</span>
                        </span>
                    </li>
                ))}
            </ul>
        </div>
    );
}

/** How many people, one to nine, drafted here and searched for once they are Done. */
function PeoplePanel({ people, onDone }: { people: number; onDone: (people: number) => void }) {
    const t = useTranslations('search.lounges');
    const tAll = useTranslations();
    const [count, setCount] = useState(people);
    const step = 'flex size-11 cursor-pointer items-center justify-center rounded-full border border-slate-300 text-lg font-semibold text-slate-800 outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:cursor-not-allowed disabled:opacity-30 dark:border-white/20 dark:text-slate-100';
    return (
        <div className="flex flex-col gap-4 p-1">
            <div className="flex items-center justify-between gap-4">
                <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-50">{t('peopleLabel')}</p>
                    <p className={cn('text-xs', MUTED)}>{t('peopleNote')}</p>
                </div>
                <div className="flex items-center gap-3">
                    <button type="button" aria-label={t('fewer')} disabled={count <= 1} onClick={() => setCount(n => Math.max(1, n - 1))} className={step}>−</button>
                    <span aria-live="polite" className="min-w-5 text-center text-lg font-bold text-slate-900 tabular-nums dark:text-slate-50">{count}</span>
                    <button type="button" aria-label={t('more')} disabled={count >= MAX_LOUNGE_PEOPLE} onClick={() => setCount(n => Math.min(MAX_LOUNGE_PEOPLE, n + 1))} className={step}>+</button>
                </div>
            </div>
            <button
                type="button"
                onClick={() => onDone(count)}
                className="h-11 w-full cursor-pointer rounded-full bg-linear-to-r from-blue-600 to-cyan-500 text-sm font-semibold text-white outline-none hover:brightness-110 focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2"
            >
                {tAll('landing.search.done')}
            </button>
        </div>
    );
}
