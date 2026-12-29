import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { GolfBookingView } from '@/features/golf/components/golf-booking-view';
import { ownGolfVisible } from '@/shared/lib/features';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getTranslations('golf.booking');
    return {
        title:  t('yourBooking'),
        robots: { index: false, follow: false },
    };
}

export default async function GolfBookingPage({ params }: { params: Promise<{ reference: string }> }) {
    // Our own booking is kept and not shown (ADR-0010).
    if (!ownGolfVisible()) notFound();
    const { reference } = await params;
    return <GolfBookingView reference={reference} />;
}
