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
import en from '@/locales/en.json';
import type { GolfCourse } from '@/features/golf/types';
import { CourseAtAGlance, CourseFaq, CourseGoodToKnow, CoursePhotos, courseMapHref } from '@/features/golf/components/course-details';

const course = (over: Partial<GolfCourse> = {}): GolfCourse => ({
    id: 'c1', slug: 'birch-hills', name: 'Birch Hills Golf Club', country: 'Japan', city: 'Kutchan', address: 'Yamada, Kutchan',
    description: '', holes: 18, par: 72, greenFeeFrom: 59, currency: 'USD', imageUrls: ['/a.jpg', '/b.jpg', '/c.jpg'],
    amenities: [], status: 'published', createdAt: '', updatedAt: '', timezone: 'Asia/Tokyo', bookingWindowDays: 30, freeCancelHours: 48,
    scheduleCount: 1, bookable: true, ...over,
});

/** A partner's course, as api-v2 sends one: booked, paid and cancelled on the partner's site. */
const partnerCourse = () => course({
    id: 'deemples:c-1', slug: 'palm-ridge-golf-club', freeCancelHours: 0, bookingWindowDays: 14,
    partner: { id: 'deemples', name: 'Deemples', bookUrl: 'https://site.example/my/course/palm-ridge-golf-club' },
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

    it("says only the guide fee on a partner's course, whose booking and charging are the partner's", () => {
        renderWithIntl(<CourseAtAGlance course={partnerCourse()} />);
        expect(screen.getByText(`Green fees from ${formatCurrency(59, 'USD')}`)).toBeInTheDocument();
        expect(screen.queryByText(/Tee times up to/)).toBeNull();
        expect(screen.queryByText(en.golf.glance.charged)).toBeNull();
        expect(screen.queryByText(/Free cancellation/)).toBeNull();
    });
});

describe('CourseGoodToKnow', () => {
    it('says what to know before the day, and how extras and the booking reference work with us', () => {
        renderWithIntl(<CourseGoodToKnow course={course()} />);
        for (const k of ['arrive', 'dress', 'extras', 'reference'] as const) {
            expect(screen.getByText(en.golf.goodToKnow[k])).toBeInTheDocument();
        }
    });

    it("keeps to the general advice on a partner's course, booked on the partner's site", () => {
        renderWithIntl(<CourseGoodToKnow course={partnerCourse()} />);
        expect(screen.getByText(en.golf.goodToKnow.arrive)).toBeInTheDocument();
        expect(screen.getByText(en.golf.goodToKnow.dress)).toBeInTheDocument();
        expect(screen.queryByText(en.golf.goodToKnow.extras)).toBeNull();
        expect(screen.queryByText(en.golf.goodToKnow.reference)).toBeNull();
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

    it("is left out on a partner's course: its answers are how our own booking works", () => {
        const { container } = renderWithIntl(<CourseFaq course={partnerCourse()} />);
        expect(container).toBeEmptyDOMElement();
    });
});

describe('courseMapHref', () => {
    it('searches Google Maps for the course by name and address', () => {
        const href = courseMapHref(course());
        expect(href.startsWith('https://www.google.com/maps/search/?api=1&query=')).toBe(true);
        expect(decodeURIComponent(href.split('query=')[1])).toBe('Birch Hills Golf Club, Yamada, Kutchan, Kutchan, Japan');
    });
});
