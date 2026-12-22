// ─── City name → IATA code lookup ─────────────────────────────────────────────
const CITY_TO_IATA: Record<string, string> = {
    'manila': 'MNL', 'tokyo': 'NRT', 'osaka': 'KIX', 'seoul': 'ICN', 'busan': 'PUS',
    'beijing': 'PEK', 'shanghai': 'PVG', 'hong kong': 'HKG', 'hongkong': 'HKG',
    'taipei': 'TPE', 'singapore': 'SIN', 'bangkok': 'BKK', 'kuala lumpur': 'KUL',
    'kl': 'KUL', 'bali': 'DPS', 'denpasar': 'DPS', 'jakarta': 'CGK',
    'hanoi': 'HAN', 'ho chi minh': 'SGN', 'saigon': 'SGN', 'dubai': 'DXB',
    'abu dhabi': 'AUH', 'doha': 'DOH', 'istanbul': 'IST', 'delhi': 'DEL',
    'new delhi': 'DEL', 'mumbai': 'BOM', 'colombo': 'CMB', 'kathmandu': 'KTM',
    'london': 'LHR', 'paris': 'CDG', 'amsterdam': 'AMS', 'frankfurt': 'FRA',
    'munich': 'MUC', 'berlin': 'BER', 'rome': 'FCO', 'milan': 'MXP',
    'madrid': 'MAD', 'barcelona': 'BCN', 'zurich': 'ZRH', 'vienna': 'VIE',
    'athens': 'ATH', 'lisbon': 'LIS', 'brussels': 'BRU', 'copenhagen': 'CPH',
    'stockholm': 'ARN', 'oslo': 'OSL', 'helsinki': 'HEL', 'prague': 'PRG',
    'warsaw': 'WAW', 'budapest': 'BUD', 'new york': 'JFK', 'nyc': 'JFK',
    'los angeles': 'LAX', 'la': 'LAX', 'san francisco': 'SFO', 'sf': 'SFO',
    'chicago': 'ORD', 'miami': 'MIA', 'toronto': 'YYZ', 'vancouver': 'YVR',
    'cancun': 'CUN', 'mexico city': 'MEX', 'sydney': 'SYD', 'melbourne': 'MEL',
    'auckland': 'AKL', 'da nang': 'DAD', 'danang': 'DAD', 'phu quoc': 'PQC',
};

const IATA_RE = /^[A-Z]{3}$/;

/**
 * An airport code, from whatever the URL happens to carry.
 *
 * Three shapes reach here, and only two were handled. The bare code comes from a deep
 * link; a bare city name comes from the landing page's curated links; and **"Clark (CRK)"**
 * comes from the search bar, which puts the airport picker's own display name in the URL
 * (`immersive-search-bar.tsx`, `origin: pickedOrigin?.name`).
 *
 * That third shape matched neither test, so every flight search started from the app's own
 * search bar refused with "tell us where you are flying from and to" — the one route into
 * the feature, closed. Deep links kept working, which is why it survived.
 *
 * The parenthesised code is read first: when a name carries one it is the authority, and
 * "London (LHR)" should not be able to resolve through the city table to anywhere else.
 */
export function resolveIATA(input: string): string | null {
    const trimmed = input.trim();
    const upper = trimmed.toUpperCase();
    if (IATA_RE.test(upper)) return upper;

    const tagged = /\(([A-Z]{3})\)/.exec(upper);
    if (tagged) return tagged[1];

    return CITY_TO_IATA[trimmed.toLowerCase()] ?? null;
}
