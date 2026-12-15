import { beforeEach, describe, expect, it } from 'vitest';
import { openSupportAfterSignIn, takeSupportAfterSignIn, useSupportWidget } from './supportWidget.store';

/** "Open the chat once they have signed in", carried across the trip to sign in and back. */
describe('openSupportAfterSignIn / takeSupportAfterSignIn', () => {
    beforeEach(() => sessionStorage.clear());

    it('is false when nobody asked', () => {
        expect(takeSupportAfterSignIn()).toBe(false);
    });

    it('is true once, then gone', () => {
        openSupportAfterSignIn(1_000);
        expect(takeSupportAfterSignIn(2_000)).toBe(true);
        expect(takeSupportAfterSignIn(3_000)).toBe(false);
    });

    it('lapses after half an hour, so a later sign-in is not met by a chat nobody wants', () => {
        openSupportAfterSignIn(0);
        expect(takeSupportAfterSignIn(30 * 60 * 1000)).toBe(false);
        expect(sessionStorage.length).toBe(0);
    });

    it('ignores a value it did not write', () => {
        sessionStorage.setItem('cg-support-after-sign-in', 'soon');
        expect(takeSupportAfterSignIn()).toBe(false);
    });
});

/** The spot a page offers the launcher (SupportDock). */
describe('claimDock / releaseDock', () => {
    beforeEach(() => useSupportWidget.setState({ dock: null }));

    it('a spot that leaves after another took over does not take the launcher with it', () => {
        // The card rail and its "Show stays" button swap with an exit animation, so the new
        // spot is claimed before the old one is released.
        const leaving = document.createElement('span');
        const arriving = document.createElement('span');
        const { claimDock, releaseDock } = useSupportWidget.getState();

        claimDock(leaving);
        claimDock(arriving);
        releaseDock(leaving);

        expect(useSupportWidget.getState().dock).toBe(arriving);
    });
});
