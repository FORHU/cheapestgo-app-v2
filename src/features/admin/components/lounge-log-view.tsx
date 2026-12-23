'use client';

import { Fragment, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { ChevronDown, ChevronRight, RefreshCw } from 'lucide-react';
import { Badge } from '@/shared/components/ui/badge';
import { Button } from '@/shared/components/ui/button';
import { Skeleton } from '@/shared/components/ui/skeleton';
import { cn } from '@/shared/lib/cn';
import { adminLoungesApi, type DropReason, type LoungeFetch, type LoungeLogAnswer } from '@/features/admin/api/lounge-log.api';

/**
 * Every fetch from LoungePair in the last 15 minutes (api-v2 lib/lounges/fetchLog.ts): which airport,
 * whether it answered, each lounge kept and each offer dropped, and why. Nothing older exists:
 * LoungePair's terms forbid storing their data, so api-v2 keeps the log 15 minutes and no longer.
 * An airport answered from api-v2's cache is not fetched, so it is not here.
 */

/** How often an open page asks again. */
export const REFRESH_MS = 30_000;

const REASONS: Record<DropReason, string> = {
    unreadable: 'Unreadable',
    unknown_kind: 'Unknown kind',
    no_id: 'No id',
    no_name: 'No name',
    bad_link: 'Not a LoungePair link',
    duplicate: 'Duplicate',
};

const SETTINGS = {
    loungepair: { label: 'Live', variant: 'success' },
    mock: { label: 'Mock', variant: 'warning' },
    off: { label: 'Off', variant: 'secondary' },
} as const;

/** 15:02:07, in the viewer's own time. */
const clock = (iso: string) => new Date(iso).toLocaleTimeString('en-GB', { hour12: false });

const money = (price: { amount: number; currency: string } | null) => (price ? `${price.currency} ${price.amount}` : '—');

const isProblem = (f: LoungeFetch) => f.outcome === 'failed' || f.dropped.length > 0;

export function LoungeLogView() {
    const [answer, setAnswer] = useState<LoungeLogAnswer | null>(null);
    const [failed, setFailed] = useState(false);
    const [loading, setLoading] = useState(true);
    const [problemsOnly, setProblemsOnly] = useState(false);
    const [airport, setAirport] = useState('');
    const [open, setOpen] = useState<string | null>(null);

    const load = useCallback(async () => {
        setLoading(true);
        try {
            setAnswer(await adminLoungesApi.log());
            setFailed(false);
        } catch {
            setFailed(true);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        void load();
        const id = window.setInterval(() => void load(), REFRESH_MS);
        return () => window.clearInterval(id);
    }, [load]);

    const fetches = useMemo(() => answer?.fetches ?? [], [answer]);
    const shown = useMemo(() => {
        const code = airport.trim().toUpperCase();
        return fetches.filter(f => (!problemsOnly || isProblem(f)) && f.airport.startsWith(code));
    }, [fetches, problemsOnly, airport]);

    return (
        <div className="flex flex-col gap-6">
            <header className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex flex-col gap-1">
                    <h1 className="text-2xl font-bold text-slate-900 sm:text-3xl dark:text-slate-50">LoungePair</h1>
                    <p className="text-sm text-slate-500 dark:text-slate-400">
                        Every fetch from LoungePair in the last 15 minutes. Entries are deleted after 15 minutes, as
                        LoungePair&apos;s terms require.
                    </p>
                    {answer && <ProviderState provider={answer.provider} />}
                </div>
                <Button size="sm" variant="outline" onClick={() => void load()} disabled={loading}>
                    <RefreshCw className={cn('size-4', loading && 'animate-spin')} aria-hidden />
                    Refresh
                </Button>
            </header>

            {failed && answer && <p className="text-sm text-rose-600 dark:text-rose-400">Couldn&apos;t refresh the log.</p>}

            {!answer ? (
                failed ? (
                    <div className="flex flex-col items-start gap-3 rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
                        <p>Couldn&apos;t load the log.</p>
                        <Button size="sm" variant="outline" onClick={() => void load()}>Try again</Button>
                    </div>
                ) : (
                    <Skeleton className="h-40 w-full" />
                )
            ) : !answer.available ? (
                <Notice>The log isn&apos;t available because Redis isn&apos;t connected. The server log still has every line.</Notice>
            ) : fetches.length === 0 ? (
                <Notice>No fetches in the last 15 minutes. Airports answered from the cache aren&apos;t fetched again.</Notice>
            ) : (
                <>
                    <div className="grid grid-cols-3 gap-2.5">
                        <Stat id="fetches" label="Fetches" value={fetches.length} />
                        <Stat id="failed" label="Failed fetches" value={fetches.filter(f => f.outcome === 'failed').length} />
                        <Stat id="dropped" label="Offers dropped" value={fetches.reduce((n, f) => n + f.dropped.length, 0)} />
                    </div>

                    <div className="flex flex-wrap items-center gap-4 text-sm">
                        <label className="flex items-center gap-2">
                            <input type="checkbox" checked={problemsOnly} onChange={e => setProblemsOnly(e.target.checked)} className="size-4" />
                            Problems only
                        </label>
                        <label className="flex items-center gap-2">
                            Airport
                            <input
                                value={airport}
                                onChange={e => setAirport(e.target.value)}
                                placeholder="DXB"
                                className="w-24 rounded-md border border-slate-200 bg-white px-2 py-1 uppercase dark:border-slate-700 dark:bg-slate-900"
                            />
                        </label>
                    </div>

                    {shown.length === 0 ? (
                        <Notice>Nothing matches these filters.</Notice>
                    ) : (
                        <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
                            <table className="w-full min-w-[760px] text-left text-sm">
                                <thead className="bg-slate-50 text-xs text-slate-500 dark:bg-slate-900 dark:text-slate-400">
                                    <tr>
                                        <th className="px-3 py-2 font-semibold">Airport</th>
                                        <th className="px-3 py-2 font-semibold">Time</th>
                                        <th className="px-3 py-2 font-semibold">Result</th>
                                        <th className="px-3 py-2 text-right font-semibold">Kept</th>
                                        <th className="px-3 py-2 text-right font-semibold">Dropped</th>
                                        <th className="px-3 py-2 text-right font-semibold">ms</th>
                                        <th className="px-3 py-2 font-semibold">Error</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {shown.map(f => {
                                        const expanded = open === f.id;
                                        return (
                                            <Fragment key={f.id}>
                                                <tr className="border-t border-slate-100 align-top dark:border-slate-800">
                                                    <td className="px-3 py-2">
                                                        <button
                                                            type="button"
                                                            aria-expanded={expanded}
                                                            aria-label={`Show ${f.airport}`}
                                                            onClick={() => setOpen(expanded ? null : f.id)}
                                                            className="inline-flex items-center gap-1 font-mono font-semibold"
                                                        >
                                                            {expanded ? <ChevronDown className="size-4" aria-hidden /> : <ChevronRight className="size-4" aria-hidden />}
                                                            {f.airport}
                                                        </button>
                                                        {f.city && <span className="ml-2 text-slate-500 dark:text-slate-400">{f.city}</span>}
                                                    </td>
                                                    <td className="px-3 py-2 font-mono text-[12px] text-slate-500 tabular-nums">{clock(f.at)}</td>
                                                    <td className="px-3 py-2">
                                                        {f.outcome === 'failed' ? <Badge variant="destructive">Failed</Badge> : <Badge variant="success">Answered</Badge>}
                                                        {f.mode === 'mock' && <Badge variant="outline" className="ml-1">Mock</Badge>}
                                                    </td>
                                                    <td className="px-3 py-2 text-right tabular-nums">{f.lounges.length}</td>
                                                    <td className={cn('px-3 py-2 text-right tabular-nums', f.dropped.length > 0 && 'font-semibold text-rose-600 dark:text-rose-400')}>{f.dropped.length}</td>
                                                    <td className="px-3 py-2 text-right tabular-nums">{f.ms}</td>
                                                    <td className="px-3 py-2 text-[12px] text-rose-600 dark:text-rose-400">{f.error}</td>
                                                </tr>
                                                {expanded && (
                                                    <tr className="bg-slate-50/60 dark:bg-slate-900/40">
                                                        <td colSpan={7} className="px-3 py-3">
                                                            <FetchDetail fetch={f} />
                                                        </td>
                                                    </tr>
                                                )}
                                            </Fragment>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}
                </>
            )}
        </div>
    );
}

function ProviderState({ provider }: { provider: LoungeLogAnswer['provider'] }) {
    const setting = SETTINGS[provider.setting];
    return (
        <div className="mt-1 flex flex-wrap items-center gap-2 text-sm">
            <Badge variant={setting.variant}>{setting.label}</Badge>
            {provider.setting === 'loungepair' && (
                <span className={provider.configured ? 'text-slate-500 dark:text-slate-400' : 'font-semibold text-rose-600 dark:text-rose-400'}>
                    {provider.configured ? 'Credentials set' : 'Credentials missing'}
                </span>
            )}
            {provider.pausedUntil && <Badge variant="destructive">Paused until {clock(provider.pausedUntil)}</Badge>}
        </div>
    );
}

function Stat({ id, label, value }: { id: string; label: string; value: number }) {
    return (
        <div data-testid={`stat-${id}`} className="rounded-lg border border-slate-200/80 bg-white p-4 dark:border-slate-800 dark:bg-slate-950">
            <p className="text-xs text-slate-500 dark:text-slate-400">{label}</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-50">{value}</p>
        </div>
    );
}

function Notice({ children }: { children: ReactNode }) {
    return (
        <p className="rounded-lg border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
            {children}
        </p>
    );
}

function FetchDetail({ fetch }: { fetch: LoungeFetch }) {
    return (
        <div data-testid={`fetch-${fetch.id}`} className="grid gap-4 md:grid-cols-2">
            <section>
                <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">Kept ({fetch.lounges.length})</h3>
                {fetch.lounges.length === 0 ? (
                    <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">None</p>
                ) : (
                    <ul className="mt-1 space-y-1 text-sm">
                        {fetch.lounges.map(l => (
                            <li key={l.id} className="flex flex-wrap gap-x-3">
                                <span className="font-medium text-slate-900 dark:text-slate-100">{l.name}</span>
                                <span className="text-slate-500 dark:text-slate-400">{l.kind}</span>
                                <span className="text-slate-500 dark:text-slate-400">{l.terminal ?? '—'}</span>
                                <span className="font-mono tabular-nums">{money(l.price)}</span>
                            </li>
                        ))}
                    </ul>
                )}
            </section>
            <section>
                <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">Dropped ({fetch.dropped.length})</h3>
                {fetch.dropped.length === 0 ? (
                    <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">None</p>
                ) : (
                    <ul className="mt-1 space-y-1 text-sm text-rose-700 dark:text-rose-300">
                        {fetch.dropped.map((d, i) => (
                            <li key={`${d.id ?? 'none'}-${i}`} className="flex flex-wrap gap-x-3">
                                <span className="font-medium">{d.name ?? 'No name'}</span>
                                <span>{d.detail ? `${REASONS[d.reason]}: ${d.detail}` : REASONS[d.reason]}</span>
                            </li>
                        ))}
                    </ul>
                )}
            </section>
        </div>
    );
}
