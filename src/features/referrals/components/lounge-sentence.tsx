'use client';

import React, { useCallback, useEffect, useId, useRef, useState, useTransition } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { useRouter } from '@/i18n/navigation';
import { BRAND } from '@/shared/lib/palette';
import { useSearchStore } from '@/shared/stores/search.store';
import { FILL, GoPill, NotePanel, PROSE, SearchMiniIcon, Slot, Token, leadingMark, useProseWidth } from '@/features/search/components/prose-parts';
import { homeAirport } from '@/features/search/lib/popular-airports';
import { useAirportSuggestions } from '../hooks/useAirportSuggestions';
import { MAX_LOUNGE_PEOPLE, loungeSearchHref, type LoungeWay } from '../lib/lounges-page';

type Panel = 'way' | 'airport' | 'people' | null;

/** An airport as the sentence holds it: its code for the address, its name for the sentence. */
interface Picked {
    code: string;
    title: string;
}

/** "Manila (MNL)" → "MNL", or nothing. */
const codeOf = (title: string): string | undefined => /\(([A-Z]{3})\)$/.exec(title)?.[1];

const SECTION_LABEL: React.CSSProperties = {
    fontSize: '11px', fontWeight: 700, letterSpacing: '.08em', textTransform: 'uppercase',
    color: 'rgba(241,245,249,0.42)', marginBottom: '10px',
};
const MUTED: React.CSSProperties = { fontSize: '13px', color: 'rgba(241,245,249,0.6)', padding: '4px 10px 14px' };

/**
 * The Lounges tab's search, in the landing page's search bar: "Lounges [before flying out of]
 * [Manila (MNL)] for [1 person]." GO opens `/lounges` for that airport, that way through it and
 * that many people (`loungeSearchHref`).
 *
 * Built from the sentence parts in `prose-parts.tsx`, as golf's search was before it became steps;
 * the bar draws the tabs above it and declares the keyframes its tokens use.
 *
 * The airport is filled in from the start, so GO can be one tap: the one the visitor's last flight
 * search left from, else the one for the page's language, as the flight search starts from it.
 */
