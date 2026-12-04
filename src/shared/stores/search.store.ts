import { create } from 'zustand';
import { asDay, defaultStay, earliestBookableDay } from '@/shared/lib/stay';
import { persist } from 'zustand/middleware';
import type { DistanceUnit } from '@/shared/lib/distance';

/** How many recent destinations the search bar offers. Shared with the sign-in handoff,
 *  which merges two lists and must cap the result the same way. */
export const MAX_RECENT_SEARCHES = 5;
import { useShallow } from 'zustand/react/shallow';
import type {
    Destination,
    DateRange,
    TravelersConfig,
    SearchFilters,
    FlightState,
    FlightSegment,
    RoomOccupancy,
} from '@/shared/types';

// ─── Re-export types used by consumers ────────────────────────────────────────
export type { Destination, DateRange, TravelersConfig, RoomOccupancy };

// ─── Suggestions state ────────────────────────────────────────────────────────
export interface SuggestionsState {
    items: Destination[];
    loading: boolean;
}

// ─── Full store shape ─────────────────────────────────────────────────────────
interface SearchState {
    // Destination
    destination: Destination | null;
    destinationQuery: string;

    // Dates
    dates: DateRange;

    // Travelers
    travelers: TravelersConfig;

    // Locale prefs (persisted)
    userCurrency: string;
    userCountry: string;
    /** km or miles, as the viewer picked. `null` until they pick — the browser region decides till then. */
    distanceUnit: DistanceUnit | null;

    // Recent searches (persisted)
    recentSearches: Destination[];

    // UI
    activeDropdown: string | null;
    isSearching: boolean;

    // Filters
    filters: SearchFilters;
    isMobileFiltersOpen: boolean;

    // Destination suggestions
    suggestions: SuggestionsState;

    // Search mode & flight state (persisted)
    searchMode: 'hotels' | 'flights' | 'ai';
    flightState: FlightState;

    // ─── Actions ────────────────────────────────────────────────────────────
    setDestination: (d: Destination | null) => void;
    setDestinationQuery: (q: string) => void;
    setDates: (dates: Partial<DateRange>) => void;
    setTravelers: (t: Partial<TravelersConfig>) => void;
    setUserCurrency: (c: string) => void;
    setUserCountry: (c: string) => void;
    setDistanceUnit: (u: DistanceUnit) => void;
    addRecentSearch: (d: Destination) => void;
    removeRecentSearch: (title: string) => void;
    clearRecentSearches: () => void;
    updateRecentSearchPrice: (title: string, price: number, currency: string) => void;
    setActiveDropdown: (k: string | null) => void;
    setIsSearching: (v: boolean) => void;

    // Filter actions
    setIsMobileFiltersOpen: (v: boolean) => void;
    setFilters: (f: Partial<SearchFilters>) => void;
    toggleStarRating: (star: number) => void;
    toggleFacility: (id: number) => void;
    togglePropertyType: (type: string) => void;
    toggleBoardType: (code: string) => void;
    setRefundable: (v: boolean | null) => void;
    resetFilters: () => void;

    // Suggestions
    setSuggestions: (items: Destination[]) => void;
    setSuggestionsLoading: (loading: boolean) => void;

    // Flight actions
    setSearchMode: (mode: 'hotels' | 'flights' | 'ai') => void;
    setFlightType: (type: FlightState['tripType']) => void;
    setFlightCabin: (cabin: FlightState['cabinClass']) => void;
    setFlightSegment: (index: number, segment: Partial<FlightSegment>) => void;
    addFlightSegment: () => void;
    removeFlightSegment: (index: number) => void;
    setFlightPassengers: (p: Partial<FlightState['passengers']>) => void;

    reset: () => void;
}

// ─── Initial values ───────────────────────────────────────────────────────────
const initialDates: DateRange = { checkIn: null, checkOut: null, flexibility: 'exact' };
const initialTravelers: TravelersConfig = { adults: 2, children: 0, rooms: 1 };
const initialFilters: SearchFilters = {
    hotelName: '',
    starRating: [],
    minRating: 0,
    minReviewsCount: 0,
    facilities: [],
    strictFacilityFiltering: false,
    propertyTypes: [],
    boardTypes: [],
    refundable: null,
};
const initialFlightState: FlightState = {
    tripType: 'round-trip',
    cabinClass: 'economy',
    flights: [
        { id: '1', origin: null, destination: null, date: null },
        { id: '2', origin: null, destination: null, date: null },
    ],
    passengers: { adults: 1, children: 0, infants: 0 },
};

