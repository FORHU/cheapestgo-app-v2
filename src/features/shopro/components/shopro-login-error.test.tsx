import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { describe, it, expect, vi } from 'vitest';
import en from '@/locales/en.json';

const params = vi.hoisted(() => ({ value: new URLSearchParams() }));
vi.mock('next/navigation', () => ({ useSearchParams: () => params.value }));

import { ShoproLoginError } from './shopro-login-error';

const show = (query: string) => {
    params.value = new URLSearchParams(query);
    return render(<NextIntlClientProvider locale="en" messages={en}><ShoproLoginError /></NextIntlClientProvider>);
};

describe('ShoproLoginError', () => {
    it('says why a SHOPRO sign-in ended, with its reference', () => {
        show('error=shopro_denied&ref=0123456789ab');
        expect(screen.getByRole('alert')).toHaveTextContent('SHOPRO sign-in was cancelled');
        expect(screen.getByRole('alert')).toHaveTextContent('Reference: 0123456789ab');
    });

    it('does not print a reference that is not one of ours', () => {
        show('error=shopro_failed&ref=<script>');
        expect(screen.getByRole('alert')).not.toHaveTextContent('Reference');
    });

    it('stays out of the way for other errors and none', () => {
        show('error=oauth_denied');
        expect(screen.queryByRole('alert')).toBeNull();
    });
});
