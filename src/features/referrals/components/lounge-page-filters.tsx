'use client';

import React, { useId, useState } from 'react';
import { useTranslations } from 'next-intl';
import { SlidersHorizontal } from 'lucide-react';
import { CHIP } from '@/features/flights/components/flight-card-parts';
import { useTheme } from '@/shared/components/ThemeContext';
import { FilterRow, filtersPalette } from '@/shared/components/ui/filter-panel';
import { cn } from '@/shared/lib/cn';
import type { LoungeKind } from '../api/lounges.api';
import type { LoungeSort } from '../lib/lounge-filters';

export interface PriceLimitProps {
    low: number;
    high: number;
    step: number;
    value: number;
    format: (amount: number) => string;
    onChange: (amount: number) => void;
}

export interface LoungePageFiltersProps {
    sort: LoungeSort;
    onSort: (sort: LoungeSort) => void;
    /** The kinds at the airport. With fewer than two, none are offered. */
    kindOptions: { kind: LoungeKind; count: number }[];
    kinds: LoungeKind[];
    onKind: (kind: LoungeKind) => void;
    /** Every terminal at the airport. With fewer than two, neither they nor the sorting are offered. */
    options: { terminal: string; count: number }[];
    terminals: string[];
    onTerminal: (terminal: string) => void;
    /** Null when every pass costs the same. */
    limit: PriceLimitProps | null;
}

const SORTS = [
    { by: 'price', label: 'cheapest' },
    { by: 'terminal', label: 'byTerminal' },
] as const;

/** From `lg`: the panel beside the cards, in the flight and hotel sidebars' materials. */
export function LoungeFilterSidebar({ sort, onSort, kindOptions, kinds, onKind, options, terminals, onTerminal, limit }: LoungePageFiltersProps) {
    const t = useTranslations('flights.lounges.page');
    const tAll = useTranslations();
    const { theme } = useTheme();
    const palette = filtersPalette(theme);
    const heading = cn('mb-3 px-1 text-xs font-semibold tracking-[0.1em] uppercase', palette.muted);
    const row = 'h-11 px-4 text-sm font-medium';

    return (
        <aside
            aria-label={tAll('flights.results.filters')}
            className={cn('sticky top-24 hidden w-[260px] shrink-0 flex-col gap-7 rounded-[20px] px-4 py-6 lg:flex', palette.panel)}
        >
            {kindOptions.length > 1 && (
                <div>
                    <h2 className={heading}>{t('kind')}</h2>
                    <div className="flex flex-col gap-2">
                        {kindOptions.map(({ kind, count }) => (
                            <FilterRow
                                key={kind} palette={palette} className={row} label={tAll(`flights.lounges.kinds.${kind}`)} right={count}
                                active={kinds.includes(kind)} pressed={kinds.includes(kind)} onClick={() => onKind(kind)}
                            />
                        ))}
                    </div>
                </div>
            )}
            {options.length > 1 && (
                <>
                    <div>
                        <h2 className={heading}>{tAll('flights.filtersPanel.sortBy')}</h2>
                        <div className="flex flex-col gap-2">
                            {SORTS.map(({ by, label }) => (
                                <FilterRow
                                    key={by} palette={palette} className={row} label={t(label)}
                                    active={sort === by} pressed={sort === by} onClick={() => onSort(by)}
                                />
                            ))}
                        </div>
                    </div>
                    <div>
                        <h2 className={heading}>{t('terminal')}</h2>
                        <div className="flex flex-col gap-2">
                            {options.map(({ terminal, count }) => (
                                <FilterRow
                                    key={terminal} palette={palette} className={row} label={terminal} right={count}
                                    active={terminals.includes(terminal)} pressed={terminals.includes(terminal)}
                                    onClick={() => onTerminal(terminal)}
                                />
                            ))}
                        </div>
                    </div>
                </>
            )}
            {limit && (
                <div>
                    <h2 className={heading}>{t('pricePerPerson')}</h2>
                    <PriceLimit {...limit} label={t('upTo')} />
                </div>
            )}
        </aside>
    );
}

