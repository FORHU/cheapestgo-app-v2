"use client";

import React, { Suspense, useState, useEffect } from 'react';
import { Link } from '@/i18n/navigation';
import { useRouter, usePathname } from '@/i18n/navigation';
import { Moon, Sun, Download } from 'lucide-react';
import { useTheme } from '@/shared/components/ThemeContext';
import SignInDropdown from '@/shared/auth/SignInDropdown';
import { useUserCurrency, useSearchActions } from '@/stores/searchStore';
import { useAuthStore } from '@/shared/auth/store';
import { usePWAInstall } from '@/contexts/PWAInstallContext';
import { CurrencySelector } from '@/shared/components/common/CurrencySelector';
import { LocaleSelector } from '@/shared/components/common/LocaleSelector';
import { useBrandName, useBrandProfile } from '@/shared/components/BrandProvider';
import { BrandLogo } from '@/shared/components/BrandLogo';
import { cn } from '@/shared/lib/cn';
import { useTranslations } from 'next-intl';
import { useSupportWidget } from '@/features/support/lib/supportWidget.store';
import { useBookingsHref } from '@/features/trips/lib/bookings-href';

const HeaderContent = () => {
  const bookingsHref = useBookingsHref();
  const { theme, toggleTheme } = useTheme();
  const router = useRouter();
  const pathname = usePathname();
  const [mounted, setMounted] = useState(false);

  const _userCurrency = useUserCurrency();
  const { setUserCurrency, setUserCountry } = useSearchActions();
  const { user: _user } = useAuthStore();
  const { triggerInstall } = usePWAInstall();
  const t = useTranslations('nav');
  const tTheme = useTranslations('theme');
  // The brand being shown, not the one the build was made for: a deployment with the brand
  // preview on can show either.
  const brandName = useBrandName();
  const { offersLocaleAndCurrency: offersChoice, wordmark: art } = useBrandProfile();
  const requestSupport = useSupportWidget((s) => s.requestOpen);

  useEffect(() => {
    setMounted(true);
  }, []);

  const _handleCurrencySelect = (currencyCode: string, countryCode: string) => {
    setUserCurrency(currencyCode);
    setUserCountry(countryCode);
    if (pathname.includes('/property/') || pathname.includes('/flights')) {
      const params = new URLSearchParams(window.location.search);
      params.set('currency', currencyCode);
      router.replace(`${pathname}?${params.toString()}`);
    }
  };

  const { isInstallable, isIOS, isInstalled } = usePWAInstall();
  const showInstallButton = !isInstalled && (isInstallable || isIOS);

  return (
    <>
      <header suppressHydrationWarning className={cn(
        // pt: under the status bar in the installed app (`black-translucent`, layout.tsx), 0 in a browser.
        "sticky top-0 z-60 w-full pt-[env(safe-area-inset-top,0px)] border-b border-slate-200 dark:border-white/5 bg-white/70 dark:bg-obsidian/70 backdrop-blur-xl transition-colors landscape-compact-header",
      )}>
        <div suppressHydrationWarning className="max-w-[1400px] mx-auto px-4 sm:px-6 h-11 md:h-14 flex items-center justify-between landscape-compact-header">
          {/* Logo */}
          <Link href="/" className="flex items-center gap-2 hover:opacity-80 transition-opacity shrink-0">
            {/* The brand's logo (`BrandProfile.wordmark`): 28px in the phone's 44px bar, 32px —
                the landing header's — in the 56px one. */}
            {/* Not a heading. It was an <h1> on every page, so each page opened with a second H1
                reading only the brand name ahead of the one that says what the page is about. */}
            <span className="flex items-center">
              <BrandLogo art={art} alt={brandName} height={32} className="h-7 md:h-8" />
            </span>
          </Link>

          {/* Navigation Items*/}
          <nav className="flex items-center gap-1 sm:gap-2">
            {/* Open App */}
            {showInstallButton && (
              <button
                onClick={triggerInstall}
                className="flex min-h-9 min-w-9 items-center justify-center gap-1 px-2 sm:px-2.5 py-1 text-xs font-normal text-blue-600 dark:text-blue-400 border border-blue-600/20 dark:border-blue-400/20 rounded-full hover:bg-blue-50 dark:hover:bg-blue-500/10 transition-colors shrink-0"
              >
                <Download size={12} />
                <span className="hidden sm:inline">{t('openApp')}</span>
              </button>
            )}

            {/* Language and currency, for a brand that sells in more than one of each.
                See `offersLocaleAndCurrency`: the locales still route either way. */}
            {offersChoice && (
              <>
                <LocaleSelector />
                <CurrencySelector className="shrink-0" />
              </>
            )}

            {/* Trips — from `sm` only. A phone has Trips in the bottom nav already, and with
                this row's controls at a thumb's size there was no width left for it beside the
                wordmark: the row ran 19px past a 360px screen. Signed out, to sign in first
                (`useBookingsHref`). */}
            <Link href={bookingsHref} className="hidden sm:flex min-h-9 items-center gap-1 px-2 py-1 text-xs font-normal text-slate-700 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/5 rounded-lg transition-colors shrink-0">
              {t('trips')}
            </Link>

            {/* Support — the chat, not a mailto: signed out, the widget answers with its sign-in
                prompt, which still carries the address for anyone who would rather email. */}
            <button type="button" onClick={() => requestSupport()} className="hidden xs:flex min-h-9 items-center gap-1 px-2 py-1 text-xs font-normal text-slate-700 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/5 rounded-lg transition-colors shrink-0">
              {t('support')}
            </button>

            {/* Theme Toggle */}
            <button
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? tTheme('switchToLight') : tTheme('switchToDark')}
              className="flex size-9 items-center justify-center rounded-lg hover:bg-black/5 dark:hover:bg-white/10 transition-colors shrink-0"
            >
              {mounted && (theme === 'dark' ? <Sun className="w-4 h-4 text-white" /> : <Moon className="w-4 h-4 text-slate-700" />)}
            </button>

            {/* Sign in */}
            <div className="hidden lg:block shrink-0">
              <SignInDropdown />
            </div>
          </nav>
        </div>
      </header>
    </>
  );
};

const Header = () => (
  <Suspense fallback={null}>
    <HeaderContent />
  </Suspense>
);

export { Header };
export default Header;