/**
 * What money and market a visitor starts on, before they pick anything.
 *
 * Build-time, per brand, exactly as v1 does it (`src/stores/searchStore.ts`): AirangGo is
 * built with KRW/KR and CheapestGo with USD/US. These were hardcoded to `KRW`/`KR` here,
 * which is right for one brand and wrong for the other — CheapestGo opened every new visitor
 * in Korean won, and `userCountry` is sent on as the traveller's market, so TravelgateX was
 * quoting Korean-market rates to everyone (`gKR hKR` in the offer id).
 *
 * The fallback is USD/US rather than the brand's, because a build that forgot to set these
 * should look obviously unconfigured rather than quietly serve another brand's currency.
 *
 * `||`, not `??`. These are build args, and a GitHub Actions `${{ vars.X }}` for a variable
 * that is not set expands to the empty string, not to nothing — so Docker gets `X=` and Next
 * inlines `""`. `??` keeps that empty string, and `userCurrency: ''` reaches
 * `Intl.NumberFormat`, which throws `RangeError: Invalid currency code` from a `useMemo` and
 * takes the whole search page down to its error boundary. That is how dev shipped on
 * 2026-12-04: the variable was set on the `production` environment only. Unset and set-to-
 * empty mean the same thing here, so both have to fall back.
 */
const DEFAULT_CURRENCY = process.env.NEXT_PUBLIC_DEFAULT_CURRENCY || 'USD';
const DEFAULT_COUNTRY  = process.env.NEXT_PUBLIC_DEFAULT_COUNTRY  || 'US';

/**
 * Which shape the stored state is in. Bumped whenever a stored value has to be repaired:
 * zustand calls `migrate` only when the stored version differs from this one, so a fix that
 * does not bump it never reaches a browser that already holds the bad value.
 */
export const SEARCH_STORE_VERSION = 2;

/**
 * Brings stored state up to [SEARCH_STORE_VERSION].
 *
 * v1 — `userCurrency` was hardcoded to `KRW`/`KR`, which is right for AirangGo and wrong for
 * CheapestGo. It is persisted, so every visitor who had loaded the site was carrying the wrong
 * currency and would have kept it forever; clearing browser data is not a fix anyone performs.
 *
 * v2 — the same lesson again, from the other direction. A build that inlined an empty
 * `NEXT_PUBLIC_DEFAULT_CURRENCY` put `''` here, and `partialize` wrote it to localStorage.
 * Correcting the build does not reach that browser: the stored empty string is merged back
 * over the default on every load, and `Intl.NumberFormat` throws on it.
 *
 * The v2 repair is deliberately a repair and not a reset — a currency the visitor chose
 * themselves survives, and only a value nothing can render is replaced. It is also left
 * outside the version gate, so it holds for any future version rather than only for the one
 * hop that introduced it.
 */
export function migrateSearchState(persisted: unknown, version: number): SearchState {
    const state = (persisted ?? {}) as Partial<SearchState>;
    if (version < 1) {
        state.userCurrency = DEFAULT_CURRENCY;
        state.userCountry  = DEFAULT_COUNTRY;
    }
    if (!state.userCurrency) state.userCurrency = DEFAULT_CURRENCY;
    if (!state.userCountry)  state.userCountry  = DEFAULT_COUNTRY;
    return state as SearchState;
}