/** Below `lg`: the types and terminals as chips that scroll sideways, the sorting and the price behind "Filters". */
export function LoungeFilterChips({ sort, onSort, kindOptions, kinds, onKind, options, terminals, onTerminal, limit }: LoungePageFiltersProps) {
    const t = useTranslations('flights.lounges.page');
    const tAll = useTranslations();
    const panelId = useId();
    const [open, setOpen] = useState(false);
    const chip = (on: boolean) => cn(
        'h-11 shrink-0 rounded-full border px-4 text-sm font-semibold whitespace-nowrap outline-none focus-visible:ring-2 focus-visible:ring-blue-500',
        on
            ? cn('border-transparent bg-origin-border', CHIP)
            : 'border-slate-200 bg-white text-slate-700 dark:border-white/10 dark:bg-slate-900 dark:text-white',
    );

    return (
        <div role="group" aria-label={tAll('flights.results.filters')} className="flex flex-col gap-3 lg:hidden">
            {/* Out to the screen's edges, so a chip scrolling off does not stop short at the gutter. */}
            <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 py-0.5 sm:-mx-6 sm:px-6">
                <button
                    type="button"
                    onClick={() => setOpen(v => !v)}
                    aria-expanded={open}
                    aria-controls={open ? panelId : undefined}
                    className="flex h-11 shrink-0 items-center gap-2 rounded-full bg-slate-200 px-4 text-sm font-semibold text-slate-800 outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:bg-slate-800 dark:text-white"
                >
                    <SlidersHorizontal size={16} aria-hidden />
                    {tAll('flights.results.filters')}
                </button>
                {kindOptions.length > 1 && kindOptions.map(({ kind }) => (
                    <button
                        key={kind} type="button" onClick={() => onKind(kind)}
                        aria-pressed={kinds.includes(kind)} className={chip(kinds.includes(kind))}
                    >
                        {tAll(`flights.lounges.kinds.${kind}`)}
                    </button>
                ))}
                {options.length > 1 && options.map(({ terminal }) => (
                    <button
                        key={terminal} type="button" onClick={() => onTerminal(terminal)}
                        aria-pressed={terminals.includes(terminal)} className={chip(terminals.includes(terminal))}
                    >
                        {terminal}
                    </button>
                ))}
            </div>
            {open && (
                <div id={panelId} className="flex flex-col gap-3.5 rounded-2xl bg-white p-4 shadow-sm dark:bg-slate-900">
                    {options.length > 1 && (
                        <div className="flex flex-wrap gap-2">
                            {SORTS.map(({ by, label }) => (
                                <button key={by} type="button" onClick={() => onSort(by)} aria-pressed={sort === by} className={chip(sort === by)}>
                                    {t(label)}
                                </button>
                            ))}
                        </div>
                    )}
                    {limit && <PriceLimit {...limit} label={t('upToEach')} />}
                </div>
            )}
        </div>
    );
}

/** "Up to $35", and the slider that sets it. */
function PriceLimit({ label, low, high, step, value, format, onChange }: PriceLimitProps & { label: string }) {
    const id = useId();
    return (
        <div className="px-1">
            <label htmlFor={id} className="flex justify-between gap-3 text-sm text-slate-600 dark:text-slate-300">
                <span>{label}</span>
                <strong className="font-bold text-slate-900 tabular-nums dark:text-slate-50">{format(value)}</strong>
            </label>
            <input
                id={id}
                type="range"
                aria-label={label}
                aria-valuetext={format(value)}
                min={low}
                max={high}
                step={step}
                value={value}
                onChange={e => onChange(Number(e.target.value))}
                className="m-0 block h-11 w-full cursor-pointer accent-blue-600 dark:accent-blue-500"
            />
        </div>
    );
}
