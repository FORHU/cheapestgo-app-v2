import type { GolfBookingStatus } from '@/features/golf/types';

/**
 * Where a golf booking stands, as steps a golfer can follow (api-v2 CONTEXT.md, "Golf Booking"): the
 * card is authorised, the team asks the course, the card is charged when the course confirms, and then
 * the round. A booking that ended (expired, declined, cancelled) has no road ahead, so no steps.
 */
export type TimelineStep = 'authorised' | 'courseConfirms' | 'charged' | 'teeOff';
export type StepState = 'done' | 'current' | 'upcoming';

const STEPS: TimelineStep[] = ['authorised', 'courseConfirms', 'charged', 'teeOff'];

export function bookingTimeline(status: GolfBookingStatus, startsAt: string, now = new Date()): Array<{ step: TimelineStep; state: StepState }> | null {
    const reached =
        status === 'held'      ? 0 :
        status === 'requested' ? 1 :
        status === 'confirmed' ? (new Date(startsAt).getTime() <= now.getTime() ? 4 : 3) :
        null;
    if (reached === null) return null;
    return STEPS.map((step, i) => ({ step, state: i < reached ? 'done' : i === reached ? 'current' : 'upcoming' }));
}
