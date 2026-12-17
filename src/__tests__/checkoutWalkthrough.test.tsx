/**
 * The booking journey, printed — prebook to confirmation, through the real page.
 *
 * Not a substitute for the assertions in `checkout-hotel-page.test.tsx`; this one exists so a
 * person can read what a traveller sees at each step, and what the browser asks the server for
 * in between. Run it with `--reporter=basic` and read the output.
 *
 * It uses a stubbed API deliberately. Hotels have no supplier sandbox — `HOTEL_PROVIDER` is
 * `travelgatex` on dev as well as production — so a "real" run of this flow anywhere would
 * create an actual reservation at RateHawk and owe money for it.
 */
import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, vi, beforeEach, expect } from 'vitest';
import { NextIntlClientProvider } from 'next-intl';
import en from '@/locales/en.json';

let query = '';
const push = vi.fn(); const back = vi.fn();
const post = vi.fn(); const get = vi.fn();
const auth = { user: { email: 'kevin@example.invalid', first_name: '', last_name: '' }, isLoading: false };

vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(query), useParams: () => ({}) }));
vi.mock('@/i18n/navigation', () => ({
    Link: ({ href, children, ...rest }: { href: string; children: React.ReactNode } & Record<string, unknown>) => <a href={href} {...rest}>{children}</a>,
    useRouter: () => ({ push, back, replace: vi.fn() }),
}));
vi.mock('@/shared/lib/http', () => ({ http: { post: (...a: never[]) => post(...a), get: (...a: never[]) => get(...a) } }));
vi.mock('@/shared/auth/store', () => ({ useAuthStore: () => auth }));
vi.mock('@/shared/components/ThemeContext', () => ({ useTheme: () => ({ theme: 'light', toggleTheme: vi.fn() }) }));
vi.mock('@/shared/components/common/CurrencySelector', () => ({ CurrencySelector: () => null }));
const stripeMock = vi.hoisted(() => ({ confirmPayment: vi.fn() }));
vi.mock('@stripe/stripe-js/pure', () => ({ loadStripe: vi.fn(async () => ({})) }));
vi.mock('@stripe/react-stripe-js', () => ({
    Elements: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
    PaymentElement: () => <div />,
    useStripe: () => ({ confirmPayment: stripeMock.confirmPayment }),
    useElements: () => ({}),
}));

import CheckoutPage from '@/app/[locale]/checkout/page';

const DISPLAY = { currency: 'USD', subtotal: 290, taxes: 22.82, total: 312.82, serviceFee: 26.09, chargedTotal: 338.91, converted: false };
const STAY = {
    hotelId: '9866104', offerId: 'TGX:offer', rateKey: 'TGX:offer',
    roomName: '2 Bedrooms Executive Triple room', hotelName: 'The Grand Mansion Menteng',
    checkIn: '2026-12-11', checkOut: '2026-12-13', adults: '4', children: '0',
    currency: 'USD', totalPrice: '338.91', expectedChargedTotal: '338.91',
    // The property page sends these from hotel_content; without them the screen shows no address.
    hotelAddress: 'Jl. Borobudur No.10 Pegangsaan', hotelCity: 'Jakarta', hotelCountry: 'Indonesia',
};

/** Prints a labelled block so the transcript reads as a journey. */
function step(n: number, title: string, body: string) {
    console.log(`\n${'='.repeat(74)}\nSTEP ${n} — ${title}\n${'='.repeat(74)}\n${body}`);
}
/** What a person can actually read on screen right now. */
function visible(): string {
    return (document.body.textContent ?? '')
        .replace(/\s+/g, ' ')
        .replace(/(?=(Reservation|Room type|Check in|Check out|Guest|Total|Booking))/g, '\n  ')
        .trim();
}