export function LoungeSentence() {
    const t = useTranslations('search.lounges');
    const tAll = useTranslations();
    const locale = useLocale();
    const router = useRouter();

    const [way, setWay] = useState<LoungeWay>('out');
    const [airport, setAirport] = useState<Picked>(() => {
        const home = homeAirport(locale);
        return { code: home.code!, title: home.title };
    });
    const [airportTouched, setAirportTouched] = useState(false);
    const [people, setPeople] = useState(1);
    const [panel, setPanel] = useState<Panel>(null);
    const [query, setQuery] = useState('');
    const [searching, startSearch] = useTransition();
    const [hint, setHint] = useState(true);

    const proseRef = useRef<HTMLDivElement>(null);

    // The airport the last flight search left from, once the browser's store is readable: after
    // mount, so the server and the first client render agree, and never over one picked here.
    const lastOrigin = useSearchStore(s => s.flightState.flights[0]?.origin?.title ?? null);
    useEffect(() => {
        const code = lastOrigin && codeOf(lastOrigin);
        if (code && !airportTouched) setAirport({ code, title: lastOrigin });
    }, [lastOrigin, airportTouched]);

    // A press anywhere outside the sentence closes its panel; the hint stops nagging after a while.
    useEffect(() => {
        const close = (e: MouseEvent) => {
            // On a phone the open panel is a sheet in <body>, outside the sentence.
            if ((e.target as Element).closest?.('.imm-note')) return;
            if (proseRef.current && !proseRef.current.contains(e.target as Node)) setPanel(null);
        };
        document.addEventListener('mousedown', close);
        const hintT = setTimeout(() => setHint(false), 6000);
        return () => {
            document.removeEventListener('mousedown', close);
            clearTimeout(hintT);
        };
    }, []);

    const open = useCallback((name: Exclude<Panel, null>) => (e: React.MouseEvent) => {
        e.stopPropagation();
        setPanel(p => (p === name ? null : name));
        setQuery('');
        setHint(false);
    }, []);

    const pickWay = (next: LoungeWay) => {
        setWay(next);
        setPanel(null);
    };

    const pickAirport = (next: Picked) => {
        setAirport(next);
        setAirportTouched(true);
        setQuery('');
        setPanel(null);
    };

    const go = (e: React.MouseEvent) => {
        e.stopPropagation();
        if (searching) return;
        setPanel(null);
        startSearch(() => router.push(loungeSearchHref({ airport: airport.code, way, people })));
    };

    const wayValue = t(way === 'in' ? 'wayIn' : 'wayOut');
    const peopleValue = t('people', { count: people });
    const width = useProseWidth(proseRef, [wayValue, airport.title, peopleValue]);

    // Each connective's leading comma rides in the slot before it, so it never starts a line.
    const [airportMark, airportLead] = leadingMark(t('atAirport'));
    const [peopleMark, peopleLead] = leadingMark(t('forPeople'));

    return (
        <>
            <div ref={proseRef} style={PROSE}>
                {t('lead')}
                {' '}

                <Slot>
                    <Token filled hint={hint} order={0} onClick={open('way')}>{wayValue}</Token>
                    {airportMark}
                    {panel === 'way' && (
                        <NotePanel width="320px" extra={{ maxHeight: 'none' }}>
                            <WayChoice way={way} onPick={pickWay} />
                        </NotePanel>
                    )}
                </Slot>

                {airportLead}

                <Slot>
                    <Token filled hint={hint} order={1} onClick={open('airport')}>{airport.title}</Token>
                    {peopleMark}
                    {panel === 'airport' && (
                        <NotePanel>
                            <AirportChoice query={query} onQueryChange={setQuery} onPick={pickAirport} />
                        </NotePanel>
                    )}
                </Slot>

                {peopleLead}

                <Slot>
                    <Token filled hint={false} order={2} onClick={open('people')}>{peopleValue}</Token>
                    {'.'}
                    {panel === 'people' && (
                        <NotePanel width="280px" extra={{ maxHeight: 'none' }}>
                            <div style={{ fontWeight: 700, fontSize: '15px', fontFamily: 'var(--font-sans)', marginBottom: '18px' }}>
                                {t('howMany')}
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                <div>
                                    <div style={{ fontWeight: 600, fontSize: '13px', color: '#f1f5f9' }}>{t('peopleLabel')}</div>
                                    <div style={{ fontSize: '11px', color: 'rgba(241,245,249,0.45)' }}>{t('peopleNote')}</div>
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                                    <Stepper label="−" aria={t('fewer')} disabled={people <= 1} onClick={() => setPeople(n => Math.max(1, n - 1))} />
                                    <div style={{ fontSize: '18px', fontWeight: 800, minWidth: '20px', textAlign: 'center', fontFamily: 'var(--font-sans)', color: '#f1f5f9' }}>{people}</div>
                                    <Stepper label="+" aria={t('more')} disabled={people >= MAX_LOUNGE_PEOPLE} onClick={() => setPeople(n => Math.min(MAX_LOUNGE_PEOPLE, n + 1))} />
                                </div>
                            </div>
                        </NotePanel>
                    )}
                </Slot>
            </div>

            <GoPill
                onClick={go}
                searching={searching}
                shake={false}
                width={width}
                label={tAll('landing.search.go')}
                searchingLabel={t('searching')}
            />
        </>
    );
}

/** The people panel's round − / + button, as golf's. */
function Stepper({ label, aria, disabled, onClick }: { label: string; aria: string; disabled: boolean; onClick: () => void }) {
    return (
        <button
            type="button"
            aria-label={aria}
            onClick={(e) => { e.stopPropagation(); onClick(); }}
            disabled={disabled}
            style={{
                width: 'var(--imm-step,36px)', height: 'var(--imm-step,36px)', borderRadius: '50%', border: 'none', background: FILL, boxShadow: BRAND.gradientShadow,
                fontSize: '18px', fontWeight: 600, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center',
                cursor: disabled ? 'not-allowed' : 'pointer', opacity: disabled ? 0.3 : 1,
            }}
        >{label}</button>
    );
}

/** Flying out of the airport, or just landed there. */
function WayChoice({ way, onPick }: { way: LoungeWay; onPick: (way: LoungeWay) => void }) {
    const t = useTranslations('search.lounges');
    const options: { value: LoungeWay; title: string; note: string }[] = [
        { value: 'out', title: t('flyingOut'), note: t('flyingOutNote') },
        { value: 'in', title: t('justLanded'), note: t('justLandedNote') },
    ];
    return (
        <>
            <div style={SECTION_LABEL}>{t('wayQuestion')}</div>
            <div role="radiogroup" aria-label={t('wayQuestion')} style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                {options.map(o => (
                    <button
                        key={o.value}
                        type="button"
                        role="radio"
                        aria-checked={way === o.value}
                        className="imm-row"
                        onClick={(e) => { e.stopPropagation(); onPick(o.value); }}
                        style={{
                            display: 'block', width: '100%', textAlign: 'left', padding: '10px', border: 'none', cursor: 'pointer',
                            color: '#f1f5f9', fontFamily: 'var(--font-sans)', borderRadius: '14px',
                            background: way === o.value ? 'rgba(var(--brand-accent-rgb,96,165,250),0.16)' : 'transparent',
                        }}
                    >
                        <div style={{ fontWeight: 600, fontSize: '14px' }}>{o.title}</div>
                        <div style={{ fontSize: '12px', color: 'rgba(241,245,249,0.6)', marginTop: '1px' }}>{o.note}</div>
                    </button>
                ))}
            </div>
        </>
    );
}

