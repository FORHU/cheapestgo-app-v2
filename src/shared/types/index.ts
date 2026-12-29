// ─── Auth ─────────────────────────────────────────────────────────────────────

export interface User {
    id: string;
    /** Null for an account made by SHOPRO sign-in, which has no email address. */
    email: string | null;
    role: 'user' | 'admin';
    firstName?: string;
    lastName?: string;
    avatar?: string;
}

export type AuthStep = 'email' | 'password' | 'register' | 'verify-email' | 'forgot-password';

// ─── Search / Destinations ────────────────────────────────────────────────────

export interface Destination {
    type: 'city' | 'airport' | 'history' | 'country' | 'hotel';
    title: string;
    subtitle: string;
    code?: string;
    countryCode?: string;
    id?: string;
    /** Geocoded centre — passed to hotel search so the map can open on the city. */
    lat?: number;
    lng?: number;
    lowestPrice?: number;
    priceCurrency?: string;
    /** Thumbnail URL for hotel-type suggestions. */
    image?: string | null;
    /** Granularity ladder rung — drives which resolution path the search uses. */
    rung?: 'country' | 'province' | 'city' | 'district' | 'poi';
    /** Mapbox bounding box [minLng, minLat, maxLng, maxLat] — used to scope map pins. */
    bbox?: [number, number, number, number];
    /** Original district/neighbourhood name when this result is a sub-city area. */
    districtName?: string;
    /** Canonical city for TGX search when user searched a district alias. */
    canonicalCity?: string;
}

export interface DateRange {
    checkIn: Date | null;
    checkOut: Date | null;
    flexibility: 'exact' | '1day' | '2days' | '3days' | '7days';
}

export interface RoomOccupancy {
    adults: number;
    childrenAges: number[];
}

export interface TravelersConfig {
    adults: number;
    children: number;
    rooms: number;
    occupancies?: RoomOccupancy[];
}

export interface SearchFilters {
    hotelName: string;
    starRating: number[];
    minRating: number;
    minReviewsCount: number;
    facilities: number[];
    strictFacilityFiltering: boolean;
    propertyTypes: string[];
    boardTypes: string[];
    refundable: boolean | null;
}

// ─── Flights ──────────────────────────────────────────────────────────────────

export interface FlightSegment {
    id: string;
    origin: Destination | null;
    destination: Destination | null;
    date: Date | null;
}

export interface FlightState {
    tripType: 'one-way' | 'round-trip' | 'multi-city';
    cabinClass: 'economy' | 'premium_economy' | 'business' | 'first';
    flights: FlightSegment[];
    passengers: {
        adults: number;
        children: number;
        infants: number;
    };
}

/** Normalized segment as returned by the backend search endpoint */
/**
 * One end of a segment. `time` is Local Airport Time with no offset — see `formatTime`.
 * The airport and city names are the provider's, absent when it sent none.
 */
export interface SegmentEnd {
    airport: string;
    airportName?: string;
    city?: string;
    terminal?: string;
    time: string;
}

export interface NormalizedSegment {
    segmentIndex: number;
    airline: string;
    airlineName?: string;
    origin: string;
    destination: string;
    flightNumber?: string;
    departure: SegmentEnd;
    arrival: SegmentEnd;
    duration: number;
    stops: number;
    aircraft?: string;
    cabinClass?: string;
}

/**
 * What the traveller will be charged for a fare, quoted by the server: the airline's price, our
 * service fee, and the total, in the currency the card is held in. Only on the single-offer read
 * (`GET /flights/offers/:offerId`); search results carry the airline's raw fare.
 */
export interface FlightQuote {
    currency: string;
    fare: number;
    serviceFee: number;
    total: number;
}

/** Normalized flight offer as returned by GET /api/v2/flights/search */
export interface FlightOffer {
    offerId: string;
    provider: string;
    price: {
        total: number;
        base: number;
        taxes: number;
        currency: string;
        pricePerAdult: number;
    };
    segments: NormalizedSegment[];
    totalDuration: number;
    /** Each direction's own elapsed time in minutes, by `segmentIndex`. */
    sliceDurations?: number[];
    totalStops: number;
    refundable: boolean;
    farePolicy?: {
        isRefundable: boolean;
        isChangeable: boolean;
        refundPenaltyAmount?: number | null;
        refundPenaltyCurrency?: string | null;
    } | null;
    seatsRemaining?: number;
    baggage?: {
        checkedBags?: number;
        weightPerBag?: string;
        cabinBag?: boolean;
    };
    brandedFare?: {
        brandName?: string;
        brandId?: string;
        fareType?: string;
    };
    alternatives?: FlightOffer[];
    quote?: FlightQuote;
    tripType?: 'one-way' | 'round-trip' | 'multi-city';
    traceId?: string;
    normalizedPriceUsd: number;
    bestScore: number;
    physicalFlightId: string;
    _rawOffer?: unknown;
    /**
     * Where the offer comes from. Absent on the flight search's own offers, which are Duffel's and
     * bookable here; `aviasales` on a referral offer (`ReferralFlightOffer`), which is booked on the
     * partner's site.
     */
    source?: FlightOfferSource;
    /** A referral offer's link and how fresh its price is. Only on a referral offer. */
    referral?: FlightOfferReferral;
}

