import { describe, it, expect } from 'vitest';

import { galleryWindow } from '../components/SelectedPropertyPopup';

/**
 * Every arrow click on the map's hotel card waited on a cold fetch from the supplier's CDN,
 * because the card only ever asked for the photo it was already showing. This picks what to
 * fetch before it is asked for; it is the whole of why the next click is instant, so the
 * wrap-around and the de-duplication are worth pinning down.
 */
describe('galleryWindow', () => {
    const photos = ['a', 'b', 'c', 'd', 'e'];

    it('warms the two ahead and the one behind', () => {
        expect(galleryWindow(photos, 1)).toEqual(['c', 'd', 'a']);
    });

    it('wraps past the end, because the arrows do', () => {
        expect(galleryWindow(photos, 4)).toEqual(['a', 'b', 'd']);
    });

    it('wraps before the start', () => {
        expect(galleryWindow(photos, 0)).toEqual(['b', 'c', 'e']);
    });

    it('never asks for the photo already on screen', () => {
        for (let i = 0; i < photos.length; i++) {
            expect(galleryWindow(photos, i)).not.toContain(photos[i]);
        }
    });

    /** Three slots over two photos would otherwise fetch the same address twice. */
    it('does not repeat a photo in a short gallery', () => {
        expect(galleryWindow(['a', 'b'], 0)).toEqual(['b']);
    });

    it('has nothing to warm when there is nowhere to go', () => {
        expect(galleryWindow(['a'], 0)).toEqual([]);
        expect(galleryWindow([], 0)).toEqual([]);
    });
});
