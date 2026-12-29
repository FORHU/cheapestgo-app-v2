import { describe, it, expect } from 'vitest';
import { REFERRAL_PARTNERS, isReferralPartner, isReferralPlacement, partnerLink, partnerRedirectHref, partnerRedirectPath } from '../lib/partners';

/**
 * Our redirect page (`/go/[partner]`) opens what its `to` says, so it must open only the partner's
 * own links: otherwise anyone could hand out a cheapestgo.com address that lands somewhere else.
 */

const LINK = 'https://www.aviasales.com/search/MNL1201ICN2?t=abc&marker=123456';

describe('partnerLink', () => {
    it('takes an Aviasales search link, on either of its hosts', () => {
        expect(partnerLink('aviasales', LINK)).toBe(LINK);
        expect(partnerLink('aviasales', 'https://aviasales.com/search/MNL1201ICN1')).toBe('https://aviasales.com/search/MNL1201ICN1');
    });

    it.each([
        ['nothing', null],
        ['an empty string', ''],
        ['not a URL', 'aviasales.com/search/MNL1201ICN1'],
        ['plain http', 'http://www.aviasales.com/search/MNL1201ICN1'],
        ['another host', 'https://evil.example/search/MNL1201ICN1'],
        ['a host that only ends like it', 'https://notaviasales.com/search/MNL1201ICN1'],
        ['a host that only starts like it', 'https://www.aviasales.com.evil.example/search/MNL1201ICN1'],
        ['a login in the address', 'https://www.aviasales.com@evil.example/search/MNL1201ICN1'],
        ['credentials on the partner', 'https://user:pass@www.aviasales.com/search/MNL1201ICN1'],
        ['another page of the partner\'s', 'https://www.aviasales.com/account'],
        ['a script', 'javascript:alert(1)'],
    ])('refuses %s', (_, raw) => {
        expect(partnerLink('aviasales', raw)).toBeNull();
    });
});

describe('partnerRedirectHref', () => {
    it('is our redirect page in the page\'s language, carrying the partner\'s link', () => {
        const en = partnerRedirectHref('aviasales', LINK, 'en');
        const ko = partnerRedirectHref('aviasales', LINK, 'ko');
        expect(en).toBe(`/go/aviasales?to=${encodeURIComponent(LINK)}`);
        expect(ko).toBe(`/ko/go/aviasales?to=${encodeURIComponent(LINK)}`);
        expect(new URL(ko, 'https://cheapestgo.com').searchParams.get('to')).toBe(LINK);
    });
});

describe('isReferralPartner', () => {
    it('knows Aviasales and Klook, and nothing else', () => {
        expect(isReferralPartner('aviasales')).toBe(true);
        expect(isReferralPartner('klook')).toBe(true);
        expect(isReferralPartner('traveloka')).toBe(false);
        expect(isReferralPartner('toString')).toBe(false);
    });
});

const KLOOK = 'https://www.klook.com/hotels/searchresult/?city_id=13&stype=city&svalue=13&check_in=2027-01-12&check_out=2027-01-15&room_num=1&adult_num=2&child_num=0';

describe('partnerLink for Klook', () => {
    it.each([
        ['its hotel search', KLOOK],
        ['its site search', 'https://www.klook.com/search/result/?query=Seoul'],
        ["a city's transport page", 'https://www.klook.com/destination/c13-seoul/4-transport/'],
        ['its airport transfers', 'https://www.klook.com/airport-transfers/'],
        ['its hotel home page', 'https://www.klook.com/hotels/'],
        ['its home page', 'https://www.klook.com/'],
        ['its bare host', 'https://klook.com/hotels/'],
    ])('takes %s', (_, raw) => {
        expect(partnerLink('klook', raw)).toBe(raw);
    });

    it.each([
        ['plain http', 'http://www.klook.com/hotels/'],
        ['another host', 'https://evil.example/hotels/'],
        ['a host that only starts like it', 'https://www.klook.com.evil.example/hotels/'],
        ['a login in the address', 'https://www.klook.com@evil.example/hotels/'],
        ["another page of the partner's", 'https://www.klook.com/account/'],
        ['an Aviasales link', LINK],
    ])('refuses %s', (_, raw) => {
        expect(partnerLink('klook', raw)).toBeNull();
    });

    it("does not take a Klook link as Aviasales'", () => {
        expect(partnerLink('aviasales', KLOOK)).toBeNull();
    });
});

