import { describe, expect, it } from 'vitest';
import { bookingTimeline } from '@/features/golf/lib/booking-timeline';
import { courseMapUrl, teeTimeIcs } from '@/features/golf/lib/tee-time-ics';

const states = (s: ReturnType<typeof bookingTimeline>) => s?.map((x) => x.state);

describe('bookingTimeline', () => {
    it('walks from the card to the round', () => {
        const future = '2099-01-01T00:00:00Z';
        expect(states(bookingTimeline('held', future))).toEqual(['current', 'upcoming', 'upcoming', 'upcoming']);
        expect(states(bookingTimeline('requested', future))).toEqual(['done', 'current', 'upcoming', 'upcoming']);
        expect(states(bookingTimeline('confirmed', future))).toEqual(['done', 'done', 'done', 'current']);
        expect(states(bookingTimeline('confirmed', '2000-01-01T00:00:00Z'))).toEqual(['done', 'done', 'done', 'done']);
    });

    it('has no road ahead for a booking that ended', () => {
        for (const status of ['expired', 'declined', 'cancelled'] as const) expect(bookingTimeline(status, '2099-01-01T00:00:00Z')).toBeNull();
    });
});

describe('teeTimeIcs', () => {
    it('writes the start in UTC and escapes what calendars read as separators', () => {
        const ics = teeTimeIcs({
            reference: 'CG-ABC123', startsAt: '2027-01-13T23:00:00Z', course: 'Andaman Coast, Golf; Club',
            location: 'Phuket, Thailand', players: 2, url: 'https://example.com/golf/bookings/CG-ABC123',
        }, new Date('2026-12-28T09:00:00Z'));
        expect(ics).toContain('DTSTART:20270113T230000Z');
        expect(ics).toContain('DTSTAMP:20261228T090000Z');
        expect(ics).toContain('SUMMARY:Tee time at Andaman Coast\\, Golf\\; Club');
        expect(ics).toContain('UID:CG-ABC123@golf.cheapestgo');
        expect(ics).not.toContain('DTEND');
        expect(ics.split('\r\n')[0]).toBe('BEGIN:VCALENDAR');
    });

    it('searches maps for the address when there is one', () => {
        expect(courseMapUrl({ name: 'Andaman', city: 'Phuket', country: 'Thailand', address: '1 Coast Rd' }))
            .toBe('https://www.google.com/maps/search/?api=1&query=Andaman%2C%201%20Coast%20Rd%2C%20Phuket%2C%20Thailand');
        expect(courseMapUrl({ name: 'Andaman', city: 'Phuket', country: 'Thailand' })).toContain('Andaman%2C%20Phuket%2C%20Thailand');
    });
});
