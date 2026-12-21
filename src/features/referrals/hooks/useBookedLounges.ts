'use client';

import type { BookedDeparture } from '../lib/booked-lounges';
import { useLounges, type LoungeGroup } from './useLounges';

/** One airport's lounges on a booked trip, and the terminal the traveller leaves it from. */
export interface BookedLoungeGroup {
    group: LoungeGroup;
    terminal: string | null;
}

/** Asked about on its own: which lounges an airport has for the traveller depends on the flight that leaves it. */
const useLoungesFor = (departure: BookedDeparture | undefined) =>
    useLounges(departure ? [departure.airport] : [], departure?.route ?? null);

/**
 * The lounges at the next two airports a booked trip leaves from (`bookedDepartures`): both ends of
 * a round trip. Empty until there are some to show, and when none can be read.
 */
export function useBookedLounges(departures: BookedDeparture[]): BookedLoungeGroup[] {
    const answers = [useLoungesFor(departures[0]), useLoungesFor(departures[1])];
    return answers.flatMap((answer, i) =>
        answer.status === 'ready' ? answer.groups.map(group => ({ group, terminal: departures[i].terminal })) : []);
}
