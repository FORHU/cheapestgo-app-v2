// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The golf pages while our own golf is kept and not shown (ADR-0010): one of our own courses, our
 * booking form and a booking's page answer as pages that are not there; a partner's course opens.
 */

vi.mock('react', async (importOriginal) => ({
    ...(await importOriginal<typeof import('react')>()),
    // React 18.3 has no `cache` outside Next's own build; the course page only shares a lookup with it.
    cache: <T,>(fn: T) => fn,
}));
vi.mock('next/navigation', () => ({ notFound: () => { throw new Error('NEXT_NOT_FOUND'); } }));
vi.mock('next-intl/server', () => ({
    getTranslations: async () => (key: string, values?: { name?: string }) => (values?.name ? `${values.name} — golf` : key),
}));
vi.mock('@/shared/lib/seo', () => ({ hreflangAlternates: async () => ({}) }));
vi.mock('@/features/golf/components/golf-course-view', () => ({ GolfCourseView: () => null }));
vi.mock('@/features/golf/components/golf-book-view', () => ({ GolfBookView: () => null }));
vi.mock('@/features/golf/components/golf-booking-view', () => ({ GolfBookingView: () => null }));

import GolfCoursePage, { generateMetadata } from '@/app/[locale]/golf/[slug]/page';
import GolfBookPage from '@/app/[locale]/golf/[slug]/book/page';
import GolfBookingPage from '@/app/[locale]/golf/bookings/[reference]/page';

const OURS = { slug: 'wack-wack', name: 'Wack Wack', partner: null };
const THEIRS = { slug: 'palm-ridge', name: 'Palm Ridge', partner: { id: 'deemples', name: 'Deemples', bookUrl: 'https://deemples.com/my/course/palm-ridge' } };

/** api-v2 answers this course, published. */
const answer = (course: object) =>
    vi.stubGlobal('fetch', vi.fn(async () => ({ status: 200, ok: true, json: async () => ({ data: course }) })));
const coursePage = (slug: string) => GolfCoursePage({ params: Promise.resolve({ slug }), searchParams: Promise.resolve({}) });
const bookPage = () => GolfBookPage({
    params:       Promise.resolve({ slug: 'wack-wack' }),
    searchParams: Promise.resolve({ teeTime: '00000000-0000-4000-8000-000000000000', players: '2' }),
});
const bookingPage = () => GolfBookingPage({ params: Promise.resolve({ reference: 'GLF-ABC123' }) });

beforeEach(() => vi.stubEnv('NEXT_PUBLIC_API_URL', 'http://api.test'));
afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
});

describe('the golf pages while our own golf is hidden', () => {
    it("answers one of our own courses' page as not there, and names no course in its title", async () => {
        answer(OURS);
        await expect(coursePage('wack-wack')).rejects.toThrow('NEXT_NOT_FOUND');
        expect((await generateMetadata({ params: Promise.resolve({ slug: 'wack-wack' }) })).title).toBe('metaTitle');
    });

    it("opens a partner's course page", async () => {
        answer(THEIRS);
        await expect(coursePage('palm-ridge')).resolves.toBeTruthy();
        expect((await generateMetadata({ params: Promise.resolve({ slug: 'palm-ridge' }) })).title).toBe('Palm Ridge — golf');
    });

    it("answers our booking form and a booking's page as not there", async () => {
        await expect(bookPage()).rejects.toThrow('NEXT_NOT_FOUND');
        await expect(bookingPage()).rejects.toThrow('NEXT_NOT_FOUND');
    });
});

describe('the golf pages once our own golf is shown', () => {
    beforeEach(() => vi.stubEnv('NEXT_PUBLIC_SHOW_OWN_GOLF', 'true'));

    it('opens one of our own courses, our booking form and a booking page', async () => {
        answer(OURS);
        await expect(coursePage('wack-wack')).resolves.toBeTruthy();
        await expect(bookPage()).resolves.toBeTruthy();
        await expect(bookingPage()).resolves.toBeTruthy();
    });
});