describe('partnerRedirectHref with a placement', () => {
    it('carries where the link was clicked', () => {
        const url = new URL(partnerRedirectHref('klook', KLOOK, 'en', 'map_menu'), 'https://cheapestgo.com');
        expect(url.pathname).toBe('/go/klook');
        expect(url.searchParams.get('to')).toBe(KLOOK);
        expect(url.searchParams.get('from')).toBe('map_menu');
    });
});

describe('isReferralPlacement', () => {
    it('knows the map menu and the list section, and nothing else', () => {
        expect(isReferralPlacement('map_menu')).toBe(true);
        expect(isReferralPlacement('list_section')).toBe(true);
        expect(isReferralPlacement('footer')).toBe(false);
        expect(isReferralPlacement(undefined)).toBe(false);
        expect(isReferralPlacement(['map_menu'])).toBe(false);
    });
});

describe('LoungePair links', () => {
    it.each([
        'https://www.loungepair.com/',
        'https://www.loungepair.com/at/ICN/',
        'https://loungepair.com/at/ADL/adelaide-international-airport-domestic-departures-plaza-premium-lounge/',
    ])('takes %s', (link) => {
        expect(partnerLink('loungepair', link)).toBe(link);
    });

    it.each([
        ['plain http', 'http://www.loungepair.com/at/ICN/'],
        ['another host', 'https://evil.example/at/ICN/'],
        ['a host that only ends like it', 'https://notloungepair.com/at/ICN/'],
        ['its sign-up page', 'https://www.loungepair.com/account/signup'],
    ])('refuses %s', (_, link) => {
        expect(partnerLink('loungepair', link)).toBeNull();
    });

    it('is a partner the redirect page knows', () => {
        expect(isReferralPartner('loungepair')).toBe(true);
    });

    it('is credited by its own tag, the others through Travelpayouts', () => {
        expect(REFERRAL_PARTNERS.loungepair.tracking).toBe('ref');
        expect(REFERRAL_PARTNERS.aviasales.tracking).toBe('travelpayouts');
        expect(REFERRAL_PARTNERS.klook.tracking).toBe('travelpayouts');
    });
});

describe('Deemples links', () => {
    it.each([
        'https://deemples.com/my/course/palm-ridge-golf-club',
        'https://www.deemples.com/th-en/course/river-hills',
        'https://deemples.com/vn-en',
        'https://deemples.com/my/',
        // The sandbox site, allowed until Deemples' live keys arrive (spec §12).
        'https://stunning-sunrise-8159mdcnvhkf.vapor-farm-a1.com/my/course/palm-ridge-golf-club',
    ])('takes %s', (link) => {
        expect(partnerLink('deemples', link)).toBe(link);
    });

    it.each([
        ['plain http', 'http://deemples.com/my/course/palm-ridge-golf-club'],
        ['another host', 'https://evil.example/my/course/palm-ridge-golf-club'],
        ['a host that only ends like it', 'https://notdeemples.com/my/course/palm-ridge-golf-club'],
        ['its sign-in page', 'https://deemples.com/login'],
        ['a country path it does not use', 'https://deemples.com/th/course/river-hills'],
        ['a page under a course', 'https://deemples.com/my/course/palm-ridge-golf-club/checkout'],
    ])('refuses %s', (_, link) => {
        expect(partnerLink('deemples', link)).toBeNull();
    });

    it('is a partner the redirect page knows, credited by our utm tags', () => {
        expect(isReferralPartner('deemples')).toBe(true);
        expect(REFERRAL_PARTNERS.deemples.tracking).toBe('utm');
    });

    it('knows the course page as a placement', () => {
        expect(isReferralPlacement('course_page')).toBe(true);
    });
});

describe('the golf search as a placement', () => {
    it('is one', () => {
        expect(isReferralPlacement('golf_search')).toBe(true);
    });

    it("is carried on our redirect page's path for the app's own router, which adds the locale itself", () => {
        const course = 'https://deemples.com/my/course/palm-ridge';
        expect(partnerRedirectPath('deemples', course, 'golf_search'))
            .toBe(`/go/deemples?to=${encodeURIComponent(course)}&from=golf_search`);
        expect(partnerRedirectPath('deemples', course)).toBe(`/go/deemples?to=${encodeURIComponent(course)}`);
    });
});
