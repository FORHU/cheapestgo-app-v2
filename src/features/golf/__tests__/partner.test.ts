import { afterEach, describe, expect, it, vi } from 'vitest';
import { courseShown, fits, isOpenDay, minPlayers, mixedHoles, partnerCatalogue, partnerWindow } from '@/features/golf/lib/partner';
import type { GolfCourse, PartnerOfferDetails, TeeTimeOffer } from '@/features/golf/types';

const details = (over: Partial<PartnerOfferDetails> = {}): PartnerOfferDetails => ({
    minPlayers: 2, holes: 18, partyTotal: 460, local: { currency: 'MYR', partyTotal: 460 },
    priceGroups: [], payAtCourse: [], note: null, ...over,
});

const offer = (over: Partial<TeeTimeOffer> = {}): TeeTimeOffer => ({
    id: 'dm-101', startsAt: '2026-12-24T00:50:00Z', localTime: '08:50', spotsLeft: 4, allInPerPlayer: 230, currency: 'MYR',
    partner: details(), ...over,
});

describe('isOpenDay', () => {
    it('is any day when the partner did not say which are open', () => {
        expect(isOpenDay(null, '2026-12-28')).toBe(true);
        expect(isOpenDay(undefined, '2026-12-28')).toBe(true);
    });

    it('is only a listed day when it did', () => {
        expect(isOpenDay(['2026-12-24'], '2026-12-24')).toBe(true);
        expect(isOpenDay(['2026-12-24'], '2026-12-28')).toBe(false);
        expect(isOpenDay([], '2026-12-24')).toBe(false);
    });
});

describe('fits', () => {
    it('takes a party within the spots left and not under the minimum', () => {
        expect(fits(offer(), 2)).toBe(true);
        expect(fits(offer(), 4)).toBe(true);
        expect(fits(offer(), 1)).toBe(false);
        expect(fits(offer({ spotsLeft: 3 }), 4)).toBe(false);
    });

    it('takes one player on our own tee times', () => {
        expect(minPlayers(offer({ partner: null }))).toBe(1);
        expect(fits(offer({ partner: undefined }), 1)).toBe(true);
    });
});

describe('mixedHoles', () => {
    it('is true only when a day has tee times of different lengths', () => {
        expect(mixedHoles([offer(), offer({ id: 'dm-102' })])).toBe(false);
        expect(mixedHoles([offer(), offer({ id: 'dm-102', partner: details({ holes: 9 }) })])).toBe(true);
        expect(mixedHoles([offer({ partner: null })])).toBe(false);
        expect(mixedHoles([])).toBe(false);
    });
});

describe('partnerWindow', () => {
    it("is every day of the course's window from today on its clock, all open", () => {
        // 20:00 UTC on the 29th is already the 30th at a course eight hours ahead.
        expect(partnerWindow('Etc/GMT-8', 3, new Date('2026-12-29T20:00:00Z')))
            .toEqual({ first: '2026-12-30', last: '2027-01-01', open: null });
    });

    it('is unknown for a course without a clock', () => {
        expect(partnerWindow(null, 3, new Date('2026-12-29T20:00:00Z'))).toBeNull();
    });
});

const listed = (slug: string, country: string, partner: boolean): GolfCourse => ({
    id: slug, slug, name: slug, country, city: '', address: null, description: '', holes: 18, par: null, greenFeeFrom: null,
    currency: 'USD', imageUrls: [], amenities: [], status: 'published', createdAt: '', updatedAt: '', timezone: 'Asia/Manila',
    bookingWindowDays: 30, freeCancelHours: 0, scheduleCount: 0, bookable: true,
    partner: partner ? { id: 'deemples', name: 'Deemples', bookUrl: `https://deemples.com/my/course/${slug}` } : null,
});

/** Golf is Deemples-only: our own courses are kept and left out unless they are shown (ADR-0010). */
describe('courseShown', () => {
    afterEach(() => vi.unstubAllEnvs());

    it("shows a partner's course, and one of ours only while ours are shown", () => {
        expect(courseShown(listed('palm', 'Malaysia', true))).toBe(true);
        expect(courseShown(listed('wack', 'Philippines', false))).toBe(false);
        expect(courseShown({ partner: undefined })).toBe(false);
        vi.stubEnv('NEXT_PUBLIC_SHOW_OWN_GOLF', 'true');
        expect(courseShown(listed('wack', 'Philippines', false))).toBe(true);
    });
});

describe('partnerCatalogue', () => {
    const catalogue = {
        courses: [listed('wack', 'Philippines', false), listed('palm', 'Malaysia', true), listed('banyan', 'Thailand', true)],
        countries: ['Malaysia', 'Philippines', 'Thailand'],
    };

    it("keeps the partner's courses, and only their countries", () => {
        expect(partnerCatalogue(catalogue)).toEqual({
            courses: [catalogue.courses[1], catalogue.courses[2]], countries: ['Malaysia', 'Thailand'],
        });
    });

    it('narrows to a country, keeping every country to choose from', () => {
        expect(partnerCatalogue(catalogue, 'Thailand')).toEqual({ courses: [catalogue.courses[2]], countries: ['Malaysia', 'Thailand'] });
        expect(partnerCatalogue(catalogue, 'Philippines')).toEqual({ courses: [], countries: ['Malaysia', 'Thailand'] });
    });
});
