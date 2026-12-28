'use client';

import { useEffect, useState } from 'react';
import { sameOriginTarget } from '@/shared/lib/return-target';

/**
 * `?returnTo=…` for a link between the sign-in and sign-up pages, so switching between them keeps
 * where the person is going — such as back to account settings to connect SHOPRO. Read after
 * mount, so the server render and the first client render agree; empty when there is nowhere
 * to return to.
 */
export function useCarriedReturn(): string {
    const [suffix, setSuffix] = useState('');
    useEffect(() => {
        const query = new URLSearchParams(window.location.search);
        const back = sameOriginTarget(query.get('returnTo') ?? query.get('redirect'), window.location.origin);
        setSuffix(back === '/' ? '' : `?returnTo=${encodeURIComponent(back)}`);
    }, []);
    return suffix;
}
