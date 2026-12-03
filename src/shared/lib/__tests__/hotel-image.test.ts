import { describe, it, expect } from 'vitest';
import { hotelImage, HOTEL_IMAGE_SIZE } from '../hotel-image';

/**
 * The photographs are not ours and the sizes are not negotiable: the CDN serves six variants
 * and refuses everything else with a 400. These hold the rewrite to that set and, more
 * importantly, hold it to leaving other suppliers' URLs alone.
 */

const WORLDOTA =
    'https://cdn.worldota.net/t/1024x768/content/4e/4a/4e4a800e85884f56c49c95cf1dc3f264b18814ad.JPEG';

describe('a supplier photograph', () => {
    it('is asked for at the size the surface shows', () => {
        expect(hotelImage(WORLDOTA, HOTEL_IMAGE_SIZE.thumb)).toBe(
            'https://cdn.worldota.net/t/240x240/content/4e/4a/4e4a800e85884f56c49c95cf1dc3f264b18814ad.JPEG',
        );
        expect(hotelImage(WORLDOTA, HOTEL_IMAGE_SIZE.pin)).toContain('/t/120x120/');
        expect(hotelImage(WORLDOTA, HOTEL_IMAGE_SIZE.card)).toContain('/t/640x400/');
        expect(hotelImage(WORLDOTA, HOTEL_IMAGE_SIZE.full)).toContain('/t/1024x768/');
    });

    it('keeps everything but the size segment', () => {
        const out = hotelImage(WORLDOTA, HOTEL_IMAGE_SIZE.thumb);
        expect(out).toMatch(/4e4a800e85884f56c49c95cf1dc3f264b18814ad\.JPEG$/);
        expect(out.match(/\/t\//g)).toHaveLength(1);
    });

    it('is rewritten whatever size it was stored at', () => {
        // The sync bakes in 1024x768 today; the column holds whatever it held before.
        for (const from of ['120x120', '240x240', 'x220', 'x500', '640x400', '1024x768']) {
            const url = WORLDOTA.replace('1024x768', from);
            expect(hotelImage(url, HOTEL_IMAGE_SIZE.card)).toContain('/t/640x400/');
        }
    });
});

describe('anything else', () => {
    it('is left exactly as it is', () => {
        // Hotels reach this site from more than one supplier. A URL whose shape we do not know
        // is one we must not take apart: a wrong guess is a 404, and a photograph that is
        // merely too large still shows the room.
        for (const url of [
            'https://images.tgx.example/hotel/123/room.jpg',
            'https://cdn.example.com/t/1024x768/photo.jpg',
            'https://cheapestgo.com/api/v2/photos/poi?name=Cafe',
            '',
        ]) {
            expect(hotelImage(url, HOTEL_IMAGE_SIZE.pin)).toBe(url);
        }
    });

    it('survives a worldota URL with no size segment', () => {
        const odd = 'https://cdn.worldota.net/content/4e/4a/photo.JPEG';
        expect(hotelImage(odd, HOTEL_IMAGE_SIZE.pin)).toBe(odd);
    });
});
