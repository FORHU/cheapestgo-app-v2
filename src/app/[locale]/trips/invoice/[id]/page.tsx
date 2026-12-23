import { getTravelerBooking } from '@/features/trips/lib/traveler-booking.server';
import { InvoiceView } from '@/features/trips/components/invoice-view';

export default async function InvoicePage({ params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;
    return <InvoiceView key={id} initialBooking={await getTravelerBooking(id)} />;
}
