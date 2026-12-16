import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { PartnerRedirect } from '@/features/referrals/components/partner-redirect';
import { REFERRAL_PARTNERS, isReferralPartner } from '@/features/referrals/lib/partners';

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
 * /go/aviasales?to=<the fare on aviasales.com> — the "Taking you to Aviasales…" tab a referral
 * offer opens (features/referrals). Not a page anyone lands on from a search engine.
 */
export default async function PartnerRedirectPage({ params, searchParams }: {
    params: Params;
    searchParams: Promise<{ to?: string | string[] }>;
}) {
    const { locale, partner } = await params;
    if (!isReferralPartner(partner)) notFound();
    setRequestLocale(locale);
    const { to } = await searchParams;
    return <PartnerRedirect partner={partner} to={typeof to === 'string' ? to : null} />;
}
