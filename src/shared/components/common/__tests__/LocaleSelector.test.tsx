import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fireEvent, screen, within } from '@testing-library/react';
import { renderWithIntl } from '@/shared/testing/renderWithIntl';
import { BrandProvider } from '@/shared/components/BrandProvider';
import ko from '@/locales/ko.json';
import { LocaleSelector } from '../LocaleSelector';

/**
 * Picking a language shows the same page in that language, first time, without reloading it.
 *
 * The translations live in the locale layout, which a client-side navigation renders again, so
 * the switch can stay in the page: the visitor keeps their session and nothing flashes. It used
 * to reload the whole document, because the translations sat in the root layout, which a
 * navigation does not render — switched in place, the address changed while every string stayed
 * English, and the next pick went to /ko/ko.
 *
 * The search the visitor is looking at survives the switch: the query goes with the path.
 */

const pathname = vi.hoisted(() => ({ current: '/search' }));
const routerReplace = vi.hoisted(() => vi.fn());
const routerRefresh = vi.hoisted(() => vi.fn());
/** The build: null is CheapestGo's, 'ko' is AirangGo's. */
const build = vi.hoisted(() => ({ own: null as 'ko' | null }));

vi.mock('@/i18n/navigation', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/i18n/navigation')>()),
    usePathname: () => pathname.current,
    useRouter: () => ({ replace: routerReplace, push: vi.fn(), refresh: routerRefresh }),
}));
vi.mock('@/i18n/routing', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/i18n/routing')>()),
    get prefixlessLocale() { return build.own; },
}));

const realLocation = window.location;
const reload = vi.fn();
const SEARCH = '?destination=Seoul&checkIn=2026-11-13';

function pick(label: string) {
    fireEvent.click(screen.getByRole('button', { name: 'Select language' }));
    fireEvent.click(within(screen.getByRole('listbox')).getByText(label).closest('button')!);
}

beforeEach(() => {
    reload.mockReset();
    routerReplace.mockReset();
    routerRefresh.mockReset();
    build.own = null;
    Object.defineProperty(window, 'location', {
        configurable: true,
        value: { ...realLocation, search: SEARCH, hash: '', replace: reload, assign: reload, reload },
    });
});

afterEach(() => {
    Object.defineProperty(window, 'location', { configurable: true, value: realLocation });
});

describe('LocaleSelector', () => {
    it('shows the same page in the new language without reloading it, keeping the search', () => {
        pathname.current = '/search';
        renderWithIntl(<LocaleSelector />);

        pick('KR');

        expect(routerReplace).toHaveBeenCalledWith(`/search${SEARCH}`, { locale: 'ko' });
        expect(reload).not.toHaveBeenCalled();
    });

    it('switches back to English the same way', () => {
        pathname.current = '/deals';
        renderWithIntl(<LocaleSelector />, { locale: 'ko' });

        pick('EN');

        expect(routerReplace).toHaveBeenCalledWith(`/deals${SEARCH}`, { locale: 'en' });
        expect(reload).not.toHaveBeenCalled();
    });

    it('does nothing when the language picked is the one showing', () => {
        renderWithIntl(<LocaleSelector />);

        pick('EN');

        expect(routerReplace).not.toHaveBeenCalled();
        expect(reload).not.toHaveBeenCalled();
    });

    it('offers all four languages on CheapestGo, and has nothing to fetch again', () => {
        renderWithIntl(<LocaleSelector />);
        fireEvent.click(screen.getByRole('button', { name: 'Select language' }));
        expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual(['EN', 'KR', 'JP', 'CN']);

        fireEvent.click(screen.getByText('JP'));
        expect(routerRefresh).not.toHaveBeenCalled();
    });
});

describe('LocaleSelector on AirangGo', () => {
    const airanggo = (locale: 'en' | 'ko') => renderWithIntl(
        <BrandProvider name="AirangGo"><LocaleSelector /></BrandProvider>,
        locale === 'ko' ? { locale, messages: ko } : { locale },
    );

    it('offers Korean and English, Korean first', () => {
        build.own = 'ko';
        airanggo('ko');
        fireEvent.click(screen.getByRole('button', { name: 'Select language' }));
        expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual(['KR', 'EN']);
        expect(screen.getByRole('option', { selected: true })).toHaveTextContent('KR');
    });

    // Both languages share the address there, so the page already on screen would be reused.
    it('switches to English and back on the same address, fetching the page again', () => {
        build.own = 'ko';
        pathname.current = '/search';
        const view = airanggo('ko');
        pick('EN');
        expect(routerReplace).toHaveBeenLastCalledWith(`/search${SEARCH}`, { locale: 'en' });
        expect(routerRefresh).toHaveBeenCalledTimes(1);
        view.unmount();

        airanggo('en');
        pick('KR');
        expect(routerReplace).toHaveBeenLastCalledWith(`/search${SEARCH}`, { locale: 'ko' });
        expect(routerRefresh).toHaveBeenCalledTimes(2);
    });
});
