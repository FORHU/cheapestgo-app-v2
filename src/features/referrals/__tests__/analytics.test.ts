import { describe, it, expect, beforeEach } from 'vitest';
import { trackLoungeClicked, trackReferralLinkClicked, trackReferralMenuOpened } from '../lib/analytics';

/** The Klook menu and links report to the tag manager through `window.dataLayer`. */

beforeEach(() => { window.dataLayer = []; });

describe('the Klook events', () => {
    it('push the menu opening, with the city', () => {
        trackReferralMenuOpened({ partner: 'klook', city: 'Seoul' });
        expect(window.dataLayer).toEqual([{ event: 'referral_menu_opened', referral_partner: 'klook', city: 'Seoul' }]);
    });

    it('push a link click, leaving out what is not known', () => {
        trackReferralLinkClicked({
            partner: 'klook', category: 'hotels', placement: 'map_menu', city: null, checkIn: '2027-01-12', checkOut: null,
        });
        expect(window.dataLayer).toEqual([{
            event: 'referral_link_clicked', referral_partner: 'klook', category: 'hotels', placement: 'map_menu', check_in: '2027-01-12',
        }]);
    });
});

describe('the lounge event', () => {
    it('pushes a click on a lounge, with its price as LoungePair gave it', () => {
        trackLoungeClicked({
            partner: 'loungepair', placement: 'flight_results', airport: 'MNL', leg: 'outbound', kind: 'spa',
            loungeId: 'MNL-2', position: 2, price: 35, currency: 'USD',
        });
        expect(window.dataLayer).toEqual([{
            event: 'lounge_clicked', referral_partner: 'loungepair', placement: 'flight_results', airport: 'MNL', leg: 'outbound', kind: 'spa',
            lounge_id: 'MNL-2', position: 2, price: 35, currency: 'USD',
        }]);
    });

    it('leaves out the price of a lounge that has none', () => {
        trackLoungeClicked({
            partner: 'loungepair', placement: 'lounges_page', airport: 'ICN', leg: 'return', kind: 'spa',
            loungeId: 'ICN-9', position: 9, price: null, currency: null,
        });
        expect(window.dataLayer).toEqual([{
            event: 'lounge_clicked', referral_partner: 'loungepair', placement: 'lounges_page', airport: 'ICN', leg: 'return', kind: 'spa',
            lounge_id: 'ICN-9', position: 9,
        }]);
    });
});
