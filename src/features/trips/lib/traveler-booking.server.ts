import { cookies } from 'next/headers';
import { env } from '@/shared/lib/env';
import { findBooking, unwrapBookings } from './bookings-api';

/** Read one booking for the current request. The API checks ownership of the bookings. */
export async function getTravelerBooking(id: string) {
    const jar = await cookies();
    const session = jar.get('__Host-access_token') ?? jar.get('access_token');
    if (!session) return null;

    try {
        const response = await fetch(`${env.NEXT_PUBLIC_API_URL}/bookings`, {
            headers: { Cookie: `${session.name}=${encodeURIComponent(session.value)}` },
            cache: 'no-store',
            redirect: 'error',
            signal: AbortSignal.timeout(3000),
        });
        if (!response.ok) return null;
        return findBooking(unwrapBookings(await response.json()), id) ?? null;
    } catch {
        // The document can still load directly from the traveler's browser.
        return null;
    }
}
