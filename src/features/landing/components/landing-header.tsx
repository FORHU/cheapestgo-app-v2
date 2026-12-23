'use client';

import { Suspense } from 'react';
import { useTranslations } from 'next-intl';
import { Moon, Sun } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { cn } from '@/shared/lib/cn';
import { useAuthStore } from '@/shared/stores/auth.store';
import { useTheme } from '@/shared/components/ThemeContext';
import { CurrencySelector } from '@/shared/components/common/CurrencySelector';
import { LocaleSelector } from '@/shared/components/common/LocaleSelector';
import { SELECTOR_TONES, type SelectorVariant } from '@/shared/components/common/selector-tone';
import { LogoWordmark } from './logo-wordmark';
import { ShoproByline } from './shopro-byline';
import { useBrandName } from '@/shared/components/BrandProvider';
import { brandProfile } from '@/shared/lib/brand';
import SignInDropdown from '@/shared/auth/SignInDropdown';
import { useBookingsHref } from '@/features/trips/lib/bookings-href';

/**
 * The landing page's own header: transparent over the dark canvas, carrying the
 * wordmark, the locale and currency menus, and sign in.
 *
 * Deliberately not the app-wide `<Header />`, which is themed and sticky.
 *
 * Below 761px the row of controls gives way to sign in alone (`AccountControl`), so
 * the search bar keeps the rest of the viewport. The language, the currency and the
 * theme are in the bottom bar's settings sheet there (`SettingsPanel`).
 *
 * `tone` is the same choice the menus make (`SELECTOR_TONES`). `onDark` is the
 * landing page's. `default` is the same bar on a page that follows the theme —
 * the bookings page, on the results pages' flat ground — where it also has to
 * carry the theme switch, since it stands in for the only header that had one.
 */
function LandingHeaderContent({ tone }: { tone: SelectorVariant }) {
    const tAll = useTranslations();
    const brand = useBrandName();
    const { offersLocaleAndCurrency: offersChoice, shoproService } = brandProfile(brand);
    const themed = tone === 'default';
    const bookingsHref = useBookingsHref();

    return (
        <header
            className={cn(
                themed
                    // Sticky on the page's own ground (`.flat-ground-strip`, globals.css): a
                    // list scrolls under it, and a transparent bar would print the
                    // cards through the logo.
                    ? 'flat-ground-strip sticky top-0 z-30'
                    // Fixed, not in flow: the Journey's scroll track has to start at the very top of the
                    // page so the first wheel notch on the hero snaps to the next section, and the
                    // navbar has to stay on screen through every stage rather than scrolling away. The
                    // soft scrim keeps its white controls legible over the lighter sky/daylight stages.
                    // The safe-area insets because it is fixed, outside the app shell that pads for
                    // them: clear of the status bar in the installed app, and of a notch on its side.
                    // `landing-header`: on the screens that get the Journey's stacked page, which
                    // scrolls under it, globals.css gives it a ground of its own.
                    : 'landing-header fixed inset-x-0 top-0 z-[5] bg-linear-to-b from-[#020617]/55 to-transparent pt-[env(safe-area-inset-top,0px)] pl-[env(safe-area-inset-left,0px)] pr-[env(safe-area-inset-right,0px)]',
            )}
        >
            {/* The gap closes up below 360px: with the logo (and on AirangGo "by SHOPRO") and sign
                in on one row, a 320px phone has no 24px to spare between them. */}
            <div className="mx-auto flex max-w-[1240px] items-center justify-between gap-6 px-6 py-[18px] max-[359px]:gap-3">
                {/* "AirangGo by SHOPRO" on a brand that is a SHOPRO service: the wordmark is
                    still the home link, and the SHOPRO mark goes to SHOPRO (`ShoproByline`). */}
                <div className="flex shrink-0 items-center">
                    <Link href="/" aria-label={`${brand} home`} className="flex shrink-0 items-center">
                        {/* The paper-plane logos are wide — CheapestGo's is 177px at this size,
                            AirangGo's 142px plus 70 of "by SHOPRO" — so on a phone the logo steps
                            down, to leave sign in its width on one line. */}
                        <LogoWordmark height={44} tone={tone} className="max-[399px]:h-9 max-[359px]:h-8" />
                    </Link>
                    {shoproService && <ShoproByline tone={tone} />}
                </div>

                {/* On the landing page, dark whatever the app theme is, both menus take
                    the `onDark` tone rather than the themed one. */}
                <div className="hidden items-center gap-3 min-[761px]:flex">
                    {/* Shown signed out too, when it goes to sign in first and on to the
                        bookings after (`useBookingsHref`). Drawn in the menus' trigger tone
                        so it sits with them. */}
                    <Link
                        href={bookingsHref}
                        className={cn('rounded-lg px-2 py-1 text-xs font-medium transition-colors', SELECTOR_TONES[tone].trigger)}
                    >
                        {tAll('nav.bookings')}
                    </Link>
                    {/* A brand selling to one country in one currency does not ask. See
                        `offersLocaleAndCurrency` — the locales still route, this is the
                        invitation to choose, not the choice. */}
                    {offersChoice && (
                        <>
                            <LocaleSelector variant={tone} />
                            <CurrencySelector variant={tone} />
                        </>
                    )}
                    {themed && <ThemeSwitch />}

                    <div className="ml-1">
                        <AccountControl tone={tone} />
                    </div>
                </div>

                <div className="min-[761px]:hidden">
                    <AccountControl tone={tone} touch />
                </div>
            </div>
        </header>
    );
}

