import React from 'react';
import { screen, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderWithIntl } from '@/shared/testing/renderWithIntl';

const get = vi.hoisted(() => vi.fn());
vi.mock('@/shared/lib/http', () => ({ http: { get } }));

import { PartnerBanner, PartnerBannerView } from '../components/partner-banner';
import { PARTNER_BANNERS, bannerFor, type PartnerBannerEntry } from '../config/banners';
import type { PartnerBanner as Banner } from '../api/banner.api';

/** Traveloka's, as api-v2 answers for the visitor's campaign. */
const TRAVELOKA: Banner = {
    href: 'https://prf.hn/click/camref:1100lMy/creativeref:1101l1',
    image: { src: 'https://prf.hn/display/camref:1100lMy/creativeref:1101l1', width: 728, height: 90, alt: 'Traveloka hotel deals' },
};
const answer = (banner: Banner | null) => ({ banner, market: { country: 'MY', traveloka: banner ? 'MY' : null } });

/** One from the app's own list: a Travelpayouts programme's creative, kept in public/images/partners/. */
const configured = (extra: Partial<PartnerBannerEntry> = {}): PartnerBannerEntry => ({
    id: 'tripcom-flights-728',
    brand: 'Trip.com',
    href: 'https://tp.media/r?marker=1&trs=2&p=3&u=https%3A%2F%2Fwww.trip.com%2Fflights',
    image: { src: '/images/partners/tripcom-flights-728x90.png', width: 728, height: 90, alt: 'Trip.com flight deals' },
    slots: ['flight_search'],
    ...extra,
});

beforeEach(() => { get.mockReset(); });

describe('PartnerBannerView', () => {
    it('shows the creative as issued, labelled Sponsored, opening in a new tab as a sponsored link', () => {
        renderWithIntl(<PartnerBannerView banner={TRAVELOKA} />);
        expect(screen.getByRole('complementary', { name: 'Partner offer' })).toBeInTheDocument();
        expect(screen.getByText('Sponsored')).toBeInTheDocument();
        const link = screen.getByRole('link', { name: 'Traveloka hotel deals' });
        expect(link).toHaveAttribute('href', TRAVELOKA.href);
        expect(link).toHaveAttribute('target', '_blank');
        expect(link).toHaveAttribute('rel', 'sponsored noopener');
        const img = screen.getByRole('img', { name: 'Traveloka hotel deals' });
        expect(img).toHaveAttribute('src', TRAVELOKA.image.src);
        expect(img).toHaveAttribute('width', '728');
        expect(img).toHaveAttribute('height', '90');
    });

    it('shows a creative kept in public/images/partners/', () => {
        const { href, image } = configured();
        renderWithIntl(<PartnerBannerView banner={{ href, image }} />);
        expect(screen.getByRole('img', { name: 'Trip.com flight deals' })).toHaveAttribute('src', '/images/partners/tripcom-flights-728x90.png');
    });

    it('shows nothing without a banner', () => {
        const { container } = renderWithIntl(<PartnerBannerView banner={null} />);
        expect(container).toBeEmptyDOMElement();
    });

    it('shows nothing whose link is not https, or whose image is neither https nor one of ours', () => {
        for (const banner of [
            { ...TRAVELOKA, href: 'javascript:alert(1)' },
            { ...TRAVELOKA, href: 'http://prf.hn/click/camref:1100lMy' },
            { ...TRAVELOKA, image: { ...TRAVELOKA.image, src: 'http://prf.hn/display/x' } },
            { ...TRAVELOKA, image: { ...TRAVELOKA.image, src: 'not a url' } },
            { ...TRAVELOKA, image: { ...TRAVELOKA.image, src: '/images/elsewhere/banner.png' } },
        ]) {
            const { container, unmount } = renderWithIntl(<PartnerBannerView banner={banner} />);
            expect(container).toBeEmptyDOMElement();
            unmount();
        }
    });
});

describe('bannerFor', () => {
    it('ships with no banners, so no slot shows one from the list yet', () => {
        expect(PARTNER_BANNERS).toEqual([]);
        expect(bannerFor('landing')).toBeNull();
    });

    it('takes the first banner that names the slot, and nothing for a slot none names', () => {
        const list = [configured({ id: 'first' }), configured({ id: 'second' })];
        expect(bannerFor('flight_search', list)?.id).toBe('first');
        expect(bannerFor('hotel_search', list)).toBeNull();
    });

    it('skips a banner whose link is not https or whose image is not one of ours', () => {
        expect(bannerFor('flight_search', [
            configured({ href: 'http://www.trip.com/' }),
            configured({ image: { ...configured().image, src: 'https://cdn.example/banner.png' } }),
        ])).toBeNull();
    });
});

describe('PartnerBanner', () => {
    it("asks api-v2 for its slot's banner and shows the answer", async () => {
        get.mockResolvedValue(answer(TRAVELOKA));
        renderWithIntl(<PartnerBanner slot="hotel_search" />);
        expect(await screen.findByRole('img', { name: 'Traveloka hotel deals' })).toBeInTheDocument();
        expect(get).toHaveBeenCalledWith('/recommendations/banner?slot=hotel_search');
    });

    it("shows the visitor's Traveloka banner before one from the list", async () => {
        get.mockResolvedValue(answer(TRAVELOKA));
        renderWithIntl(<PartnerBanner slot="flight_search" banners={[configured()]} />);
        expect(await screen.findByRole('img', { name: 'Traveloka hotel deals' })).toBeInTheDocument();
        expect(screen.queryByRole('img', { name: 'Trip.com flight deals' })).not.toBeInTheDocument();
    });

    it("shows the list's banner for the slot when api-v2 has none for this visitor", async () => {
        get.mockResolvedValue(answer(null));
        renderWithIntl(<PartnerBanner slot="flight_search" banners={[configured()]} />);
        const link = await screen.findByRole('link', { name: 'Trip.com flight deals' });
        expect(link).toHaveAttribute('href', configured().href);
        expect(link).toHaveAttribute('rel', 'sponsored noopener');
    });

    it("shows the list's banner when the call fails", async () => {
        get.mockRejectedValue(Object.assign(new Error('Not found'), { status: 404 }));
        renderWithIntl(<PartnerBanner slot="flight_search" banners={[configured()]} />);
        expect(await screen.findByRole('img', { name: 'Trip.com flight deals' })).toBeInTheDocument();
    });

    it('shows nothing until api-v2 has answered, so one banner never swaps for another', () => {
        get.mockReturnValue(new Promise(() => {}));   // still asking
        const { container } = renderWithIntl(<PartnerBanner slot="flight_search" banners={[configured()]} />);
        expect(container).toBeEmptyDOMElement();
    });

    it('shows nothing when neither api-v2 nor the list has a banner, nor when the call fails', async () => {
        get.mockRejectedValue(Object.assign(new Error('Not found'), { status: 404 }));
        const { container } = renderWithIntl(<PartnerBanner slot="landing" />);
        expect(container).toBeEmptyDOMElement();
        await waitFor(() => expect(get).toHaveBeenCalledTimes(1));
        expect(container).toBeEmptyDOMElement();
    });
});
