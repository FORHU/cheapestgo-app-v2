'use client';

import { useTranslations } from 'next-intl';
import { Suspense, useEffect, useState } from 'react';
import { Download, Loader2, Printer } from 'lucide-react';
import { useBrandName } from '@/shared/components/BrandProvider';
import { useParams, useSearchParams } from 'next/navigation';
import { BrandLogo } from '@/shared/components/BrandLogo';
import { brandProfile, canonicalBrandName } from '@/shared/lib/brand';
import { ReceiptHotelPhoto, ReceiptAirlineLogo } from './receipt-artwork';
import { env } from '@/shared/lib/env';
import { useAuthStore } from '@/shared/auth/store';
import { http } from '@/shared/lib/http';
import { fetchBooking } from '@/features/trips/lib/bookings-api';
import { formatCurrency } from '@/shared/lib/format';
import type { HotelBooking, FlightBooking } from '@/shared/types';
import { nightsBetween } from '@/shared/lib/stay';
import { pdfFilename } from '@/shared/lib/receipt-pdf';

// ─── Helpers ──────────────────────────────────────────────────────────────────

// Kept as a name local to the invoice, but the arithmetic is shared. This used to
// round up where every other copy rounded — identical for the pure dates the app
// stores, and a night apart the moment one carried a time. An invoice states what
// someone was charged, so it is the last place that should count differently.
function calculateNights(checkIn: string, checkOut: string): number {
    return nightsBetween(checkIn, checkOut) ?? 1;
}

