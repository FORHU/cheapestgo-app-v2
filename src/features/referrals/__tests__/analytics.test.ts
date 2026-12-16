import { describe, it, expect, beforeEach } from 'vitest';
import { trackReferralLinkClicked, trackReferralMenuOpened } from '../lib/analytics';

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
