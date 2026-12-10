import React from 'react';
import { fireEvent, screen } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { renderWithIntl } from '@/shared/testing/renderWithIntl';

import { DealCode, canShow } from '../components/partner-actions';
import { ownFlightPick, ownHotelPick, partnerPick } from './fixtures';

describe('canShow', () => {
    it('shows our own stay only where the page can link to it', () => {
        expect(canShow(ownHotelPick, {})).toBe(false);
        expect(canShow(ownHotelPick, { hotelHref: id => `/property/${id}` })).toBe(true);
    });

    it('shows our own fare only where the page can select it', () => {
        expect(canShow(ownFlightPick, {})).toBe(false);
        expect(canShow(ownFlightPick, { onFlightPick: () => undefined })).toBe(true);
    });

    it('shows a partner link only when it is https', () => {
        expect(canShow(partnerPick(), {})).toBe(true);
        expect(canShow(partnerPick({ target: { type: 'external', url: 'http://partner.example' } }), {})).toBe(false);
        expect(canShow(partnerPick({ target: { type: 'external', url: 'javascript:alert(1)' } }), {})).toBe(false);
    });
});

describe('DealCode', () => {
    it("shows a deal's code, copies it, and says so", async () => {
        const writeText = vi.fn().mockResolvedValue(undefined);
        Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
        renderWithIntl(<DealCode code="CHEAPGO15" />);
        expect(screen.getByText('CHEAPGO15')).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Copy' }));
        expect(writeText).toHaveBeenCalledWith('CHEAPGO15');
        expect(await screen.findByRole('button', { name: 'Copied' })).toBeInTheDocument();
    });
});
