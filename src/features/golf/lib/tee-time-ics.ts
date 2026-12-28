/**
 * An .ics file for a confirmed tee time, so it lands in the golfer's own calendar on the right clock:
 * the start is written in UTC, and every calendar shows it in its own zone. No end is written, because
 * we do not know how long the round takes.
 */
export interface TeeTimeEvent {
    reference: string;
    startsAt:  string;
    course:    string;
    location:  string;
    players:   number;
    url:       string;
}

/** RFC 5545 text: backslash, semicolon, comma and newline escaped. */
const text = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
const utc = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

export function teeTimeIcs(e: TeeTimeEvent, now = new Date()): string {
    return [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//CheapestGo//Golf//EN',
        'CALSCALE:GREGORIAN',
        'METHOD:PUBLISH',
        'BEGIN:VEVENT',
        `UID:${text(e.reference)}@golf.cheapestgo`,
        `DTSTAMP:${utc(now)}`,
        `DTSTART:${utc(new Date(e.startsAt))}`,
        `SUMMARY:${text(`Tee time at ${e.course}`)}`,
        `LOCATION:${text(e.location)}`,
        `DESCRIPTION:${text(`Booking ${e.reference}, ${e.players} ${e.players === 1 ? 'player' : 'players'}. ${e.url}`)}`,
        `URL:${e.url}`,
        'END:VEVENT',
        'END:VCALENDAR',
        '',
    ].join('\r\n');
}

/** A maps search for the course: its address when it has one, else its name and town. */
export function courseMapUrl(course: { name: string; city: string; country: string; address?: string | null }): string {
    const q = [course.name, course.address ?? '', course.city, course.country].filter(Boolean).join(', ');
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
}
