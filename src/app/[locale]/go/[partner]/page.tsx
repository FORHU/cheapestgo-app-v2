import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { PartnerRedirect } from '@/features/referrals/components/partner-redirect';
import { REFERRAL_PARTNERS, isReferralPartner, isReferralPlacement } from '@/features/referrals/lib/partners';

type Params = Promise<{ locale: string; partner: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
    const { partner } = await params;
    if (!isReferralPartner(partner)) return { robots: { index: false, follow: false } };
    const t = await getTranslations('flights.referrals.redirect');
    return {
        title:  t('title', { partner: REFERRAL_PARTNERS[partner].name }),
        robots: { index: false, follow: false },
    };
}

/**
 * /go/aviasales?to=<the fare on aviasales.com> or /go/klook?to=<a Klook page>&from=map_menu — the
 * "Taking you to …" tab a referral link opens (features/referrals). `from` says where on our pages
 * it was clicked; anything but a known placement is dropped. Not a page anyone lands on from a
 * search engine.
 */
export default async function PartnerRedirectPage({ params, searchParams }: {
    params: Params;
    searchParams: Promise<{ to?: string | string[]; from?: string | string[] }>;
}) {
    const { locale, partner } = await params;
    if (!isReferralPartner(partner)) notFound();
    setRequestLocale(locale);
    const { to, from } = await searchParams;
    return (
        <PartnerRedirect
            partner={partner}
            to={typeof to === 'string' ? to : null}
            placement={isReferralPlacement(from) ? from : undefined}
        />
    );
}
