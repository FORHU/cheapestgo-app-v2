import React from 'react';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { renderWithIntl } from '@/shared/testing/renderWithIntl';
import { autocompleteDestinations } from '../api/destinations.api';
import { SearchBar } from './search-bar';

vi.mock('../api/destinations.api', () => ({ autocompleteDestinations: vi.fn() }));

const hotel = { type: 'hotel' as const, id: 'h1', title: 'Central Hotel', subtitle: 'Tokyo, JP', countryCode: 'JP' };

describe('searching from hotel results', () => {
    function search() {
        const submit = vi.fn();
        renderWithIntl(<SearchBar summary="Tokyo" searching={false} theme="light" onSubmit={submit} />);
        const input = screen.getByRole('combobox');
        fireEvent.focus(input);
        fireEvent.change(input, { target: { value: 'central hotel' } });
        fireEvent.click(screen.getByRole('button', { name: 'Search stays' }));
        return submit;
    }

    it('resolves an exact name when Search is pressed before suggestions arrive', async () => {
        vi.mocked(autocompleteDestinations).mockResolvedValue([hotel]);
        const submit = search();
        await waitFor(() => expect(submit).toHaveBeenCalledWith(hotel.title, hotel));
    });

    it('waits for the guest to choose when properties share a name', async () => {
        const other = { ...hotel, id: 'h2', subtitle: 'Osaka, JP' };
        vi.mocked(autocompleteDestinations).mockResolvedValue([hotel, other]);
        const submit = search();
        const option = await screen.findByRole('button', { name: /Osaka/ });
        expect(submit).not.toHaveBeenCalled();
        fireEvent.mouseDown(option);
        expect(submit).toHaveBeenCalledWith(other.title, other);
    });
});
