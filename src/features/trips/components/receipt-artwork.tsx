'use client';

import { hotelImage, HOTEL_IMAGE_SIZE } from '@/shared/lib/hotel-image';
import type { FlightBooking, HotelBooking } from '@/shared/types';

export function ReceiptHotelPhoto({ hotel }: { hotel: HotelBooking }) {
    if (!hotel.property_image?.startsWith('https://')) return null;
    return (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={hotelImage(hotel.property_image, HOTEL_IMAGE_SIZE.card)} alt={hotel.property_name}
            className="mb-4 h-44 w-full rounded-lg object-cover" onError={event => { event.currentTarget.hidden = true; }} />
    );
}

export function ReceiptAirlineLogo({ segment }: { segment: NonNullable<FlightBooking['flight_segments']>[number] }) {
    const carrier = segment.airline?.trim().toUpperCase();
    const code = carrier?.match(/^[A-Z0-9]{2}$/)?.[0]
        ?? segment.flight_number?.trim().toUpperCase().match(/^([A-Z0-9]{2})\s*\d+$/)?.[1];
    if (!code || !/[A-Z]/.test(code)) return null;
    return (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={`https://pics.avs.io/200/200/${code}.png`} alt="" width={32} height={32}
            className="mb-1 rounded bg-white object-contain" onError={event => { event.currentTarget.hidden = true; }} />
    );
}
