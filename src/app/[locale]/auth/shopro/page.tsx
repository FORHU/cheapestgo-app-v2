import { redirect } from 'next/navigation';

/**
 * Where api-v2 used to send a SHOPRO member on their first visit, to choose an AirangGo account.
 * Since 2026-12-28 an account is made for them and they arrive signed in, so nothing waits here;
 * an old link or a back button lands on the home page instead of a dead end.
 */
export default function ShoproFirstVisitPage(): never {
    redirect('/');
}
