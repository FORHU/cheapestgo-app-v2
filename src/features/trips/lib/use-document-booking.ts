'use client';

import { useEffect, useState } from 'react';
import { useHydrated } from '@/shared/hooks/useHydrated';
import { http } from '@/shared/lib/http';
import type { AnyBooking } from '@/shared/types';
import { fetchBooking } from './bookings-api';

export function useDocumentBooking(id: string, initialBooking: AnyBooking | null) {
    const hydrated = useHydrated();
    const [booking, setBooking] = useState<AnyBooking | null>(null);
    const [fetchError, setFetchError] = useState('');
    const [isFetching, setIsFetching] = useState(!initialBooking);

    useEffect(() => {
        if (initialBooking) return;
        const request = new AbortController();
        async function load() {
            try {
                const found = await fetchBooking({ get: (path) => http.get(path, { signal: request.signal }) }, id);
                if (!request.signal.aborted) setBooking(found);
            } catch (error) {
                if (!request.signal.aborted) setFetchError(error instanceof Error ? error.message : 'Failed to load booking.');
            } finally {
                if (!request.signal.aborted) setIsFetching(false);
            }
        }
        void load();
        return () => request.abort();
    }, [id, initialBooking]);

    if (initialBooking) {
        // Booked flight times are instants displayed on the traveler's clock.
        return { booking: initialBooking, fetchError: '', isFetching: initialBooking.type === 'flight' && !hydrated };
    }
    return { booking, fetchError, isFetching };
}