// ─── Store ────────────────────────────────────────────────────────────────────
export const useSearchStore = create<SearchState>()(
    persist(
        (set) => ({
            destination: null,
            destinationQuery: '',
            dates: initialDates,
            travelers: initialTravelers,
            userCurrency: DEFAULT_CURRENCY,
            userCountry: DEFAULT_COUNTRY,
            distanceUnit: null,
            recentSearches: [],
            activeDropdown: null,
            isSearching: false,
            filters: initialFilters,
            isMobileFiltersOpen: false,
            suggestions: { items: [], loading: false },
            searchMode: 'hotels',
            flightState: initialFlightState,

            setDestination: (destination) => set({ destination }),
            setDestinationQuery: (destinationQuery) => set({ destinationQuery }),

            /**
             * A stay that cannot be booked becomes the **Default Stay**.
             *
             * It used to become *tomorrow*, which is the other half of the same empty
             * window — OTV holds near-zero inventory for same-day and next-day stays, so
             * this rescued an unbookable date into a barely-bookable one and the search
             * came back with rooms nobody could take. One rule, shared with every other
             * caller, rather than a second opinion kept here.
             */
            setDates: (dates) => set((s) => {
                const next = { ...s.dates, ...dates };
                if (next.checkIn && asDay(next.checkIn) < earliestBookableDay()) {
                    const stay = defaultStay();
                    next.checkIn = new Date(`${stay.checkIn}T00:00:00`);
                    if (!next.checkOut || next.checkOut <= next.checkIn) {
                        next.checkOut = new Date(`${stay.checkOut}T00:00:00`);
                    }
                }
                return { dates: next };
            }),

            setTravelers: (t) => set((s) => ({ travelers: { ...s.travelers, ...t } })),
            setUserCurrency: (userCurrency) => set({ userCurrency }),
            setUserCountry: (userCountry) => set({ userCountry }),
            setDistanceUnit: (distanceUnit) => set({ distanceUnit }),

            addRecentSearch: (destination) => set((s) => {
                const filtered = s.recentSearches.filter((d) => d.title !== destination.title);
                return { recentSearches: [destination, ...filtered].slice(0, MAX_RECENT_SEARCHES) };
            }),
            removeRecentSearch: (title) => set((s) => ({
                recentSearches: s.recentSearches.filter((d) => d.title !== title),
            })),
            clearRecentSearches: () => set({ recentSearches: [] }),
            updateRecentSearchPrice: (title, price, currency) => set((s) => ({
                recentSearches: s.recentSearches.map((d) =>
                    d.title === title ? { ...d, lowestPrice: price, priceCurrency: currency } : d
                ),
            })),

            setActiveDropdown: (activeDropdown) => set({ activeDropdown }),
            setIsSearching: (isSearching) => set({ isSearching }),

            setIsMobileFiltersOpen: (isMobileFiltersOpen) => set({ isMobileFiltersOpen }),
            setFilters: (f) => set((s) => ({ filters: { ...s.filters, ...f } })),
            toggleStarRating: (star) => set((s) => {
                const cur = s.filters.starRating;
                const next = cur.includes(star) ? cur.filter((x) => x !== star) : [...cur, star].sort((a, b) => b - a);
                return { filters: { ...s.filters, starRating: next } };
            }),
            toggleFacility: (id) => set((s) => {
                const cur = s.filters.facilities;
                const next = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id];
                return { filters: { ...s.filters, facilities: next } };
            }),
            togglePropertyType: (type) => set((s) => {
                const cur = s.filters.propertyTypes;
                const next = cur.includes(type) ? cur.filter((t) => t !== type) : [...cur, type];
                return { filters: { ...s.filters, propertyTypes: next } };
            }),
            toggleBoardType: (code) => set((s) => {
                const cur = s.filters.boardTypes;
                const next = cur.includes(code) ? cur.filter((c) => c !== code) : [...cur, code];
                return { filters: { ...s.filters, boardTypes: next } };
            }),
            setRefundable: (refundable) => set((s) => ({ filters: { ...s.filters, refundable } })),
            resetFilters: () => set({ filters: initialFilters }),

            setSuggestions: (items) => set((s) => ({ suggestions: { ...s.suggestions, items } })),
            setSuggestionsLoading: (loading) => set((s) => ({ suggestions: { ...s.suggestions, loading } })),

            setSearchMode: (searchMode) => set({ searchMode }),
            setFlightType: (type) => set((s) => ({ flightState: { ...s.flightState, tripType: type } })),
            setFlightCabin: (cabin) => set((s) => ({ flightState: { ...s.flightState, cabinClass: cabin } })),

            setFlightSegment: (index, segment) => set((s) => {
                const flights = [...s.flightState.flights];
                if (!flights[index]) return s;
                flights[index] = { ...flights[index], ...segment };
                // Round-trip auto-sync
                if (s.flightState.tripType === 'round-trip' && index === 0 && flights[1]) {
                    if (segment.origin) flights[1].destination = segment.origin;
                    if (segment.destination) flights[1].origin = segment.destination;
                }
                // Date order enforcement
                if (segment.date) {
                    for (let i = index + 1; i < flights.length; i++) {
                        if (flights[i].date && flights[i].date! < segment.date!) flights[i].date = segment.date;
                    }
                    for (let i = index - 1; i >= 0; i--) {
                        if (flights[i].date && flights[i].date! > segment.date!) flights[i].date = segment.date;
                    }
                }
                return { flightState: { ...s.flightState, flights } };
            }),

            addFlightSegment: () => set((s) => {
                if (s.flightState.flights.length >= 4) return s;
                const lastDate = s.flightState.flights[s.flightState.flights.length - 1]?.date;
                return {
                    flightState: {
                        ...s.flightState,
                        flights: [
                            ...s.flightState.flights,
                            { id: Math.random().toString(), origin: null, destination: null, date: lastDate ?? null },
                        ],
                    },
                };
            }),

            removeFlightSegment: (index) => set((s) => {
                if (s.flightState.flights.length <= 1) return s;
                return {
                    flightState: {
                        ...s.flightState,
                        flights: s.flightState.flights.filter((_, i) => i !== index),
                    },
                };
            }),

            setFlightPassengers: (passengers) => set((s) => ({
                flightState: { ...s.flightState, passengers: { ...s.flightState.passengers, ...passengers } },
            })),

            reset: () => set({
                destination: null,
                destinationQuery: '',
                dates: initialDates,
                travelers: initialTravelers,
                activeDropdown: null,
                filters: initialFilters,
                isMobileFiltersOpen: false,
                suggestions: { items: [], loading: false },
                flightState: initialFlightState,
            }),
        }),
        {
            name: 'cheapestgo-search-v2',
            storage: {
                getItem: (name) => {
                    if (typeof window === 'undefined') return null;
                    const str = localStorage.getItem(name);
                    return str ? JSON.parse(str) : null;
                },
                setItem: (name, value) => {
                    if (typeof window !== 'undefined') localStorage.setItem(name, JSON.stringify(value));
                },
                removeItem: (name) => {
                    if (typeof window !== 'undefined') localStorage.removeItem(name);
                },
            },
            partialize: (s) => ({
                recentSearches: s.recentSearches,
                destination: s.destination,
                destinationQuery: s.destinationQuery,
                userCurrency: s.userCurrency,
                userCountry: s.userCountry,
                distanceUnit: s.distanceUnit,
                searchMode: s.searchMode,
                flightState: s.flightState,
            }) as SearchState,
            // Both live above, next to the defaults they repair to.
            version: SEARCH_STORE_VERSION,
            migrate: migrateSearchState,
        }
    )
);