describe('a traveller books a room', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        query = new URLSearchParams(STAY).toString();
        stripeMock.confirmPayment.mockImplementation(async () => ({ paymentIntent: { id: 'pi_sim', status: 'requires_capture' } }));
        post.mockImplementation(async (path: string, body: Record<string, unknown>) => {
            if (path.endsWith('/prebook')) {
                step(2, 'browser asks the server to hold the rate  POST /hotels/prebook', JSON.stringify(body, null, 1));
                return { success: true, data: { prebookId: 'TGX:held', display: DISPLAY, boardCode: 'nomeal' } };
            }
            if (path.endsWith('/create-payment')) {
                step(4, 'server opens a Stripe authorisation  POST /hotels/create-payment', JSON.stringify(body, null, 1));
                return { success: true, data: { clientSecret: 'cs_sim', paymentIntentId: 'pi_sim', bookingReference: 'CG-SIM001', chargedTotal: 338.91, serviceFee: 26.09 } };
            }
            if (path.endsWith('/confirm')) {
                step(6, 'card authorised — server books the supplier and captures  POST /hotels/confirm', JSON.stringify(body, null, 1));
                return { success: true, data: {
                    bookingId: 'CG-SIM001', status: 'confirmed',
                    supplierReference: '46069448',
                    propertyAddress: 'Jl. Borobudur No.10 Pegangsaan, Jakarta, Indonesia',
                    propertyPhone: '+62 21 8060 0099',
                    checkInTime: '14:00', checkOutTime: '12:00',
                    board: 'Room only',
                    guestNames: ['Kevin Kevin', 'Dian Dian', 'Mey Mey', 'Aida Aida'],
                    policySummary: 'Refundable rate',
                } };
            }
            throw new Error(`unexpected POST ${path}`);
        });
        get.mockImplementation(async () => ({ success: true, data: { reference: 'CG-SIM001', status: 'CONFIRMED', bookingStatus: 'confirmed', failure: null } }));
    });

    it('walks from the rate on the property page to the confirmation screen', async () => {
        step(1, 'traveller arrives at checkout from a rate', JSON.stringify(STAY, null, 1));

        render(<NextIntlClientProvider locale="en" messages={en as never}><CheckoutPage /></NextIntlClientProvider>);

        await screen.findByText(/USD 338.91/);
        step(3, 'the price the server quoted replaces the URL placeholder', visible().slice(0, 600));

        await waitFor(() => expect(screen.getByRole('button', { name: /continue to payment/i })).toBeEnabled());
        fireEvent.change(screen.getAllByPlaceholderText('e.g. John')[0], { target: { value: 'Kevin' } });
        fireEvent.change(screen.getAllByPlaceholderText('e.g. Doe')[0], { target: { value: 'Kevin' } });
        fireEvent.change(screen.getByPlaceholderText('e.g. johndoe@gmail.com'), { target: { value: 'kevin@example.invalid' } });
        for (let i = 1; i <= 3; i++) {
            fireEvent.change(screen.getAllByPlaceholderText('e.g. John')[i], { target: { value: ['Dian', 'Mey', 'Aida'][i - 1] } });
            fireEvent.change(screen.getAllByPlaceholderText('e.g. Doe')[i], { target: { value: ['Dian', 'Mey', 'Aida'][i - 1] } });
        }
        fireEvent.click(screen.getByRole('button', { name: /continue to payment/i }));

        const payBtn = await screen.findByRole('button', { name: /^pay usd 338\.91$/i });
        step(5, 'payment step — the card form', visible().slice(0, 500));

        fireEvent.click(payBtn);
        await screen.findByText('CG-SIM001');
        expect(post).toHaveBeenCalledWith(expect.stringContaining('/create-payment'), expect.objectContaining({ amount: 312.82, displayedTotal: 338.91 }));
        expect(screen.queryByText('Service fee')).toBeNull();
        step(7, 'CONFIRMATION SCREEN — what the traveller sees', visible());

        // The page has no URL of its own — it is client state after a successful confirm, and
        // a refresh loses it. Dumped here so it can be opened and looked at without booking a
        // room at a live supplier.
        const out = process.env.CONFIRMATION_HTML_OUT;
        if (out) {
            const { writeFileSync } = await import('fs');
            writeFileSync(out, '<!DOCTYPE html>' + document.documentElement.outerHTML);
            console.log('\nwrote ' + out);
        }
    });
});
