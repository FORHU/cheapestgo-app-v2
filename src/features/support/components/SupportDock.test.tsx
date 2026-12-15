/**
 * The spot a page offers the support launcher (the search map's card row, on a phone).
 */

import { render } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { SupportDock } from '@/features/support/components/SupportDock';
import { useSupportWidget } from '@/features/support/lib/supportWidget.store';

/** jsdom has no matchMedia; give it one that answers "below lg" as told. */
function screenBelowLg(yes: boolean) {
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
        matches: yes, media: query, addEventListener: vi.fn(), removeEventListener: vi.fn(),
    })) as never;
}

describe('SupportDock', () => {
    const original = window.matchMedia;

    beforeEach(() => useSupportWidget.setState({ dock: null }));
    afterEach(() => { window.matchMedia = original; });

    it('claims a spot for the launcher below lg, and lets it go when it leaves', () => {
        screenBelowLg(true);
        const view = render(<SupportDock />);
        const dock = useSupportWidget.getState().dock;
        expect(dock).not.toBeNull();
        expect(view.container.contains(dock)).toBe(true);

        view.unmount();
        expect(useSupportWidget.getState().dock).toBeNull();
    });

    it('takes nothing from lg up, where the launcher keeps its corner', () => {
        screenBelowLg(false);
        const view = render(<SupportDock />);
        expect(useSupportWidget.getState().dock).toBeNull();
        expect(view.container).toBeEmptyDOMElement();
    });
});
