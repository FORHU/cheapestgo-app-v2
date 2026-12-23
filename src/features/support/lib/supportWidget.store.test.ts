import { beforeEach, describe, expect, it } from 'vitest';
import { openSupportAfterSignIn, takeSupportAfterSignIn, takeSupportCaseAfterSignIn } from './supportWidget.store';

/** "Open the chat once they have signed in", carried across the trip to sign in and back. */
describe('openSupportAfterSignIn / takeSupportAfterSignIn', () => {
    beforeEach(() => sessionStorage.clear());

    it('keeps only the requested case across an external sign-in', () => {
        const id = '11300000-0000-4000-8000-000000000009';
        window.history.replaceState({}, '', '/?supportCase=' + id);
        openSupportAfterSignIn(1000);
        window.history.replaceState({}, '', '/');
        expect(takeSupportCaseAfterSignIn(2000)).toBe(id);
        expect(takeSupportCaseAfterSignIn(2000)).toBeUndefined();
        expect(takeSupportAfterSignIn(2000)).toBe(true);
    });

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
