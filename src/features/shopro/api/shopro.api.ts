import { http } from '@/shared/lib/http';

/**
 * The first-visit half of SHOPRO sign-in (api-v2 `routes/shopro.route.ts`).
 *
 * SHOPRO tells AirangGo who someone is but not their email, so the first time a SHOPRO member
 * arrives api-v2 holds the sign-in open and this page asks which AirangGo account is theirs.
 * The waiting sign-in lives in an httpOnly cookie api-v2 set; `http` sends it
 * (`credentials: 'include'`), so nothing here holds or passes an identity of its own.
 */
export interface ShoproDone { success: true; returnTo: string; linkedExisting: boolean }

export const shoproApi = {
    pending: () => http.get<{ pending: boolean; codeSentTo?: string | null }>('/auth/shopro/pending'),
    sendCode: (email: string) => http.post<{ success: true; codeSentTo: string }>('/auth/shopro/email', { email }),
    verify: (code: string) => http.post<ShoproDone>('/auth/shopro/verify', { code }),
    /** Attach SHOPRO to the AirangGo account this browser is signed in to. */
    link: () => http.post<ShoproDone>('/auth/shopro/link'),
};
