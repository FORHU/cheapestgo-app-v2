/**
 * Who to reach and who is playing, as the tee time checkout collects them (api-v2 CONTEXT.md,
 * "Golf Booking"). The team confirms each request with the course by hand: a course wants a number to
 * reach the group on the day, and often every player's name on its sheet.
 *
 * The phone is required here and optional in the API, so older clients keep working. The other
 * players' names are optional everywhere: a group may not know them all when it books.
 */

export const DEFAULT_DIAL_CODE = '+63';

/** E.164 allows 15 digits; under six is nobody's number. The same rule as the hotel and flight forms. */
export function isPhoneNumber(number: string): boolean {
    const digits = number.trim().replace(/[\s().-]/g, '');
    return /^\d{6,15}$/.test(digits);
}

/** Dial code first, as the API and the team read it. */
export function joinPhone(dialCode: string, number: string): string {
    return `${dialCode.trim()} ${number.trim()}`.trim();
}

/** One box for each player after the lead, so never more than the party has. */
export function otherPlayerSlots(players: number, names: string[]): string[] {
    const count = Math.max(0, Math.floor(players) - 1);
    return Array.from({ length: count }, (_, i) => names[i] ?? '');
}

/** The names as sent: trimmed, blanks left out, never more than the other players. */
export function playerNamesFor(players: number, names: string[]): string[] {
    return otherPlayerSlots(players, names).map((n) => n.trim()).filter(Boolean);
}
