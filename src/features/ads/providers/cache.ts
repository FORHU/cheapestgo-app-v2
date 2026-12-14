/**
 * Fetched banner data, kept a while in the browser so a page with five slots, or the next page, does
 * not ask again for the same thing. api-v2 lets the browser keep its answer five minutes too
 * (`Cache-Control: private, max-age=300`); this also covers the slots of one page that ask at once,
 * which share a single request.
 */
export const BANNER_CACHE_MS = 10 * 60 * 1000;
/** A failed fetch is remembered a minute, so every slot on the page does not try it again. */
export const BANNER_FAILURE_MS = 60 * 1000;

const kept = new Map<string, { until: number; value: Promise<unknown> }>();

export function cachedBanners<T>(key: string, load: () => Promise<T>, now: () => number = Date.now): Promise<T> {
    const hit = kept.get(key);
    if (hit && hit.until > now()) return hit.value as Promise<T>;

    const value = load();
    kept.set(key, { until: now() + BANNER_CACHE_MS, value });
    value.catch(() => {
        // Still ours? A newer fetch may have taken the key since.
        if (kept.get(key)?.value === value) kept.set(key, { until: now() + BANNER_FAILURE_MS, value });
    });
    return value;
}

/** Forgets everything kept: for tests. */
export function clearBannerCache(): void {
    kept.clear();
}
