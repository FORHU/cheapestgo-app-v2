'use client';

import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { LogoWordmark } from './logo-wordmark';
import { CHROME_LINK, FOOTER_LINKS } from '@/features/landing/lib/chrome-links';
import { useBrandName } from '@/shared/components/BrandProvider';
import { brandProfile } from '@/shared/lib/brand';
import { TRIPS_PATH, useBookingsHref } from '@/features/trips/lib/bookings-href';

/**
 * The landing page's own footer: one row of wordmark, links and the legal line,
 * stacking to a left-aligned column below 760px.
 *
 * A client component because the brand it names is the one being shown on this request, which a
 * deployment with the brand preview on resolves per visitor and hands down through context.
 *
 * `tone` is the wordmark's. The landing page is dark whatever the theme, so `onDark` is the default;
 * every other page follows the theme and passes `default` (`shared/components/footer.tsx`), or the
 * logo drawn for a dark ground, white-lettered, disappears into the light one.
 */
export function LandingFooter({ tone = 'onDark' }: { tone?: 'default' | 'onDark' }) {
    const t = useTranslations();
    const brand = useBrandName();
    const { shoproService } = brandProfile(brand);
    // "Manage booking" goes to sign in first for a visitor known to be signed out.
    const bookingsHref = useBookingsHref();
    return (
        <footer>
            <div className="mx-auto max-w-[1240px] px-6 pt-8 pb-10">
                <div className="flex flex-wrap items-center justify-between gap-6 max-[760px]:flex-col max-[760px]:items-start max-[760px]:gap-5">
                    <LogoWordmark height={36} tone={tone} />

                    {/* Below `md` each link is a 44px row for a thumb — at its 20px line
                        height the wrapped rows were a hard target — and the row gap closes
                        up to keep the footer about the height it was. */}
                    <nav className="flex flex-wrap gap-x-6 gap-y-0 text-[13px] md:gap-6">
                        {FOOTER_LINKS.map(({ key, href }) => (
                            <Link key={key} href={href === TRIPS_PATH ? bookingsHref : href} className={`${CHROME_LINK} max-md:inline-flex max-md:min-h-11 max-md:items-center`}>
                                {t(key)}
                            </Link>
                        ))}
                    </nav>

                    <div className="flex flex-col gap-1 text-xs text-[#64748b]">
                        {/* "AirangGo is a SHOPRO service", on a brand that is one (`shoproService`). */}
                        {shoproService && <span>{t('footer.shoproService', { brand })}</span>}
                        {/* The operating company, named without an address.
                            A New York address sat here until 2026-12-14 and contradicted the one on
                            the receipts a customer keeps, which carry FORHU Inc.'s Baguio City address
                            - confirmed by the business on 2026-12-10 and sourced from COMPANY_ADDRESS
                            in api-v2. Two different registered addresses on two customer-facing
                            documents is worse than none, so this names the entity and stops there.
                            Not translated: a company name is not a word to localise. */}
                        <span>
                            © {new Date().getFullYear()} {brand} · FORHU Inc.
                        </span>
                    </div>
                </div>
            </div>
        </footer>
    );
}
