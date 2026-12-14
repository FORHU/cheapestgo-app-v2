"use client";

import { useTranslations } from 'next-intl';
import React from 'react';
import { Link } from '@/i18n/navigation';
import { usePathname } from '@/i18n/navigation';
import { Home, List, Settings2, X } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { routeInvertsChrome, useChromeTone } from '@/shared/components/ChromeToneContext';
import { useTheme } from '@/shared/components/ThemeContext';
import { SettingsPanel } from '@/shared/components/common/SettingsPanel';
import { getNavigationPhase, subscribeNavigation } from '@/i18n/navigationProgress';
import { TRIPS_PATH, useBookingsHref } from '@/features/trips/lib/bookings-href';

/**
 * Two skins, picked by the screen's chrome tone rather than by the app theme.
 *
 * On most screens the tone *is* the theme — light theme, light bar. The screen
 * that differs is the search map, which inverts all of its floating chrome so it
 * contrasts the basemap; the nav overlaps that map, so it inverts with the
 * toolbar and the cards instead of with the page. See ChromeToneContext for who
 * declares that and why the nav cannot decide it itself.
 *
 * Tone comes from context rather than a `dark:` variant because the search page
 * hardcodes `dark` on its own root — a Tailwind variant would resolve to the
 * dark skin there no matter what.
 *
 * The support chat button wears the same skin, so the two pieces of chrome read
 * as one set. It floats, so it takes `shadow`; the docked bar only casts upward
 * (`dockShadow`).
 *
 * The docked bar itself is glass, the language and currency menus' own
 * (`SELECTOR_TONES`): a white tint over an 18px blur, 18% on dark ground and 60%
 * on light. That is `glass`. `bar` is the solid: the support button keeps it,
 * and so does the bar over the search map, where the chrome inverts to stand
 * off the basemap and a tint would let the basemap straight back through.
 */
const GLASS_BLUR = 'blur(18px) saturate(150%)';

export const NAV_SKIN = {
    dark: {
        bar:        '#181C24',
        glass:      'rgba(255,255,255,0.18)',
        border:     '1px solid rgba(255,255,255,0.06)',
        shadow:     '0 8px 30px rgba(0,0,0,0.28)',
        dockShadow: '0 -10px 30px rgba(0,0,0,0.22)',
        icon:       '#FFFFFF',
        active:     '#BB8E5E',
        divider:    'rgba(255,255,255,0.2)',
        ring:       'focus-visible:ring-white/40',
    },
    light: {
        bar:        '#FFFFFF',
        glass:      'rgba(255,255,255,0.6)',
        // A white bar on a light page has no contrast of its own to sit on, so
        // it takes a hairline the dark one does not need.
        border:     '1px solid rgba(17,17,17,0.08)',
        shadow:     '0 8px 30px rgba(15,23,42,0.16)',
        dockShadow: '0 -10px 30px rgba(15,23,42,0.10)',
        icon:       '#181C24',
        // The dark bar's bronze is 2.9:1 on white, under the 3:1 an icon needs,
        // so the light bar takes it a shade deeper.
        active:     '#9A6E3F',
        divider:    'rgba(24,28,36,0.14)',
        ring:       'focus-visible:ring-black/25',
    },
} as const;

const navItems = [
    { label: 'Home', icon: Home, href: '/' },
    { label: 'Trips', icon: List, href: '/trips' },
    // No `/settings` route exists. The gear opens a sheet instead: language,
    // currency and theme, and the account once signed in (`SettingsPanel`).
    // Not sign in — that is the header's button.
    { label: 'Settings', icon: Settings2, href: null },
] as const;

