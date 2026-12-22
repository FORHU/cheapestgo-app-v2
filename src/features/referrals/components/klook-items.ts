'use client';

import { useLocale, useTranslations } from 'next-intl';
import type { Locale } from '@/i18n/routing';
import { trackReferralLinkClicked } from '../lib/analytics';
import { klookOffers, type KlookCategory, type KlookSearch } from '../lib/klook';
import { REFERRAL_PARTNERS, partnerRedirectHref, type ReferralPlacement } from '../lib/partners';

/** One of Klook's offers as the menu and the section draw it. */
export interface KlookItem {
    category: KlookCategory;
    label: string;
    /** The stay ("Jan 12 – 15 · 2 guests"), under Hotels only. */
    detail: string | null;
    /** Our "Taking you to Klook…" page for the offer, saying where it was clicked. */
    href: string;
    /** Reports the click; the link itself does the going. */
    onClick: () => void;
}

const LABEL = { hotels: 'hotels', things_to_do: 'thingsToDo', transport: 'transport' } as const;

/** The stay's dates as a short range in the page language, or null without two real dates. */
export function stayDates(checkIn: string | null, checkOut: string | null, locale: string): string | null {
    if (!checkIn || !checkOut) return null;
    const from = new Date(`${checkIn}T00:00:00Z`);
    const to = new Date(`${checkOut}T00:00:00Z`);
    if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) return null;
    return new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric', timeZone: 'UTC' }).formatRange(from, to);
}

/**
 * Klook's three offers for the search, labelled in the page language. The menu (`map_menu`) and
 * the section (`list_section`) both draw these, so the two never disagree. The guest count is the
 * adults: the Klook link carries no children (klook.ts).
 */
export function useKlookItems(search: KlookSearch, placement: ReferralPlacement): KlookItem[] {
    const t = useTranslations('hotels.referrals');
    const locale = useLocale() as Locale;
    const dates = stayDates(search.checkIn, search.checkOut, locale);
    const partner = REFERRAL_PARTNERS.klook.name.toLowerCase();
    return klookOffers(search).map(offer => ({
        category: offer.category,
        label: t(LABEL[offer.category]),
        detail: offer.category === 'hotels' && dates ? t('stay', { dates, count: search.adults }) : null,
        href: partnerRedirectHref('klook', offer.url, locale, placement),
        onClick: () => trackReferralLinkClicked({
            partner,
            category: offer.category,
            placement,
            city: search.city,
            checkIn: search.checkIn,
            checkOut: search.checkOut,
        }),
    }));
}
