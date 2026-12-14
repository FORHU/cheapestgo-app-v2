/**
 * "AirangGo by SHOPRO": AirangGo is a SHOPRO service, and SHOPRO links its users to it. The
 * header names SHOPRO after the wordmark and the footer says whose service this is. CheapestGo
 * is not SHOPRO's and shows neither.
 */

import React from 'react';
import { screen } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderWithIntl } from '@/shared/testing/renderWithIntl';
import { brandProfile } from '@/shared/lib/brand';
import ko from '@/locales/ko.json';

const brand = vi.hoisted(() => ({ name: 'AirangGo' }));
const shopro = vi.hoisted(() => ({ url: '' }));

vi.mock('@/shared/components/BrandProvider', async () => {
    const { brandWordmark, brandProfile: profile } = await import('@/shared/lib/brand');
    return {
        useBrandName:     () => brand.name,
        useBrandWordmark: () => brandWordmark(brand.name),
        useBrandProfile:  () => profile(brand.name),
    };
});
// The real logo paths, with the URL this test sets: it is still the TODO placeholder (empty).
vi.mock('@/shared/config/shopro', async (importOriginal) => {
    const real = await importOriginal<typeof import('@/shared/config/shopro')>();
    return {
        ...real,
        get SHOPRO_URL() { return shopro.url; },
    };
});
vi.mock('@/i18n/navigation', () => ({
    Link: ({ children, href, ...rest }: { children: React.ReactNode; href: string }) => <a href={href} {...rest}>{children}</a>,
    usePathname: () => '/',
    useRouter: () => ({ push: vi.fn() }),
}));
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams() }));
vi.mock('@/shared/components/ThemeContext', () => ({
    useTheme: () => ({ theme: 'light', toggleTheme: vi.fn() }),
}));
vi.mock('@/shared/components/common/LocaleSelector', () => ({ LocaleSelector: () => null }));
vi.mock('@/shared/components/common/CurrencySelector', () => ({ CurrencySelector: () => null }));

import { LandingHeader } from './landing-header';
import { LandingFooter } from './landing-footer';

beforeEach(() => {
    brand.name = 'AirangGo';
    shopro.url = '';
});

describe('the brand rule', () => {
    it('AirangGo is a SHOPRO service', () => {
        expect(brandProfile('AirangGo').shoproService).toBe(true);
    });

    /** The Korean deployment still starts under its pre-rebrand name until it is rebuilt. */
    it('so is AirangGo under its old name', () => {
        expect(brandProfile('GeomeeGo').shoproService).toBe(true);
    });

    it('CheapestGo is not', () => {
        expect(brandProfile('CheapestGo').shoproService).toBe(false);
    });
});

describe('the header', () => {
    it('reads "AirangGo by SHOPRO", the wordmark still the home link', () => {
        renderWithIntl(<LandingHeader />);

        expect(screen.getByRole('link', { name: 'AirangGo home' })).toHaveAttribute('href', '/');
        expect(screen.getByRole('img', { name: 'AirangGo' })).toBeInTheDocument();
        expect(screen.getByText('by')).toBeInTheDocument();
        // The landing page is dark in either theme, so it takes the logo drawn for a dark ground.
        expect(screen.getByRole('img', { name: 'SHOPRO' })).toHaveAttribute('src', '/images/shopro/shopro-wordmark-dark.svg');
    });

    it('links the mark to SHOPRO, in the same tab, once the URL is set', () => {
        shopro.url = 'https://shopro.test/';

        renderWithIntl(<LandingHeader />);

        const link = screen.getByRole('link', { name: 'SHOPRO' });
        expect(link).toHaveAttribute('href', 'https://shopro.test/');
        expect(link).not.toHaveAttribute('target');
    });

    /** No dead link while SHOPRO's URL is still the TODO placeholder. */
    it('shows the mark without a link while the URL is not set', () => {
        renderWithIntl(<LandingHeader />);

        expect(screen.queryByRole('link', { name: 'SHOPRO' })).not.toBeInTheDocument();
        expect(screen.getByRole('img', { name: 'SHOPRO' })).toBeInTheDocument();
    });

    /** On a page that follows the theme, the light-ground logo and the dark-ground one, one per theme. */
    it('carries both logos where the header follows the theme', () => {
        renderWithIntl(<LandingHeader tone="default" />);

        const srcs = screen.getAllByRole('img', { name: 'SHOPRO' }).map((img) => img.getAttribute('src'));
        expect(srcs).toEqual(['/images/shopro/shopro-wordmark-light.svg', '/images/shopro/shopro-wordmark-dark.svg']);
    });

    it('names no SHOPRO on CheapestGo', () => {
        brand.name = 'CheapestGo';

        renderWithIntl(<LandingHeader />);

        expect(screen.queryByRole('img', { name: 'SHOPRO' })).not.toBeInTheDocument();
        expect(screen.queryByText('by')).not.toBeInTheDocument();
    });
});

describe('the footer', () => {
    it('says AirangGo is a SHOPRO service', () => {
        renderWithIntl(<LandingFooter />);

        expect(screen.getByText('AirangGo is a SHOPRO service')).toBeInTheDocument();
    });

    it('says it in Korean on the Korean site', () => {
        renderWithIntl(<LandingFooter />, { locale: 'ko', messages: ko as never });

        expect(screen.getByText('AirangGo는 SHOPRO의 서비스입니다')).toBeInTheDocument();
    });

    it('says nothing of SHOPRO on CheapestGo', () => {
        brand.name = 'CheapestGo';

        renderWithIntl(<LandingFooter />);

        expect(screen.queryByText(/SHOPRO/)).not.toBeInTheDocument();
    });
});
