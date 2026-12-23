export interface HotelRetailPrice {
    total: number;
    nightly: number;
    currency: string;
}

export function withRetailPrice<T extends { price: number; currency: string; retail?: HotelRetailPrice }>(rate: T): T {
    return rate.retail ? { ...rate, price: rate.retail.nightly, currency: rate.retail.currency } : rate;
}

export interface RateRow {
    retail?: HotelRetailPrice;
    offerId: string;
    /** Per night. */
    price: number;
    /** The whole stay, in `currency`, as the supplier quoted it (api-v2 emits both). */
    stayTotal?: number;
    currency: string;
    boardCode?: string;
    boardName?: string;
    refundable: boolean;
    refundableTag: string;
    cancellationDeadline?: string;
}

// ─── Room-detail modal (mirrors cheapestgo-api-v2 src/lib/hotels/roomContent.types.ts) ──

export type SectionId =
    | 'room-layout' | 'toiletries' | 'food-drink' | 'bathroom' | 'internet-comms'
    | 'room-amenities' | 'media-tech' | 'kitchen' | 'general' | 'child-policy' | 'beds-extra';

/**
 * Icon vocabulary shared with the API. Every member must have an entry in the
 * `SECTION_ICONS` map in `room-content.tsx` — `Record<IconId, LucideIcon>` makes a
 * gap a compile error. Keep in sync with the API's `IconId`.
 */
export type IconId =
    | 'bath' | 'shower' | 'toiletries' | 'fridge' | 'coffee' | 'kitchen' | 'wifi'
    | 'phone' | 'tv' | 'wardrobe' | 'desk' | 'window' | 'safe' | 'ac' | 'heating'
    | 'smoking' | 'bed' | 'view' | 'child' | 'check';

export interface DetailItem { label: string; icon?: IconId; note?: string }

export interface DetailSection {
    id: SectionId;
    title: string;
    scope: 'room' | 'property';
    items: DetailItem[];
}

export interface AmenityGroup { groupName: string; amenities: string[]; nonFree: string[] }

export interface RoomContent {
    matchedRoomName?: string;
    /**
     * The matched ETG room group's photographs — where api-v2 sends a room's pictures today.
     * Read alongside `RoomOption.roomPhotos`, the name v1 and older api-v2 builds use.
     */
    gallery?: string[];
    keyFacts: DetailItem[];
    bedLine?: string;
    bedsExtraSummary?: string;
    sections: DetailSection[];
}

export interface RoomOption {
    retail?: HotelRetailPrice;
    id: string;
    offerId?: string;
    name: string;
    price: number;        // lowest rate price (total stay)
    currency: string;
    refundableTag?: string;
    boardType?: string;
    boardName?: string;
    maxOccupancy?: number;
    bedType?: string;
    size?: number;
    amenities?: string[];
    /**
     * The room's own photographs, matched from an ETG **Room Group**.
     *
     * Named as the API names it, and as v1 names it throughout. It was `roomImages` here
     * while the card read a third name again — `content.gallery`, which nothing ever
     * filled — so every room on every property page fell back to the hotel's exterior
     * shot even where the API had sent eight pictures of the room.
     *
     * Current api-v2 sends them as `content.gallery` instead and leaves this unset, so the
     * room list reads both — see `roomPhotosOf` in `room-selection.tsx`.
     */
    roomPhotos?: string[];
    cancellationDeadline?: string;
    cancelPolicy?: {
        refundable?: boolean;
        cancelPenalties?: Array<{ deadline?: string; amount?: number; currency?: string }>;
    };
    rates?: RateRow[];
    /** ETG room-detail content — attached by the API when a room-group matches. */
    content?: RoomContent;
}

export interface HotelContent {
    hotel_id: string;
    name: string | null;
    address: string | null;
    city: string | null;
    country: string | null;
    star_rating: number | null;
    description: string | null;
    images: string[];
    amenities: string[] | string | null;
    lat: number | null;
    lng: number | null;
    check_in_time?: string | null;
    check_out_time?: string | null;
    /**
     * The same two hours under the other names suppliers give them, read only when the
     * `_time` pair is absent. Not redundant: which pair arrives depends on the supplier,
     * and the property page falls back from one to the other.
     */
    check_in?: string | null;
    check_out?: string | null;
    /** ETG-sourced extras — grouped hotel amenities + property policy sections + free-text tail. */
    amenityGroups?: AmenityGroup[];
    roomPolicySections?: DetailSection[];
    additionalInfo?: string;
}

export interface PropertyReview {
    rating: number | string | null;
    reviews_count: number;
}

export interface ReviewItem {
    /** The row's id, stringified by api-v2 (it is a Postgres bigint). */
    id?: string;
    reviewer_name: string | null;
    score: number | string | null;
    pros: string | null;
    cons: string | null;
    headline: string | null;
    country: string | null;
    /** As the supplier sent it — usually ISO, but free text; parsed only when it parses. */
    review_date?: string | null;
    /** The supplier's word for who stayed — "couple", "family", … — shown as given. */
    traveler_type?: string | null;
}

export interface PropertyApiResponse {
    content?: HotelContent;
    reviews?: PropertyReview | null;
    reviewItems?: ReviewItem[];
    rooms?: RoomOption[];
    error?: string;
    /**
     * Stays are off sale, so `rooms` is empty for that reason rather than because the
     * hotel is full. The two are indistinguishable without this, and one of them should
     * put a notice on the page.
     */
    maintenance?: boolean;
    ratesFailed?: boolean;
}

export interface PropertySearchParams {
    checkIn?: string;
    checkOut?: string;
    adults?: string;
    children?: string;
    destination?: string;
    currency?: string;
}

// Design tokens — kept alongside types so all hotel components share one source of truth
export const HOTEL_TOKENS = {
    ACCENT: '#FF6B4B',
    GREEN:  '#2FB67F',
    TEXT:   '#F5EFE4',
    BG:     'linear-gradient(180deg,#15111E,#1B1526)',
} as const;

export function ratingInfo(score: number): { label: string; color: string } {
    if (score >= 9) return { label: 'Exceptional', color: HOTEL_TOKENS.GREEN };
    if (score >= 8) return { label: 'Excellent',   color: '#4FA8E0' };
    return                  { label: 'Good',        color: '#E0A23C' };
}