export type FlightOfferSource = 'duffel' | 'aviasales';

export interface FlightOfferReferral {
    partner: 'aviasales';
    /** The fare on the partner's site, carrying our Travelpayouts marker. */
    deepLink: string;
    /** A cached price the partner saw recently rather than a live one: "Recently found price". */
    recentlyFound: boolean;
    foundAt: string | null;
}

/**
 * A partner's fare in the flight search's offer shape, so the same card draws it
 * (POST /api/v2/referrals/flights). Nothing it cannot know — refund terms, bags — is set.
 */
export type ReferralFlightOffer = FlightOffer & { source: 'aviasales'; referral: FlightOfferReferral };

export const isReferralOffer = (offer: FlightOffer): offer is ReferralFlightOffer =>
    offer.source === 'aviasales' && offer.referral !== undefined;

/** @deprecated — kept for reference only. Use FlightOffer above. */
export interface FlightPassenger {
    id: string;
    type: 'adult' | 'child' | 'infant_without_seat';
}

// ─── Hotels / Properties ──────────────────────────────────────────────────────

export interface Property {
    id: string;
    name: string;
    location: string;
    description: string;
    rating: number;
    reviews: number;
    price: number;
    currency?: string;
    originalPrice?: number;
    image: string;
    images: string[];
    amenities: string[];
    badges: string[];
    type: 'hotel' | 'apartment' | 'resort' | 'villa';
    coordinates: { lat: number; lng: number };
    refundableTag?: 'RFN' | 'NRFN' | string;
    distance?: string;
    boardTypes?: string[];
    city?: string;
    starRating?: number;
    provider?: 'travelgatex' | 'duffel';
    priceLoading?: boolean;
    rateId?: string;
    offerId?: string;
    _tgx?: {
        optionId: string;
        token: string;
        accessCode: string;
        supplierCode?: string;
        boardCode?: string;
        rateRules?: string[];
    };
    checkIn?: string;
    checkOut?: string;
    importantInformation?: string;
    contactEmail?: string;
    contactPhone?: string;
    contactWeb?: string;
    amenityGroups?: Array<{ amenityCode: string; type?: string; texts?: Array<{ language: string; text: string }> }>;
    giataId?: string;
    chainCode?: string;
}

export interface HotelOffer {
    offerId: string;
    hotelId: string;
    name: string;
    price: number;
    currency: string;
    boardType?: string;
    cancellationPolicy?: string;
    refundable?: boolean;
    roomName?: string;
    checkIn: string;
    checkOut: string;
    images?: string[];
    starRating?: number;
    reviewScore?: number;
    coordinates?: { lat: number; lng: number };
}

// ─── Booking ──────────────────────────────────────────────────────────────────

export type BookingStatus = 'pending' | 'confirmed' | 'cancelled' | 'failed';

export type HotelBookingStatus =
    | 'pending'
    | 'confirmed'
    | 'completed'
    | 'cancelled'
    | 'cancelled_refunded'
    | 'cancelled_refund_failed';

export type FlightBookingStatus =
    | 'booked'
    | 'pnr_created'
    | 'confirmed'
    | 'awaiting_ticket'
    | 'ticketed'
    | 'failed'
    | 'cancel_requested'
    | 'cancel_failed'
    | 'cancelled'
    | 'refund_pending'
    | 'refund_failed'
    | 'refunded'
    | 'cancelled_provider_missing';

export interface Booking {
    id: string;
    userId: string;
    type: 'flight' | 'hotel';
    status: BookingStatus;
    totalAmount: number;
    currency: string;
    createdAt: string;
    reference?: string;
}

/** Extended hotel booking as returned by GET /api/bookings */
export interface HotelBooking {
    source_brand?: string | null;
    id: string;
    type: 'hotel';
    status: HotelBookingStatus;
    booking_id?: string;
    property_name: string;
    property_image?: string;
    room_name?: string;
    check_in: string;
    check_out: string;
    guests_adults: number;
    guests_children: number;
    total_price: number;
    currency: string;
    created_at: string;
    holder_first_name?: string;
    holder_last_name?: string;
    holder_email?: string;
    special_requests?: string;
    cancellation_policy?: {
        refundableTag?: string;
        cancelPolicyInfos?: Array<{ cancelTime: string; amount: number; currency?: string }>;
        hotelRemarks?: string[];
    };
    provider?: string;

    // ── What a guest shows at the front desk ──────────────────────────────────
    //
    // These already arrive: `listForUser` spreads the whole row, so they have been on
    // the wire all along without being declared. The voucher is the first thing to need
    // them by name.

    /** Ours, the `GG-` series. Not what the property's system holds. */
    booking_reference?: string;
    /** The supplier's own reference, and `provider_metadata.supplierRef` is where it lives. */
    provider_metadata?: {
        supplierRef?: string;
        hotelCode?: string;
        clientReference?: string;
        /** Snapshotted at booking: part of the rate bought, not of the property today. */
        board?: string;
        checkInTime?: string;
        checkOutTime?: string;
    };
    voucher_code?: string;
    charged_price?: number;
}