/**
 * Sign in, at every width. Signed out, v1's gradient, blue-600 → cyan-500, like every
 * button on this page, to the full-page sign-in screen. Signed in, the app header's
 * round profile button and its menu, as in v1.
 *
 * `touch` is the phone's: the button grows to a 44px target, where on a desktop the
 * pointer needs none.
 */
function AccountControl({ tone, touch = false }: { tone: SelectorVariant; touch?: boolean }) {
    const user = useAuthStore((s) => s.user);
    const tAll = useTranslations();

    if (user) return <SignInDropdown tone={tone} triggerClassName={touch ? 'p-2' : undefined} />;

    return (
        <Link
            href="/login"
            className={cn(
                // `whitespace-nowrap`: squeezed by a wide logo, the label broke a letter to a
                // line ("로 / 그 / 인") rather than staying a button.
                'whitespace-nowrap rounded-full bg-linear-to-r from-blue-600 to-cyan-500 px-5 text-sm font-semibold text-white shadow-lg shadow-blue-600/30 transition-[filter] duration-150 hover:brightness-110',
                touch ? 'inline-flex h-11 items-center' : 'block py-2.5',
            )}
        >
            {tAll('nav.signIn')}
        </Link>
    );
}

/**
 * Light / dark, in the menus' trigger tone.
 *
 * The icon is picked by `dark:` rather than from the theme in JS: the server render
 * starts light whatever the page is, and the icon should be right from first paint.
 * Its own component so the landing page, which has no theme to switch, never asks
 * for one.
 */
function ThemeSwitch() {
    const tAll = useTranslations();
    const { theme, toggleTheme } = useTheme();
    const label = theme === 'dark' ? tAll('theme.switchToLight') : tAll('theme.switchToDark');
    return (
        <button
            type="button"
            onClick={toggleTheme}
            aria-label={label}
            title={label}
            className={cn('rounded-lg p-1.5 transition-colors', SELECTOR_TONES.default.trigger)}
        >
            <Moon size={16} className="dark:hidden" aria-hidden />
            <Sun size={16} className="hidden dark:block" aria-hidden />
        </button>
    );
}

/**
 * CurrencySelector reads useSearchParams, which bails out of prerendering, so the
 * landing page cannot export without a boundary around it: without this, building
 * /en fails with "useSearchParams() should be wrapped in a suspense boundary".
 * `shared/components/header.tsx` wraps the app-wide header the same way.
 */
export function LandingHeader({ tone = 'onDark' }: { tone?: SelectorVariant }) {
    return (
        <Suspense fallback={null}>
            <LandingHeaderContent tone={tone} />
        </Suspense>
    );
}
