'use client';

import { useEffect, useState } from 'react';
import { autocompleteDestinations, type DestinationSuggestion } from '@/features/search/api/destinations.api';
import { POPULAR_AIRPORTS } from '@/features/search/lib/popular-airports';

/**
 * The airports a lounge search offers for what has been typed: the popular ones until two letters
 * are in, then api-v2's airport index (the one the flight search uses), as one end of the flight
 * bar's route offers them (`route-editor.tsx`). Debounced, and a slow answer for "ma" never lands
 * over the one for "man". Only places with a code: a lounge is at an airport.
 *
 * The index lists our own airports first, then places from Duffel that are not on api-v2's list
 * (city codes like TYO among them). api-v2 does not ask LoungePair about those, so the page says
 * it has no lounges for them.
 */
export function useAirportSuggestions(query: string): {
    /** Two letters or more: the index is being asked, not the popular list shown. */
    typed: boolean;
    offered: DestinationSuggestion[];
    loading: boolean;
} {
    const [results, setResults] = useState<DestinationSuggestion[]>([]);
    const [loading, setLoading] = useState(false);
    const typed = query.trim().length >= 2;

    useEffect(() => {
        if (!typed) { setResults([]); setLoading(false); return; }
        let live = true;
        setLoading(true);
        const ctl = new AbortController();
        const id = setTimeout(async () => {
            const found = await autocompleteDestinations(query, 'flights', undefined, ctl.signal);
            if (!live) return;
            // `null` is a lookup that failed or was dropped, not an answer: keep what is listed.
            if (found) setResults(found);
            setLoading(false);
        }, 200);
        return () => { live = false; ctl.abort(); clearTimeout(id); };
    }, [query, typed]);

    return { typed, offered: (typed ? results : POPULAR_AIRPORTS).filter(s => !!s.code), loading };
}
