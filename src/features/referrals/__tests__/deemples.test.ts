import { describe, it, expect } from 'vitest';
import { withDeemplesTags } from '../lib/deemples';

/** Deemples credits a visit by our utm tags, so every link to it leaves with them, and only them. */

const COURSE = 'https://deemples.com/my/course/palm-ridge-golf-club';

describe('withDeemplesTags', () => {
    it('adds our source, our medium, and where on our pages it was clicked', () => {
        const url = new URL(withDeemplesTags(COURSE, 'course_page'));
        expect(url.origin + url.pathname).toBe(COURSE);
        expect(Object.fromEntries(url.searchParams)).toEqual({ utm_source: 'cheapestgo', utm_medium: 'referral', utm_content: 'course_page' });
    });

    it('replaces utm tags already on the link, and keeps its other parameters', () => {
        const url = new URL(withDeemplesTags(`${COURSE}?utm_source=someone&UTM_Campaign=x&date=2026-12-24`, 'course_page'));
        expect(url.searchParams.get('utm_source')).toBe('cheapestgo');
        expect(url.searchParams.has('UTM_Campaign')).toBe(false);
        expect(url.searchParams.get('date')).toBe('2026-12-24');
    });

    it("credits the golf search by Deemples' utm_content", () => {
        expect(new URL(withDeemplesTags(COURSE, 'golf_search')).searchParams.get('utm_content')).toBe('golf_search');
    });

    it('leaves out the content tag when it is not known where the link was clicked', () => {
        const url = new URL(withDeemplesTags(COURSE));
        expect(url.searchParams.has('utm_content')).toBe(false);
        expect(url.searchParams.get('utm_medium')).toBe('referral');
    });
});