// ─── Selector hooks ────────────────────────────────────────────────────────────
export const useDestination = () => useSearchStore((s) => s.destination);
export const useDestinationQuery = () => useSearchStore((s) => s.destinationQuery);
export const useUserCurrency = () => useSearchStore((s) => s.userCurrency);
export const useUserCountry = () => useSearchStore((s) => s.userCountry);
export const useDates = () => useSearchStore((s) => s.dates);
export const useTravelers = () => useSearchStore((s) => s.travelers);
export const useRecentSearches = () => useSearchStore((s) => s.recentSearches);
export const useActiveDropdown = () => useSearchStore((s) => s.activeDropdown);
export const useIsSearching = () => useSearchStore((s) => s.isSearching);
export const useSearchMode = () => useSearchStore((s) => s.searchMode);
export const useFlightState = () => useSearchStore((s) => s.flightState);
export const useSearchFilters = () => useSearchStore((s) => s.filters);

export const useSearchActions = () =>
    useSearchStore(
        useShallow((state) => ({
            setDestination: state.setDestination,
            setDestinationQuery: state.setDestinationQuery,
            setDates: state.setDates,
            setTravelers: state.setTravelers,
            setUserCurrency: state.setUserCurrency,
            setUserCountry: state.setUserCountry,
            setDistanceUnit: state.setDistanceUnit,
            setActiveDropdown: state.setActiveDropdown,
            setFilters: state.setFilters,
            setIsMobileFiltersOpen: state.setIsMobileFiltersOpen,
            resetFilters: state.resetFilters,
            addRecentSearch: state.addRecentSearch,
            removeRecentSearch: state.removeRecentSearch,
            clearRecentSearches: state.clearRecentSearches,
            reset: state.reset,
        }))
    );
