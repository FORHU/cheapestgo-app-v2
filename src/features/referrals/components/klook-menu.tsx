'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import { barStyles } from '@/features/search/components/search-chrome';
import { trackReferralMenuOpened } from '../lib/analytics';
import type { KlookSearch } from '../lib/klook';
import { REFERRAL_PARTNERS } from '../lib/partners';
import { useKlookItems } from './klook-items';

/**
 * Klook's offers for the city on the map: a button on the map's top bar (search-top-bar.tsx, the
 * `klook` prop) and the panel it opens, hanging under it as the filters panel does.
 *
 * A circle on a phone, as its neighbours are; from `md` a pill naming Klook. The panel is a
 * disclosure, not an ARIA menu: a list of ordinary links, each opening our "Taking you to Klook…"
 * page in a new tab. It closes on a press outside it, on Esc (handing focus back to the button) and
 * when a link is chosen. It draws in the bar's palette, not the app theme: over the map the bar is
 * the theme inverted (`uiTone` in the search page).
 */
export function KlookMenu({ search, tone }: { search: KlookSearch; tone: 'light' | 'dark' }) {
    const t = useTranslations('hotels.referrals');
    const tAll = useTranslations();
    const { chrome, rest, lit } = barStyles(tone);
    const items = useKlookItems(search, 'map_menu');
    const partner = REFERRAL_PARTNERS.klook.name;
    const PartnerIcon = REFERRAL_PARTNERS.klook.icon;

    const [open, setOpen] = useState(false);
    const panelId = useId();
    const rootRef = useRef<HTMLDivElement>(null);
    const buttonRef = useRef<HTMLButtonElement>(null);

    useEffect(() => {
        if (!open) return;
        const onPress = (e: MouseEvent) => {
            if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
        };
        const onKey = (e: KeyboardEvent) => {
            if (e.key !== 'Escape') return;
            setOpen(false);
            buttonRef.current?.focus();
        };
        document.addEventListener('mousedown', onPress);
        document.addEventListener('keydown', onKey);
        return () => {
            document.removeEventListener('mousedown', onPress);
            document.removeEventListener('keydown', onKey);
        };
    }, [open]);

    const toggle = () => {
        if (!open) trackReferralMenuOpened({ partner: partner.toLowerCase(), city: search.city });
        setOpen(v => !v);
    };

    return (
        <div ref={rootRef} className="relative shrink-0">
            <button
                ref={buttonRef}
                type="button"
                onClick={toggle}
                aria-expanded={open}
                aria-controls={open ? panelId : undefined}
                aria-label={t('menuLabel', { partner })}
                title={t('menuLabel', { partner })}
                className="flex h-9 w-9 shrink-0 items-center justify-center gap-1.5 rounded-full cursor-pointer transition-opacity hover:opacity-80 md:h-10 md:w-auto md:px-4"
                style={{ ...(open ? lit : rest), fontSize: 13, fontWeight: 600 }}>
                <PartnerIcon size={16} aria-hidden className="md:size-[15px]" />
                <span className="hidden md:inline">{partner}</span>
                <ChevronDown size={14} aria-hidden className={cn('hidden transition-transform md:inline', open && 'rotate-180')} />
            </button>

            <AnimatePresence>
                {open && (
                    <motion.div
                        id={panelId}
                        initial={{ opacity: 0, y: -10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -10 }}
                        transition={{ duration: 0.18, ease: [0.32, 0.72, 0, 1] }}
                        className="absolute left-0 top-[calc(100%+8px)] z-[1001] w-[min(300px,calc(100vw-32px))] overflow-hidden rounded-2xl"
                        style={{ background: chrome.menu, border: `1px solid ${chrome.border}`, boxShadow: chrome.shadow, color: chrome.text }}
                    >
                        <p className="px-4 pt-3.5 pb-2 text-[13px] font-bold">
                            {search.city ? t('menuTitle', { city: search.city, partner }) : t('menuTitleNoCity', { partner })}
                        </p>
                        <ul className="pb-1.5">
                            {items.map(item => (
                                <li key={item.category}>
                                    <a
                                        href={item.href}
                                        target="_blank"
                                        rel="sponsored noopener"
                                        onClick={() => { item.onClick(); setOpen(false); }}
                                        className="flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-[var(--klook-hover)]"
                                        style={{ '--klook-hover': chrome.hover } as React.CSSProperties}
                                    >
                                        <span className="min-w-0 flex-1">
                                            <span className="block text-[14px] font-semibold">{item.label}</span>
                                            {item.detail && <span className="block text-[12px] opacity-70">{item.detail}</span>}
                                        </span>
                                        <ChevronRight size={16} aria-hidden className="shrink-0 opacity-60" />
                                        {/* The space keeps a screen reader from running the two together. */}
                                        <span className="sr-only">{' '}{tAll('flights.referrals.opensNewTab')}</span>
                                    </a>
                                </li>
                            ))}
                        </ul>
                        <p className="border-t px-4 py-2.5 text-[11px] opacity-70" style={{ borderColor: chrome.border }}>
                            {t('disclaimer', { partner })}
                        </p>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}
