'use client';

import React, { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { ArrowRight } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { LogoWordmark } from '@/features/landing/components/logo-wordmark';
import { DEPLOYMENT_BRAND_NAME } from '@/shared/lib/brand';
import { withDeemplesTags } from '../lib/deemples';
import { withLoungePairRef } from '../lib/loungepair';
import { fetchReferralLink } from '../api/referral-flights.api';
import { REFERRAL_PARTNERS, partnerLink, type ReferralPartnerId, type ReferralPlacement } from '../lib/partners';

/** Long enough to read where they are going, short enough not to feel like a wait. */
export const REDIRECT_DELAY_MS = 1_000;
/** How long the page waits for Travelpayouts' link before going on with the fare's own. */
export const TRACKED_LINK_TIMEOUT_MS = 4_000;

const httpsOnly = (raw: unknown): string | null => {
    try {
        return typeof raw === 'string' && new URL(raw).protocol === 'https:' ? raw : null;
    } catch {
        return null;
    }
};

/**
 * "Taking you to Aviasales…" (or Klook…): the tab a referral link opens. It says whose
 * site the booking happens on, then replaces itself with the partner's page (so Back does not
 * return here). Only a link on the partner's own hosts is opened (`partnerLink`); anything else is
 * refused, so this page cannot be used to send someone elsewhere.
 *
 * While it shows, it asks api-v2 for Travelpayouts' own link to the fare (POST /referrals/link) and
 * goes there: the click counts on the Travelpayouts dashboard only through that link. It goes after
 * REDIRECT_DELAY_MS or once the link is in, whichever is later; if the link is not in after
 * TRACKED_LINK_TIMEOUT_MS, or cannot be had, it goes to the fare's own link, which carries our
 * Partner ID — the fare still opens, the click just is not counted.
 *
 * LoungePair counts a visit by our brand's tag on its own link (`tracking: 'ref'`), and Deemples
 * by our utm tags on it (`tracking: 'utm'`), so for them nothing is asked: the page adds the tags
 * and goes after REDIRECT_DELAY_MS.
 *
 * A full-screen layer over the shell the locale layout draws (footer, support button, phone nav),
 * which has nothing to offer on a page that is gone in a second.
 */
export function PartnerRedirect({ partner, to, placement }: {
    partner: ReferralPartnerId;
    to: string | null;
    /** Where on our pages the link was clicked, from the page's `from`. */
    placement?: ReferralPlacement;
}) {
    const t = useTranslations('flights.referrals.redirect');
    const link = partnerLink(partner, to);
    const { name, icon: PartnerIcon, tracking } = REFERRAL_PARTNERS[partner];
    // The link as the partner should get it: LoungePair's with our brand's tag and Deemples' with
    // our utm tags, which are what credit the visit; the others' as they are, until api-v2's
    // tracked link replaces them.
    const ownLink = !link ? link
        : tracking === 'ref' ? withLoungePairRef(link, DEPLOYMENT_BRAND_NAME)
        : tracking === 'utm' ? withDeemplesTags(link, placement)
        : link;

    // Where to go: Travelpayouts' link once api-v2 has made it, else the fare's own.
    const [destination, setDestination] = useState<string | null>(null);

    useEffect(() => {
        if (!link || !ownLink) return;
        if (tracking === 'ref' || tracking === 'utm') {
            // Nothing to ask api-v2 for: the tags on the link are what the partner counts.
            const timer = setTimeout(() => window.location.replace(ownLink), REDIRECT_DELAY_MS);
            return () => clearTimeout(timer);
        }
        let gone = false;
        const controller = new AbortController();
        const giveUp = setTimeout(() => controller.abort(), TRACKED_LINK_TIMEOUT_MS);
        let shownTimer: ReturnType<typeof setTimeout> | undefined;
        const shown = new Promise<void>(resolve => { shownTimer = setTimeout(resolve, REDIRECT_DELAY_MS); });
        const tracked = fetchReferralLink(partner, link, { placement, signal: controller.signal })
            .then(answer => httpsOnly(answer.url) ?? link)
            .catch((err: unknown) => {
                if (!gone) console.warn('[referrals] tracked link unavailable, going on the fare link', err);
                return link;
            })
            .finally(() => clearTimeout(giveUp));
        void tracked.then(url => { if (!gone) setDestination(url); });
        void Promise.all([tracked, shown]).then(([url]) => { if (!gone) window.location.replace(url); });
        return () => {
            gone = true;
            controller.abort();
            clearTimeout(giveUp);
            clearTimeout(shownTimer);
        };
    }, [link, ownLink, partner, placement, tracking]);

    return (
        <div className="fixed inset-0 z-[10000] flex items-center justify-center overflow-y-auto bg-slate-50 px-6 py-10 dark:bg-[#020617]">
            <div className="flex w-full max-w-sm flex-col items-center text-center break-keep">
                <div className="flex items-center gap-3 sm:gap-4" aria-hidden={!link}>
                    {/* Its text fills half its box: 40 draws it a little larger than the partner's name, and
                        32 keeps the row inside a 320px phone. */}
                    <LogoWordmark tone="default" height={40} className="h-8 w-auto sm:h-10" />
                    <ArrowRight aria-hidden className="size-5 shrink-0 text-slate-400 dark:text-white/40" />
                    {/* The partner by name: its own logo is its to supply (Travelpayouts' brand assets). */}
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[15px] font-bold text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-slate-50">
                        <PartnerIcon aria-hidden className="size-4 text-blue-600 dark:text-blue-400" />
                        {name}
                    </span>
                </div>

                {link ? (
                    <div role="status" aria-live="polite" className="mt-8 flex flex-col items-center">
                        <span
                            aria-hidden
                            className="size-6 animate-spin rounded-full border-2 border-blue-600/20 border-t-blue-600 motion-reduce:animate-none dark:border-blue-400/20 dark:border-t-blue-400"
                        />
                        <h1 className="mt-4 text-lg font-bold text-slate-900 md:text-xl dark:text-slate-50">{t('title', { partner: name })}</h1>
                        <p className="mt-1.5 text-sm text-slate-500 dark:text-white/60">{t('body', { partner: name })}</p>
                        <a
                            href={destination ?? ownLink ?? link}
                            rel="sponsored noopener"
                            className="mt-6 text-sm font-medium text-blue-600 underline underline-offset-2 hover:opacity-80 dark:text-blue-400"
                        >
                            {t('continue', { partner: name })}
                        </a>
                    </div>
                ) : (
                    <div className="mt-8 flex flex-col items-center">
                        <h1 className="text-lg font-bold text-slate-900 md:text-xl dark:text-slate-50">{t('invalid')}</h1>
                        <Link href="/" className="mt-4 text-sm font-medium text-blue-600 underline underline-offset-2 dark:text-blue-400">
                            {t('home')}
                        </Link>
                    </div>
                )}
            </div>
        </div>
    );
}