/** A field, and the airports for what is typed in it (`useAirportSuggestions`). */
function AirportChoice({ query, onQueryChange, onPick }: {
    query: string;
    onQueryChange: (v: string) => void;
    onPick: (airport: Picked) => void;
}) {
    const t = useTranslations('search.lounges');
    const tAll = useTranslations();
    const listId = useId();
    const [active, setActive] = useState(-1);
    const { typed, offered, loading } = useAirportSuggestions(query);
    // A new list starts with nothing highlighted. By what it lists: the array itself is new each render.
    const listed = offered.map(s => s.code).join();
    useEffect(() => setActive(-1), [listed]);

    const pick = (i: number) => {
        const s = offered[i];
        if (s?.code) onPick({ code: s.code, title: s.title });
    };

    const onKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            if (typed || active >= 0) pick(active >= 0 ? active : 0);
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
        <>
            {/* Held at the top while the airports scroll under it, as golf's course filter is: in a
                phone's sheet with the keyboard up, a field that scrolled away could not be seen. */}
            <div style={{ position: 'sticky', top: 0, zIndex: 1, background: '#0f172a', display: 'flex', alignItems: 'center', gap: '10px', borderBottom: '1.5px solid rgba(255,255,255,0.14)', paddingTop: '6px', paddingBottom: '10px', marginBottom: '18px' }}>
                <span style={{ display: 'flex', color: 'rgba(241,245,249,0.42)', flexShrink: 0 }}><SearchMiniIcon /></span>
                <input
                    type="text"
                    value={query}
                    onChange={(e) => { onQueryChange(e.target.value); setActive(-1); }}
                    onKeyDown={onKeyDown}
                    placeholder={tAll('search.cityAirportPlaceholder')}
                    aria-label={t('airport')}
                    role="combobox"
                    aria-expanded={offered.length > 0}
                    aria-controls={listId}
                    aria-autocomplete="list"
                    aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
                    autoFocus
                    style={{ border: 'none', outline: 'none', background: 'transparent', fontSize: '15px', flex: 1, color: '#f1f5f9', fontFamily: 'var(--font-sans)' }}
                />
            </div>

            {!typed && <div style={SECTION_LABEL}>{tAll('search.popularAirports')}</div>}
            {typed && !loading && offered.length === 0 && (
                <div style={MUTED}>{tAll('search.noAirportsMatch', { query: query.trim() })}</div>
            )}
            <ul role="listbox" id={listId} aria-label={t('airport')} style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: '2px' }}>
                {offered.map((s, i) => (
                    <li
                        key={`${s.code}-${i}`}
                        id={`${listId}-${i}`}
                        role="option"
                        aria-selected={i === active}
                        className="imm-row"
                        onClick={(e) => { e.stopPropagation(); pick(i); }}
                        onMouseEnter={() => setActive(i)}
                        style={{
                            display: 'flex', alignItems: 'center', gap: '12px', padding: '10px', cursor: 'pointer', borderRadius: '14px',
                            background: i === active ? 'rgba(255,255,255,.07)' : 'transparent',
                        }}
                    >
                        <span style={{ flexShrink: 0, width: '40px', height: '28px', borderRadius: '6px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '11px', fontWeight: 700, letterSpacing: '.04em', background: 'rgba(255,255,255,.1)', color: '#f1f5f9' }}>
                            {s.code}
                        </span>
                        <span style={{ flex: 1, minWidth: 0 }}>
                            <span style={{ display: 'block', fontWeight: 600, fontSize: '14px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{s.title}</span>
                            <span style={{ display: 'block', fontSize: '12px', color: 'rgba(241,245,249,0.6)', marginTop: '1px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{s.subtitle}</span>
                        </span>
                    </li>
                ))}
            </ul>
        </>
    );
}
