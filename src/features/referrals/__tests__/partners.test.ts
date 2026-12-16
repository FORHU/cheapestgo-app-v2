import { describe, it, expect } from 'vitest';
import { isReferralPartner, partnerLink, partnerRedirectHref } from '../lib/partners';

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
    it('knows Aviasales and nothing else', () => {
        expect(isReferralPartner('aviasales')).toBe(true);
        expect(isReferralPartner('traveloka')).toBe(false);
        expect(isReferralPartner('toString')).toBe(false);
    });
});