export const MobileBottomNav = () => {
    const tAll = useTranslations();
    const pathname = usePathname();
    const tone = useChromeTone();
    const skin = NAV_SKIN[tone];
    const { theme } = useTheme();
    // Inverted against the page: only the search map does that.
    const solid = routeInvertsChrome(pathname) && tone !== theme;
    const [isSheetOpen, setIsSheetOpen] = React.useState(false);
    // The trips tab goes to sign in first for a visitor known to be signed out.
    const bookingsHref = useBookingsHref();

    // The tab just tapped, lit while its page loads. Without it the old tab stays lit until the
    // page arrives, which on a slow phone reads as a tap that missed. Only for as long as that
    // navigation is under way: once its page is here the pathname says the same, and if it
    // never comes the old tab is right again.
    const [tapped, setTapped] = React.useState<number | null>(null);
    const loading = React.useSyncExternalStore(subscribeNavigation, getNavigationPhase, () => 'idle' as const) === 'loading';
    React.useEffect(() => {
        if (!loading) setTapped(null);
    }, [loading]);

    const currentIndex = React.useMemo(() => {
        if (pathname === '/' || pathname === '/flights/search') return 0;
        if (pathname === '/trips') return 1;
        return 0;
    }, [pathname]);

    const activeIndex = isSheetOpen ? 2 : loading && tapped !== null ? tapped : currentIndex;

    // Not on the checkout either: a form someone is paying through keeps the screen to itself,
    // with its own way back (the toolbar's back button) and its own button pinned to the foot.
    if (pathname === '/ai-chat' || pathname === '/checkout') return null;

    return (
        <>
            {/* Docked to the foot of the screen, square and edge to edge, in the
                menus' glass. The glass runs down under the home indicator, and
                the 68px row above it stays clear of the 92px offset the support
                launcher and the other floating buttons keep. */}
            <nav
                aria-label={tAll('common.primary')}
                className="lg:hidden fixed bottom-0 inset-x-0 z-[100] pb-[env(safe-area-inset-bottom,0px)]"
                style={{
                    background: solid ? skin.bar : skin.glass,
                    backdropFilter: solid ? undefined : GLASS_BLUR,
                    WebkitBackdropFilter: solid ? undefined : GLASS_BLUR,
                    borderTop: skin.border,
                    boxShadow: skin.dockShadow,
                }}
            >
                {/* Side insets for a phone on its side: the glass runs under the notch, the icons do not. */}
                <div className="flex h-[68px] items-center pl-[max(0.5rem,env(safe-area-inset-left,0px))] pr-[max(0.5rem,env(safe-area-inset-right,0px))]">
                    {navItems.map((item, index) => {
                        const isActive = index === activeIndex;
                        const Icon = item.icon;

                        // Icons only, no labels: the active one turns bronze,
                        // the rest stay at full strength. The name is still
                        // there for screen readers, on the slot's aria-label.
                        const content = (
                            <span
                                className="transition-[color,transform] duration-200 group-active:scale-90 motion-reduce:transition-none motion-reduce:group-active:scale-100"
                                style={{ color: isActive ? skin.active : skin.icon }}
                            >
                                <Icon size={22} strokeWidth={1.5} aria-hidden="true" />
                            </span>
                        );

                        // Thirds rather than `justify-around`: the tap target is
                        // the whole third, not just the glyph inside it. The ring
                        // is inset so it stays inside the bar.
                        const slot = `group flex h-full flex-1 items-center justify-center rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-inset ${skin.ring}`;

                        const control = item.href === null ? (
                            <button
                                type="button"
                                onClick={() => setIsSheetOpen(v => !v)}
                                aria-expanded={isSheetOpen}
                                aria-label={item.label}
                                className={slot}
                            >
                                {content}
                            </button>
                        ) : (
                            <Link
                                href={item.href === TRIPS_PATH ? bookingsHref : item.href}
                                onClick={() => { setIsSheetOpen(false); setTapped(index); }}
                                // The page on screen, not the one on its way: a screen reader
                                // hears where it is until it has arrived somewhere else.
                                aria-current={!isSheetOpen && index === currentIndex ? 'page' : undefined}
                                aria-label={item.label}
                                className={slot}
                            >
                                {content}
                            </Link>
                        );

                        return (
                            <React.Fragment key={item.label}>
                                {index > 0 && (
                                    <span aria-hidden="true" className="h-4 w-px shrink-0" style={{ background: skin.divider }} />
                                )}
                                {control}
                            </React.Fragment>
                        );
                    })}
                </div>
            </nav>

            <AnimatePresence>
                {isSheetOpen && (
                    <>
                        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setIsSheetOpen(false)} className="fixed inset-0 bg-black/50 z-[101] lg:hidden" />
                        <motion.div
                            initial={{ y: '100%' }}
                            animate={{ y: 0 }}
                            exit={{ y: '100%' }}
                            transition={{ type: 'spring', damping: 25, stiffness: 200 }}
                            role="dialog"
                            aria-modal="true"
                            aria-labelledby="mobile-settings-title"
                            className="fixed bottom-0 left-0 right-0 z-[102] bg-white dark:bg-slate-900 rounded-t-[24px] shadow-2xl lg:hidden max-h-[85vh] overflow-hidden flex flex-col"
                        >
                            <div className="w-12 h-1.5 bg-slate-200 dark:bg-slate-800 rounded-full mx-auto my-3 shrink-0" />
                            <div className="flex items-center justify-between px-6 py-2 border-b border-slate-100 dark:border-slate-800">
                                <h2 id="mobile-settings-title" className="text-lg font-bold text-slate-900 dark:text-white">{tAll('common.settings')}</h2>
                                <button onClick={() => setIsSheetOpen(false)} className="p-2 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors" aria-label={tAll('common.closeSettings')}>
                                    <X size={20} className="text-slate-500" />
                                </button>
                            </div>
                            <div className="flex-1 overflow-y-auto p-6 pb-[calc(env(safe-area-inset-bottom,0px)+2rem)]">
                                <SettingsPanel onNavigate={() => setIsSheetOpen(false)} />
                            </div>
                        </motion.div>
                    </>
                )}
            </AnimatePresence>
        </>
    );
};
