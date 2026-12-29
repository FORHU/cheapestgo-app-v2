/**
 * Pure helpers for the checkout page.
 *
 * The page itself (`src/app/[locale]/checkout/page.tsx`) is a single client
 * component that also loads Stripe and the router; this is the part worth
 * pinning down with a test, so it lives out here where a test can reach it
 * without dragging the whole page in.
 */

// ─── Stay dates, as the summary card prints them ──────────────────────────────

/**
 * The stay's dates and length in the site's language, as the summary card prints them:
 * `January 8 – 10, 2027 (2 nights)` in English, `2027년 1월 8일~10일 (2박)` in Korean.
 *
 * The range comes from `Intl.DateTimeFormat.formatRange`, so each language decides how much
 * to repeat when the stay crosses a month or a year; the nights come from the caller's
 * translation (`checkout.nightsCount`), with English as the fallback for a caller that has none.
 *
 * Both dates are read as plain calendar days (`T00:00:00`, no zone) so the label never slips
 * a day against the picker the guest used.
 */
export function formatStayDates(
    checkIn: string,
    checkOut: string,
    locale = 'en',
    nightsLabel: (nights: number) => string = (n) => `${n} night${n === 1 ? '' : 's'}`,
): string {
    if (!checkIn || !checkOut) return '';

    const ci = new Date(`${checkIn}T00:00:00`);
    const co = new Date(`${checkOut}T00:00:00`);
    if (Number.isNaN(ci.getTime()) || Number.isNaN(co.getTime())) return '';

    const nights = Math.max(1, Math.round((co.getTime() - ci.getTime()) / 86_400_000));
    let format: Intl.DateTimeFormat;
    try {
        format = new Intl.DateTimeFormat(locale, { year: 'numeric', month: 'long', day: 'numeric' });
    } catch {
        format = new Intl.DateTimeFormat('en', { year: 'numeric', month: 'long', day: 'numeric' });
    }
    const range = typeof format.formatRange === 'function' && co > ci
        ? format.formatRange(ci, co)
        : `${format.format(ci)} – ${format.format(co)}`;

    return `${range} (${nightsLabel(nights)})`;
}
