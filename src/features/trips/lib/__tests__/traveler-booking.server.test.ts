import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cookies } from 'next/headers';
import { getTravelerBooking } from '../traveler-booking.server';

vi.mock('next/headers', () => ({ cookies: vi.fn() }));
vi.mock('@/shared/lib/env', () => ({ env: { NEXT_PUBLIC_API_URL: 'https://api.example.test/api/v2' } }));

const fetchMock = vi.fn();
const sessionName = '__Host-access_token';
function session(value?: string) {
    vi.mocked(cookies).mockResolvedValue({ get: (name: string) =>
        value && name === sessionName ? { name, value } : undefined,
    } as Awaited<ReturnType<typeof cookies>>);
}

beforeEach(() => { vi.clearAllMocks(); vi.stubGlobal('fetch', fetchMock); });
afterEach(() => vi.unstubAllGlobals());

describe('document booking', () => {
    it('requests only the current session’s bookings and returns the matching reference', async () => {
        session('fixture');
        fetchMock.mockResolvedValue(Response.json({ data: [
            { id: 'other', booking_id: 'CG-OTHER' }, { id: 'mine', booking_id: 'CG-MINE' },
        ] }));
        expect(await getTravelerBooking('CG-MINE')).toEqual({ id: 'mine', booking_id: 'CG-MINE' });
        expect(fetchMock).toHaveBeenCalledWith('https://api.example.test/api/v2/bookings', expect.objectContaining({
            headers: { Cookie: '__Host-access_token=fixture' }, cache: 'no-store', redirect: 'error',
        }));
    });

    it('returns no document to a guest or a different session', async () => {
        session();
        expect(await getTravelerBooking('CG-MINE')).toBeNull();
        expect(fetchMock).not.toHaveBeenCalled();
        session('another-fixture');
        fetchMock.mockResolvedValue(Response.json({ data: [{ id: 'other', booking_id: 'CG-OTHER' }] }));
        expect(await getTravelerBooking('CG-MINE')).toBeNull();
    });
});
