/**
 * The course page's sections beyond its facts: at a glance, photos, good to know, the way there and
 * the questions asked before booking. What is said about the course is read off the course.
 */
import React from 'react';
import { formatCurrency } from '@/shared/lib/format';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect } from 'vitest';
import { renderWithIntl } from '@/shared/testing/renderWithIntl';
import type { GolfCourse } from '@/features/golf/types';
import { CourseAtAGlance, CourseFaq, CoursePhotos, courseMapHref } from '@/features/golf/components/course-details';

const course = (over: Partial<GolfCourse> = {}): GolfCourse => ({
    id: 'c1', slug: 'birch-hills', name: 'Birch Hills Golf Club', country: 'Japan', city: 'Kutchan', address: 'Yamada, Kutchan',
    description: '', holes: 18, par: 72, greenFeeFrom: 59, currency: 'USD', imageUrls: ['/a.jpg', '/b.jpg', '/c.jpg'],
    amenities: [], status: 'published', createdAt: '', updatedAt: '', timezone: 'Asia/Tokyo', bookingWindowDays: 30, freeCancelHours: 48,
    scheduleCount: 1, bookable: true, ...over,
});

describe('CourseAtAGlance', () => {
    it('says the guide fee, free cancellation in days, the booking window and when the card is charged', () => {
        renderWithIntl(<CourseAtAGlance course={course()} />);
        expect(screen.getByText(`Green fees from ${formatCurrency(59, 'USD')}`)).toBeInTheDocument();
        expect(screen.getByText('Free cancellation up to 2 days before')).toBeInTheDocument();
        expect(screen.getByText('Tee times up to 30 days ahead')).toBeInTheDocument();
        expect(screen.getByText('Charged only once the course confirms')).toBeInTheDocument();
    });

    it('says hours when the free cancellation is not whole days, and nothing of it when there is none', () => {
        const { unmount } = renderWithIntl(<CourseAtAGlance course={course({ freeCancelHours: 36 })} />);
        expect(screen.getByText('Free cancellation up to 36 hours before')).toBeInTheDocument();
        unmount();
        renderWithIntl(<CourseAtAGlance course={course({ freeCancelHours: 0, bookable: false })} />);
        expect(screen.queryByText(/Free cancellation/)).toBeNull();
        expect(screen.queryByText(/Tee times up to/)).toBeNull();
    });
});

describe('CoursePhotos', () => {
    it('shows every photo after the cover, which the hero already shows', () => {
        renderWithIntl(<CoursePhotos course={course()} />);
        expect(screen.getAllByRole('img').map((i) => i.getAttribute('alt'))).toEqual(['Birch Hills Golf Club, photo 2', 'Birch Hills Golf Club, photo 3']);
    });

    it('draws nothing for a course with one photo', () => {
        const { container } = renderWithIntl(<CoursePhotos course={course({ imageUrls: ['/a.jpg'] })} />);
        expect(container).toBeEmptyDOMElement();
    });
});

describe('CourseFaq', () => {
    it('answers the cancellation question with the course\'s own free cancellation', async () => {
        renderWithIntl(<CourseFaq course={course()} />);
        await userEvent.setup().click(screen.getByText('Can I cancel?'));
        const answer = screen.getByText(/free of charge up to 48 hours before/);
        expect(within(answer.closest('details')!).getByText('Can I cancel?')).toBeInTheDocument();
    });
});

describe('courseMapHref', () => {
    it('searches Google Maps for the course by name and address', () => {
        const href = courseMapHref(course());
        expect(href.startsWith('https://www.google.com/maps/search/?api=1&query=')).toBe(true);
        expect(decodeURIComponent(href.split('query=')[1])).toBe('Birch Hills Golf Club, Yamada, Kutchan, Kutchan, Japan');
    });
});
