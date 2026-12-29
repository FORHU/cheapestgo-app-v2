import React from 'react';
import { screen } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { renderWithIntl } from '@/shared/testing/renderWithIntl';
import type { GolfCourse } from '@/features/golf/types';

vi.mock('@/i18n/navigation', () => ({
    Link: ({ children, href, ...rest }: { children: React.ReactNode; href: string }) => <a href={href} {...rest}>{children}</a>,
}));

import { GolfCourseCard } from '@/features/golf/components/golf-course-card';

/** One course in the `/golf` grid: ours as before; a partner's by its country, without holes, saying whose it is. */

const course = (over: Partial<GolfCourse> = {}): GolfCourse => ({
    id: '1', slug: 'wack-wack', name: 'Wack Wack', country: 'Philippines', city: 'Mandaluyong', address: null,
    description: '', holes: 36, par: 72, greenFeeFrom: null, currency: 'KRW', imageUrls: [], amenities: [],
    status: 'published', createdAt: '', updatedAt: '', timezone: 'Asia/Manila', bookingWindowDays: 60, freeCancelHours: 48,
    scheduleCount: 1, bookable: true, ...over,
});

const DEEMPLES = { id: 'deemples', name: 'Deemples', bookUrl: 'https://site.example/my/course/palm-ridge-golf-club' } as const;

describe('GolfCourseCard', () => {
    it('shows our course with its city, country and holes, and no partner', () => {
        renderWithIntl(<GolfCourseCard course={course()} />);
        expect(screen.getByText('Mandaluyong · Philippines')).toBeInTheDocument();
        expect(screen.getByText('36 holes')).toBeInTheDocument();
        expect(screen.queryByText(/Tee times from/)).toBeNull();
    });

    it("shows a partner's course by its country alone, without holes, saying whose tee times they are", () => {
        renderWithIntl(<GolfCourseCard course={course({
            slug: 'palm-ridge-golf-club', name: 'Palm Ridge Golf Club', city: '', country: 'Malaysia', holes: null, par: null,
            venue: 'course', partner: DEEMPLES,
        })} />);
        expect(screen.getByText('Malaysia')).toBeInTheDocument();
        expect(screen.queryByText(/holes/)).toBeNull();
        expect(screen.getByText('Tee times from Deemples')).toBeInTheDocument();
        // A label, not a link: the card still opens our course page.
        expect(screen.getByRole('link')).toHaveAttribute('href', '/golf/palm-ridge-golf-club');
    });

    it('marks an indoor venue', () => {
        renderWithIntl(<GolfCourseCard course={course({ holes: null, venue: 'indoor', partner: DEEMPLES })} />);
        expect(screen.getByText('Indoor golf')).toBeInTheDocument();
    });
});