function fmtDate(dateStr: string): string {
    return new Date(dateStr).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

// ─── Receipt actions ──────────────────────────────────────────────────────────

/**
 * Print, and a real PDF.
 *
 * The browser's own "save as PDF" prints what is on screen — a screenshot of a web page,
 * with whatever the printer decides about page breaks and colours. The API renders a laid-out
 * receipt instead, which is the file someone attaches to an expense claim. The request is
 * plain fetch rather than the http helper because the response is a PDF, not JSON, but it
 * still carries the session cookie so a signed-in reader is recognised.
 */
function ReceiptActions({ bookingId, type }: { bookingId: string; type: 'hotel' | 'flight' }) {
    const tAll = useTranslations();

    const [downloading, setDownloading] = useState(false);
    const [failed, setFailed]           = useState(false);

    const handleDownload = async () => {
        if (!bookingId) return;
        setDownloading(true);
        setFailed(false);
        try {
            const res = await fetch(
                `${env.NEXT_PUBLIC_API_URL}/invoices/${bookingId}/pdf?type=${encodeURIComponent(type)}`,
                { credentials: 'include' },
            );
            if (!res.ok) throw new Error(`PDF request failed (${res.status})`);

            const url = URL.createObjectURL(await res.blob());
            const a   = document.createElement('a');
            a.href     = url;
            a.download = pdfFilename('Receipt', `INV-${bookingId.slice(0, 8).toUpperCase()}`);
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
        } catch {
            // Printing still works, so this is a note next to the button rather than an alert
            // that takes over the page.
            setFailed(true);
        } finally {
            setDownloading(false);
        }
    };

    return (
        <div className="flex items-center gap-2">
            {failed && (
                <span className="text-sm text-rose-600 dark:text-rose-400">
                    {tAll('trips.invoice.pdfError')}
                </span>
            )}
            <button
                onClick={handleDownload}
                disabled={downloading}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5 disabled:opacity-50 disabled:cursor-wait transition-colors shadow-sm"
            >
                {downloading
                    ? <Loader2 className="w-4 h-4 animate-spin" />
                    : <Download className="w-4 h-4" />}
                {downloading ? 'Preparing…' : 'Download PDF'}
            </button>
            <button
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 rounded-xl bg-slate-900 dark:bg-white px-4 py-2 text-sm font-semibold text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-slate-100 transition-colors shadow-sm"
            >
                <Printer className="w-4 h-4" />
                {tAll('trips.invoice.print')}
            </button>
        </div>
    );
}

// ─── Invoice renderer ─────────────────────────────────────────────────────────

type AnyBooking = HotelBooking | FlightBooking;

interface InvoiceReceiptProps {
    booking: AnyBooking;
    isHotel: boolean;
    customerEmail: string;
}

function InvoiceReceipt({ booking, isHotel, customerEmail }: InvoiceReceiptProps) {
    const tAll = useTranslations();
    const storefront = useBrandName();
    const brand = canonicalBrandName(booking.source_brand || storefront);
    const invoiceNumber = `INV-${booking.id.slice(0, 8).toUpperCase()}`;
    const issuedDate = new Date(booking.created_at).toLocaleDateString('en-US', {
        year: 'numeric', month: 'long', day: 'numeric',
    });
    const currency = booking.currency || 'PHP';
    const totalPrice = ('charged_price' in booking && booking.charged_price != null)
        ? booking.charged_price
        : booking.total_price;

    const hotel = isHotel ? (booking as HotelBooking) : null;
    const flight = !isHotel ? (booking as FlightBooking) : null;

    return (
        <div className="max-w-3xl mx-auto bg-white dark:bg-slate-900 rounded-2xl shadow-lg print:shadow-none print:rounded-none">
            {/* Header */}
            <div className="flex items-start justify-between px-8 pt-8 pb-6 border-b border-slate-100 dark:border-slate-800">
                <div>
                    <BrandLogo art={brandProfile(brand).wordmark} alt={brand} height={28} />
                    <p className="text-xs text-slate-400 mt-0.5">{tAll('invoice.yourTravelPartner')}</p>
                </div>
                <div className="text-right">
                    <p className="text-xl font-bold text-slate-800 dark:text-white">{tAll('invoice.receipt')}</p>
                    <p className="text-xs text-slate-400 mt-0.5">{invoiceNumber}</p>
                    <p className="text-xs text-slate-400">Issued: {issuedDate}</p>
                </div>
            </div>

            {/* Billed to */}
            <div className="px-8 py-5 border-b border-slate-100 dark:border-slate-800">
                <p className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide mb-1">{tAll('invoice.billedTo')}</p>
                {isHotel && hotel ? (
                    <>
                        <p className="text-sm font-semibold text-slate-800 dark:text-white">
                            {hotel.holder_first_name} {hotel.holder_last_name}
                        </p>
                        <p className="text-xs text-slate-500">{hotel.holder_email}</p>
                    </>
                ) : (
                    <>
                        <p className="text-sm font-semibold text-slate-800 dark:text-white">
                            {flight?.passengers?.[0]?.first_name} {flight?.passengers?.[0]?.last_name}
                        </p>
                        <p className="text-xs text-slate-500">{customerEmail}</p>
                    </>
                )}
            </div>

            {/* Booking details */}
            <div className="px-8 py-5 border-b border-slate-100 dark:border-slate-800">
                <p className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide mb-3">{tAll('invoice.bookingDetails')}</p>

                {hotel && <ReceiptHotelPhoto hotel={hotel} />}
                {isHotel && hotel ? (
                    <table className="w-full text-sm">
                        <thead>
                            <tr className="text-[10px] text-slate-400 uppercase tracking-wide border-b border-slate-100 dark:border-slate-800">
                                <th className="text-left pb-2 font-medium">{tAll('invoice.description')}</th>
                                <th className="text-right pb-2 font-medium">{tAll('invoice.amount')}</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-50 dark:divide-slate-800">
                            <tr>
                                <td className="py-3">
                                    <p className="font-semibold text-slate-800 dark:text-white">{hotel.property_name}</p>
                                    {hotel.room_name && (
                                        <p className="text-xs text-slate-500">{hotel.room_name}</p>
                                    )}
                                    <p className="text-xs text-slate-500">
                                        {fmtDate(hotel.check_in)}
                                        {' → '}
                                        {fmtDate(hotel.check_out)}
                                        {' · '}
                                        {calculateNights(hotel.check_in, hotel.check_out)} nights
                                    </p>
                                    <p className="text-xs text-slate-500">
                                        {hotel.guests_adults} adult{hotel.guests_adults !== 1 ? 's' : ''}
                                        {hotel.guests_children > 0 && `, ${hotel.guests_children} child${hotel.guests_children !== 1 ? 'ren' : ''}`}
                                    </p>
                                </td>
                                <td className="py-3 text-right font-semibold text-slate-800 dark:text-white">
                                    {formatCurrency(totalPrice, currency)}
                                </td>
                            </tr>
                        </tbody>
                    </table>
                ) : (
                    <table className="w-full text-sm">
                        <thead>
                            <tr className="text-[10px] text-slate-400 uppercase tracking-wide border-b border-slate-100 dark:border-slate-800">
                                <th className="text-left pb-2 font-medium">{tAll('invoice.flight')}</th>
                                <th className="text-left pb-2 font-medium">{tAll('invoice.route')}</th>
                                <th className="text-left pb-2 font-medium">{tAll('invoice.date')}</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-50 dark:divide-slate-800">
                            {(flight?.flight_segments ?? []).map((seg, i) => (
                                <tr key={i}>
                                    <td className="py-2.5 text-xs text-slate-600 dark:text-slate-300 font-medium">
                                        <ReceiptAirlineLogo segment={seg} />
                                        {seg.airline} {seg.flight_number}
                                    </td>
                                    <td className="py-2.5 text-xs text-slate-600 dark:text-slate-300">
                                        {seg.origin} → {seg.destination}
                                    </td>
                                    <td className="py-2.5 text-xs text-slate-500">
                                        {fmtDate(seg.departure)}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}

                {/* Passengers for flights */}
                {!isHotel && flight?.passengers && flight.passengers.length > 0 && (
                    <div className="mt-4">
                        <p className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide mb-1.5">{tAll('trips.sections.passengers')}</p>
                        <div className="space-y-1">
                            {flight.passengers.map((p, i) => (
                                <div key={i} className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
                                    <span>
                                        {p.first_name} {p.last_name}{' '}
                                        {p.type && <span className="text-slate-400">({p.type})</span>}
                                    </span>
                                    {p.ticket_number && (
                                        <span className="font-mono text-emerald-600 dark:text-emerald-400 text-[10px]">
                                            E-TKT: {p.ticket_number}
                                        </span>
                                    )}
                                </div>
                            ))}
                        </div>
                    </div>
                )}
            </div>

            {/* Booking reference */}
            <div className="px-8 py-4 border-b border-slate-100 dark:border-slate-800 flex flex-wrap gap-6 text-xs text-slate-500">
                <div>
                    <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide block mb-0.5">{tAll('invoice.bookingRef')}</span>
                    <span className="font-mono text-slate-700 dark:text-slate-300">
                        {isHotel ? (hotel?.booking_id ?? booking.id.slice(0, 8).toUpperCase()) : flight?.pnr}
                    </span>
                </div>
                <div>
                    <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide block mb-0.5">{tAll('invoice.type')}</span>
                    <span className="text-slate-700 dark:text-slate-300 capitalize">
                        {isHotel ? 'Hotel' : `Flight · ${flight?.trip_type ?? 'one-way'}`}
                    </span>
                </div>
                <div>
                    <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide block mb-0.5">{tAll('trips.labels.provider')}</span>
                    <span className="text-slate-700 dark:text-slate-300 capitalize">
                        {isHotel ? 'Hotel Partner' : (flight?.provider ?? '—')}
                    </span>
                </div>
                <div>
                    <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide block mb-0.5">{tAll('trips.sections.payment')}</span>
                    <span className="text-slate-700 dark:text-slate-300">{tAll('invoice.paymentMethod')}</span>
                </div>
            </div>

            {/* Total */}
            <div className="px-8 py-5 flex items-center justify-between">
                <p className="text-sm font-semibold text-slate-500">{tAll('invoice.totalPaid')}</p>
                <p className="text-2xl font-extrabold text-slate-900 dark:text-white">
                    {formatCurrency(totalPrice, currency)}
                </p>
            </div>

            {/* Footer */}
            <div className="px-8 pb-8">
                <div className="bg-slate-50 dark:bg-slate-800 rounded-xl px-5 py-4 text-xs text-slate-400 text-center">
                    Thank you for booking with {brand}. For support, contact{' '}
                    {/* myfarebox.com is Mystifly's domain, the flight supplier. Until 2026-12-10 the
                        receipt screen and the receipt PDF both sent guests to a supplier's inbox. */}
                    <a href="mailto:cheapestgo@forhu.ai" className="text-indigo-500">cheapestgo@forhu.ai</a>
                </div>
            </div>
        </div>
    );
}

// ─── Inner page — uses useParams + useSearchParams ────────────────────────────

function InvoicePageContent() {
    const tAll = useTranslations();
    const params = useParams<{ id: string }>();
    const id = params.id;
    const hintedType = useSearchParams().get('type') === 'hotel' ? 'hotel' : 'flight';

    const user = useAuthStore((s) => s.user);
    const isLoading = useAuthStore((s) => s.isLoading);

    const [booking, setBooking] = useState<AnyBooking | null>(null);
    const [fetchError, setFetchError] = useState('');
    const [isFetching, setIsFetching] = useState(true);

    useEffect(() => {
        if (isLoading) return;

        setIsFetching(true);
        // `type` is a hint from the link, not a filter: a flight opened without it must still be found.
        fetchBooking(http, id)
            .then((b) => {
                setBooking(b);
                setFetchError('');
            })
            .catch((err: Error) => {
                setFetchError(err.message || 'Failed to load booking.');
            })
            .finally(() => setIsFetching(false));
    }, [id, isLoading]);

    if (isLoading || isFetching) {
        return (
            <div className="max-w-3xl mx-auto animate-pulse space-y-4">
                <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-lg h-96" />
            </div>
        );
    }

    if (fetchError) {
        return (
            <div className="max-w-3xl mx-auto">
                <div className="mb-4 flex justify-end print:hidden">
                    <ReceiptActions bookingId={id} type={hintedType} />
                </div>
                <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-lg px-8 py-12 text-center space-y-3">
                    <p className="text-lg font-bold text-slate-800 dark:text-white">{tAll('trips.invoice.loadError')}</p>
                    <p className="text-sm text-slate-500">{fetchError}</p>
                </div>
            </div>
        );
    }

    if (!booking) return null;

    const customerEmail = user?.email ?? '';

    return (
        <>
            <div className="max-w-3xl mx-auto mb-4 flex justify-end print:hidden">
                <ReceiptActions bookingId={booking.id} type={booking.type} />
            </div>
            <InvoiceReceipt booking={booking} isHotel={booking.type === 'hotel'} customerEmail={customerEmail} />
        </>
    );
}

// ─── View ─────────────────────────────────────────────────────────────────────

export function InvoiceView() {
    return (
        <div className="min-h-screen bg-slate-100 dark:bg-slate-950 py-8 px-4">
            <Suspense fallback={
                <div className="max-w-3xl mx-auto animate-pulse">
                    <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-lg h-96" />
                </div>
            }>
                <InvoicePageContent />
            </Suspense>

            <style>{`
                @media print {
                    body > * { display: none !important; }
                    body > div { display: block !important; }
                    header, footer, nav,
                    [data-react-scan], [id*="react-scan"],
                    [class*="react-scan"], [class*="fps"],
                    [class*="pwa"], [class*="PWA"],
                    [class*="AuthModal"], [class*="Toaster"],
                    [style*="position: fixed"], [style*="position:fixed"] {
                        display: none !important;
                    }
                    body { background: white !important; margin: 0; }
                    .print\\:hidden { display: none !important; }
                    .print\\:shadow-none { box-shadow: none !important; }
                    .print\\:rounded-none { border-radius: 0 !important; }
                    .max-w-3xl { max-width: 100% !important; }
                    .py-8 { padding-top: 12px !important; padding-bottom: 12px !important; }
                    .px-8 { padding-left: 24px !important; padding-right: 24px !important; }
                    .pt-8 { padding-top: 16px !important; }
                    .pb-8 { padding-bottom: 12px !important; }
                    .py-5 { padding-top: 10px !important; padding-bottom: 10px !important; }
                    .py-4 { padding-top: 8px !important; padding-bottom: 8px !important; }
                    .mb-4 { margin-bottom: 0 !important; }
                    .mt-14 { margin-top: 16px !important; }
                    .rounded-2xl { border-radius: 0 !important; }
                    .shadow-lg { box-shadow: none !important; }
                    html, body { height: auto !important; }
                    @page { margin: 10mm 12mm; size: A4; }
                }
            `}</style>
        </div>
    );
}
