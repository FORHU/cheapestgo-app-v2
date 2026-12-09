'use client';

import { useQuery } from '@tanstack/react-query';
import { fetchPartnerBanner, type BannerSlot, type PartnerBanner } from '../api/banner.api';

/** api-v2 lets the browser keep an answer five minutes; asking again sooner would get the same one. */
const STALE_MS = 5 * 60 * 1000;

/**
 * The Traveloka banner api-v2 has for this visitor in a slot, and whether it has answered yet.
 * `banner` is null until it does, and for good when there is none or the call fails; `settled`
 * turns true either way. A banner is an extra, so nothing here shows an error or retries, and an
 * api-v2 without the endpoint (a 404) stays quiet too.
 */
export function usePartnerBanner(slot: BannerSlot): { banner: PartnerBanner | null; settled: boolean } {
    const { data, isPending } = useQuery({
        queryKey: ['partner-banner', slot],
        queryFn: () => fetchPartnerBanner(slot),
        staleTime: STALE_MS,
        retry: false,
    });
    return { banner: data?.banner ?? null, settled: !isPending };
}