/** Extended flight booking as returned by GET /api/bookings */
export interface FlightBooking {
    source_brand?: string | null;
    id: string;
    type: 'flight';
    status: FlightBookingStatus;
    pnr?: string;
    trip_type?: 'one-way' | 'round-trip' | 'multi-city';
    total_price: number;
    charged_price?: number;
    currency: string;
    created_at: string;
    provider?: string;
    flight_segments?: Array<{
        origin: string;
        destination: string;
        /**
         * Each end's own airport clock, as stored — not an instant: api-v2 parses the offer's
         * offset-less Local Airport Time where it runs. Print them as the trips screens do
         * (`formatBookingTime`) and never subtract a departure from an arrival in another zone.
         */
        departure: string;
        arrival?: string;
        airline?: string;
        flight_number?: string;
        // These already arrive — `listForUser` sends the whole row — and the itinerary is the
        // first thing to need them by name.
        /** The direction the leg flies in: 0 outbound, 1 the return — an offer's `segmentIndex`. */
        segment_index?: number;
        cabin_class?: string;
        origin_terminal?: string | null;
        destination_terminal?: string | null;
    }>;
    passengers?: Array<{
        first_name: string;
        last_name: string;
        type?: string;
        ticket_number?: string;
        seat_number?: string;
    }>;
    fare_policy?: {
        isRefundable?: boolean;
        isChangeable?: boolean;
        refundPenaltyAmount?: number;
        refundPenaltyCurrency?: string;
    };

    /**
     * When the airline actually issued the ticket — not when the order was placed.
     *
     * A PNR exists before issuance, so it is not evidence of a ticket. Nothing may call
     * itself an e-ticket, or print a ticket number, until this is set.
     */
    ticketed_at?: string | null;
    ticket_numbers?: string[];
    booking_reference?: string;
    provider_order_id?: string;
    /** What went back to the card after a cancellation — a Decimal column, so it may arrive as a string. */
    refund_amount?: number | string | null;
    refund_currency?: string | null;
}

export type AnyBooking = HotelBooking | FlightBooking;

/** Saved / wishlisted item */
export interface SavedTrip {
    id: string;
    type: 'flight' | 'hotel';
    title: string;
    subtitle?: string;
    price?: number;
    currency: string;
    image_url?: string;
    deep_link: string;
    created_at: string;
}

/** Price alert */
export interface PriceAlert {
    id: string;
    type: 'flight' | 'hotel';
    title: string;
    destination?: string;
    threshold_price?: number;
    currency: string;
    created_at: string;
}

/** User preferences */
export interface UserPreferences {
    currency?: string;
    language?: string;
    email_notifications?: boolean;
}

// ─── API Responses ────────────────────────────────────────────────────────────

export interface ApiResponse<T> {
    success: boolean;
    data?: T;
    error?: string;
    message?: string;
}

export interface PaginatedResponse<T> {
    data: T[];
    total: number;
    page: number;
    pageSize: number;
}

// ─── Auth (client-side) ───────────────────────────────────────────────────────

export interface RegisterData {
    email: string;
    password: string;
    firstName: string;
    lastName: string;
}

export type SocialProvider = 'google' | 'apple' | 'facebook';

// ─── Landing / Content types ──────────────────────────────────────────────────

export interface RecentItem {
    id: string;
    destination: string;
    dates: string;
    type: string;
    image: string;
    price: number;
}

export interface TelemetryData {
    label: string;
    value: string;
    subValue: string;
    trend: 'up' | 'down' | 'stable';
    icon: 'chart' | 'plane' | 'sun';
}

export interface Deal {
    id: string;
    title: string;
    subtitle: string;
    discount: string;
    originalPrice: number;
    salePrice: number;
    currency?: string;
    image: string;
    endsIn: string;
    tag?: string;
    origin?: string;
    destination?: string;
    departure_date?: string;
    return_date?: string;
    cabinClass?: string;
    lastRefreshedAt?: string;
}

export interface WeekendDeal {
    id: string | number;
    name: string;
    location: string;
    rating: number;
    reviews: number;
    originalPrice: number;
    salePrice: number;
    currency: string;
    image: string;
    badge?: string;
    hotelCode?: string;
    checkIn?: string;
    checkOut?: string;
}

export interface RecentSearch {
    id: string | number;
    destination: string;
    dates: string;
    travelers: string;
    rooms: string;
}

export interface VacationPackage {
    id: string | number;
    name: string;
    location: string;
    rating: number;
    reviews: number;
    originalPrice: number;
    salePrice: number;
    image: string;
    includes: string[];
    destinationCode?: string;
}

export const packageTabs = ["All Places", "Ho Chi Minh City", "Bali", "Seoul", "Bangkok"] as const;
export const styleTabs = ['Beach', 'Kid-Friendly', 'Ski', 'Romantic', 'Wellness and Relaxation'] as const;
