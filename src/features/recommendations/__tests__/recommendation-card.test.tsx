import React from 'react';
import { screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { renderWithIntl } from '@/shared/testing/renderWithIntl';
import ko from '@/locales/ko.json';

vi.mock('@/i18n/navigation', () => ({
    Link: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
        <a href={href} {...rest}>{children}</a>
    ),
}));

import { RecommendationCard } from '../components/recommendation-card';
import { DEAL_URL, PARTNER_URL, dealPick, ownFlightPick, ownHotelPick, partnerPick } from './fixtures';

describe('RecommendationCard', () => {
    it('opens a partner pick in a new tab as a sponsored link, labelled Sponsored', () => {
        renderWithIntl(<RecommendationCard pick={partnerPick()} />);
        const link = screen.getByRole('link', { name: /open getyourguide/i });
        expect(link).toHaveAttribute('href', PARTNER_URL);
        expect(link).toHaveAttribute('target', '_blank');
        expect(link).toHaveAttribute('rel', 'sponsored noopener');
        expect(screen.getByText('Sponsored')).toBeInTheDocument();
    });

    it('writes the sentence around a partner brand when Grok gave no reason', () => {
        renderWithIntl(<RecommendationCard pick={partnerPick()} />);
        expect(screen.getByText('Tours and things to do on GetYourGuide')).toBeInTheDocument();
    });

    it("shows Grok's reason when there is one", () => {
        renderWithIntl(<RecommendationCard pick={partnerPick({ reason: 'Day tours from the centre.' })} />);
        expect(screen.getByText('Day tours from the centre.')).toBeInTheDocument();
        expect(screen.queryByText(/Tours and things to do/)).not.toBeInTheDocument();
    });

    it('links an own hotel to its page, unlabelled, with its nightly rate', () => {
        renderWithIntl(<RecommendationCard pick={ownHotelPick} hotelHref={id => `/property/${id}?adults=2`} />);
        expect(screen.getByRole('link', { name: 'View stay' })).toHaveAttribute('href', '/property/h-cheap?adults=2');
        expect(screen.getByText('$60 / night')).toBeInTheDocument();
        expect(screen.queryByText('Sponsored')).not.toBeInTheDocument();
    });

    it("hands an own flight to the page's own select", () => {
        const onFlightPick = vi.fn();
        renderWithIntl(<RecommendationCard pick={ownFlightPick} onFlightPick={onFlightPick} />);
        fireEvent.click(screen.getByRole('button', { name: 'Select flight' }));
        expect(onFlightPick).toHaveBeenCalledWith('o11');
        expect(screen.getByText('$190 total')).toBeInTheDocument();
    });

    it('marks a cached Aviasales fare as an indicative "from" price', () => {
        renderWithIntl(<RecommendationCard pick={partnerPick({
            kind: 'flight', title: '5J MNL → SEL', brand: 'Aviasales',
            price: { amount: 182, currency: 'USD', basis: 'from' },
        })} />);
        expect(screen.getByText('from $182')).toBeInTheDocument();
        // Travelpayouts allows cached fares in recommendations if they are marked this way (2026-12-09)
        expect(screen.getByText('Indicative price from searches in the last 2 days. Current fares and availability may differ.'))
            .toBeInTheDocument();
    });

    it("shows a deal's end date, terms and code in place of the general partner line", () => {
        renderWithIntl(<RecommendationCard pick={dealPick()} />);
        expect(screen.getByRole('heading', { name: 'Lotte World, 15% off' })).toBeInTheDocument();
        expect(screen.getByText('Ends 31 Dec 2026')).toBeInTheDocument();
        expect(screen.getByText('New users only')).toBeInTheDocument();
        expect(screen.getByText('CHEAPGO15')).toBeInTheDocument();
        expect(screen.queryByText(/Tours and things to do/)).not.toBeInTheDocument();
        expect(screen.getByRole('link', { name: /open traveloka/i })).toHaveAttribute('href', DEAL_URL);
    });

    it("copies a deal's code, and says so", async () => {
        const writeText = vi.fn().mockResolvedValue(undefined);
        Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
        renderWithIntl(<RecommendationCard pick={dealPick()} />);
        fireEvent.click(screen.getByRole('button', { name: 'Copy' }));
        expect(writeText).toHaveBeenCalledWith('CHEAPGO15');
        expect(await screen.findByRole('button', { name: 'Copied' })).toBeInTheDocument();
    });

    it('shows a plain tracking link with only what it has: no code, no end date', () => {
        renderWithIntl(<RecommendationCard pick={dealPick(
            { endsOn: null, code: null, terms: null },
            { title: 'Seoul city pass', brand: 'Klook' },
        )} />);
        expect(screen.getByRole('heading', { name: 'Seoul city pass' })).toBeInTheDocument();
        expect(screen.getByRole('link', { name: /open klook/i })).toBeInTheDocument();
        expect(screen.queryByRole('button')).not.toBeInTheDocument();
        expect(screen.queryByText(/^Ends/)).not.toBeInTheDocument();
        expect(screen.queryByText(/Tours and things to do/)).not.toBeInTheDocument();
    });

    it("dates a deal's end in the page language", () => {
        renderWithIntl(<RecommendationCard pick={dealPick()} />, { locale: 'ko', messages: ko as never });
        expect(screen.getByText('2026년 12월 31일 종료')).toBeInTheDocument();
    });

    it('renders nothing for a link that is not https, or a pick the page cannot act on', () => {
        const { container } = renderWithIntl(
            <>
                <RecommendationCard pick={partnerPick({ target: { type: 'external', url: 'javascript:alert(1)' } })} />
                <RecommendationCard pick={ownHotelPick} />
                <RecommendationCard pick={ownFlightPick} />
            </>,
        );
        expect(container).toBeEmptyDOMElement();
    });

    it('speaks the page language', () => {
        renderWithIntl(<RecommendationCard pick={partnerPick()} />, { locale: 'ko', messages: ko as never });
        expect(screen.getByText('스폰서')).toBeInTheDocument();
        expect(screen.getByText('GetYourGuide의 투어 및 즐길 거리')).toBeInTheDocument();
    });
});
