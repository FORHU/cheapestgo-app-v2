'use client';

import React, { useMemo, useCallback, useEffect, useRef } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { MappableProperty } from '@/shared/components/map/types';
import { useHotelClusters, isCluster, type ViewBounds } from '@/shared/components/map/useHotelClusters';
import { ClusterPin } from '@/shared/components/map/ClusterPin';
import { useTranslations } from 'next-intl';
import { useMapboxInstance } from './hooks/useMapboxInstance';
import { useMapReveal } from './hooks/useMapReveal';
import { useMapInteractions, PoiData } from './hooks/useMapInteractions';
import { useMapViewport } from './hooks/useMapViewport';
import { MapContainer } from './components/MapContainer';
import { SelectedPropertyPopup } from './components/SelectedPropertyPopup';
import { Source, Layer } from 'react-map-gl/mapbox';
import { PoiPopup } from './components/PoiPopup';
import { MapSearchOverlay } from './components/MapSearchOverlay';
import { useRouter } from '@/i18n/navigation';
import { useUserCurrency } from '@/shared/stores/search.store';
import { convertCurrency } from '@/shared/lib/currency';
import { useMapDetails } from './hooks/useMapDetails';
import { MapDetailsPanel } from './components/MapDetailsPanel';
import { env } from '@/shared/lib/env';
import { useIsMobile } from '@/shared/hooks/useMediaQuery';
import { formatCurrency } from '@/shared/lib/format';
import { NearbyPlaceMarker, POI_EXIT_MS } from '@/shared/components/map/NearbyPlaceMarker';
import { HotelPin } from '@/shared/components/map/HotelPin';
import { LoadingPin, LOADING_PIN_EXIT_MS } from '@/shared/components/map/LoadingPin';
import { useTheme } from '@/shared/components/ThemeContext';
import { NearbyPlacePopup } from '@/shared/components/map/NearbyPlacePopup';
import { useNearbyGems, type NearbyGem } from '@/features/hotels/hooks/useNearbyGems';
import type { NearbyPlace } from '@/shared/components/map/useMapNearbyPlaces';
import type { MapEvent } from 'react-map-gl/mapbox';
import type { Marker as MapboxMarker } from 'mapbox-gl';
import { isAbortError } from '@/shared/lib/error';
import { useBrandProfile } from '@/shared/components/BrandProvider';
import { BRAND, brandHex, brandTheme } from '@/shared/lib/palette';

/**
 * A place on the map, plus where it sits in the entrance stagger.
 *
 * `popIndex` is per *arrival*, not per list position. The places come in three
 * category batches at three different moments, and a marker in the second batch
 * has to start counting its wait from zero — take its index in the combined
 * list instead and it inherits whatever the first batch left off at, which at
 * this list's length is the stagger cap: it would sit invisible for the better
 * part of half a second after landing.
 */
type DrawnPlace = NearbyPlace & { popIndex: number };

/** Identity of a place, used both to dedupe the batch and to key the marker. */
const placeKey = (p: { name: string; lat: number; lng: number }) => `${p.name}-${p.lat}-${p.lng}`;

/**
 * Fold an incoming list into the batch already on the map: keep every place
 * that is there, add the ones that are not, and number the arrivals from zero.
 *
 * Additive on purpose — see the call site. Returns `prev` untouched when
 * nothing new arrived, so the repeated upstream updates that carry no new
 * places (a rating landing, a re-sorted hotel list changing an object's
 * identity) stop short of re-rendering every marker.
 */
function withPopOrder(prev: DrawnPlace[], incoming: NearbyPlace[]): DrawnPlace[] {
    const byKey = new Map(prev.map(p => [placeKey(p), p]));
    let arrivals = 0;
    for (const place of incoming) {
        const key = placeKey(place);
        if (byKey.has(key)) continue;
        byKey.set(key, { ...place, popIndex: arrivals++ });
    }
    return arrivals === 0 ? prev : Array.from(byKey.values());
}

// Haversine distance
const calculateDistance = (l1: { lat: number; lng: number }, l2: { lat: number; lng: number }) => {
    const R = 6371;
    const dLat = (l2.lat - l1.lat) * (Math.PI / 180);
    const dLng = (l2.lng - l1.lng) * (Math.PI / 180);
    const a =
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(l1.lat * (Math.PI / 180)) * Math.cos(l2.lat * (Math.PI / 180)) *
        Math.sin(dLng / 2) * Math.sin(dLng / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return (R * c).toFixed(2);
};

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
    const R = 6371;
    const toRad = (d: number) => (d * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function createCircleGeoJSON(center: [number, number], radiusMeters: number): GeoJSON.Feature<GeoJSON.Polygon> {
    const points = 64;
    const coords: [number, number][] = [];
    const R = 6371000;
    const lat = (center[1] * Math.PI) / 180;
    const lng = (center[0] * Math.PI) / 180;
    for (let i = 0; i <= points; i++) {
        const angle = (i / points) * 2 * Math.PI;
        const dlat = (radiusMeters / R) * Math.cos(angle);
        const dlng = (radiusMeters / R) * Math.sin(angle) / Math.cos(lat);
        coords.push([((lng + dlng) * 180) / Math.PI, ((lat + dlat) * 180) / Math.PI]);
    }
    return { type: 'Feature', geometry: { type: 'Polygon', coordinates: [coords] }, properties: {} };
}

const DISTRICT_MARKER_THRESHOLD = 11;

/**
 * The nearby-places radius, as ink rather than as a colour of its own.
 *
 * It was a blue that belonged to nothing else on the map and read as a feature
 * in its own right. Blackish reads as a measurement — but only over the day
 * basemap; the night preset would swallow it, so the dark theme takes the same
 * ink inverted. Mapbox paint properties cannot read the `--map-card-*` variables
 * the POI discs invert through, so the rule is spelled out again here.
 */
const RADIUS_INK = { light: '#0f172a', dark: '#e2e8f0' } as const; // slate-900 / slate-200

/**
 * Zoom the map settles on when a hotel is picked — close enough to read the
 * surrounding streets and see which block the hotel sits on, without losing
 * the neighbouring pins entirely.
 */
const SELECT_ZOOM = 15.5;

/**
 * What the pins are drawn from while a search is still running: nothing.
 *
 * A streaming search lands its hotels in batches, so drawing them as they came put
 * pins popping on and off the map for the whole of the search — and the grey
 * placeholder pins that stood in before the first batch claimed spots no hotel was
 * at. The search page says it is still looking instead, and the pins arrive
 * together once the answer is in. Module-level so the empty list keeps one
 * identity and the clustering memo does not rerun on every render.
 */
const NO_PINS: MappableProperty[] = [];

interface SearchMapContainerProps {
    properties: MappableProperty[];
    selectedId: string | null;
    onSelectId: (id: string | null) => void;
    hoveredId: string | null;
    onHoverId: (id: string | null) => void;
    onViewDetails: (id: string, offerId?: string) => void;
    searchOverlayClassName?: string;
    defaultCenter?: { lng: number; lat: number };
    /** A search is still running: no hotel pins are drawn until it finishes. */
    isSearching?: boolean;
    attribution?: string;
    districtBbox?: [number, number, number, number];
    districtName?: string;
    cityName?: string;
    onZoomChange?: (zoom: number) => void;
    /**
     * Where the camera came to rest, after a gesture or a move the code made itself.
     *
     * `onZoomChange` reports half of a camera. The search page needs the other half so that
     * leaving for a property and coming back can put the map where it was left rather than
     * back on the destination.
     */
    onCameraChange?: (camera: { lng: number; lat: number; zoom: number }) => void;
    /** Opening zoom. Restores a remembered camera; otherwise the map's own default. */
    defaultZoom?: number;
    showAllProperties?: boolean;
    /**
     * Whether to draw the nearby-place discs and their radius. Owned by the
     * toolbar's toggle, which lives on the search page — the map only obeys it.
     * Defaults on, so the map behaves as it always has if nobody passes it.
     */
    showPois?: boolean;
}

export const SearchMapContainer = React.memo(({
    properties,
    selectedId,
    onSelectId,
    hoveredId,
    onHoverId,
    onViewDetails,
    searchOverlayClassName,
    defaultCenter,
    isSearching,
    attribution,
    districtBbox,
    districtName: _districtName,
    cityName: _cityName,
    onZoomChange,
    onCameraChange,
    defaultZoom,
    showAllProperties,
    showPois = true,
}: SearchMapContainerProps) => {
    const { mapRef, isMapLoaded, isMapIdle, handleMapLoad: instanceHandleMapLoad, handleMapStyleChange } = useMapboxInstance();
    const isMapRevealed = useMapReveal(mapRef, isMapLoaded);
    const isMobile = useIsMobile();
    const router = useRouter();
    const targetCurrency = useUserCurrency();
    const { theme } = useTheme();
    // Mapbox draws the route in WebGL, where a CSS variable means nothing.
    const routeStops = brandHex(useBrandProfile().accent, theme);

    /**
     * The cluster marker renders into its own React root attached to a Mapbox element, which
     * is outside this tree and so outside next-intl's provider. Its words are resolved here
     * and handed over, rather than the marker reaching for a hook it cannot use.
     */
    const tSearch = useTranslations('search');
    const clusterLabels = useMemo(() => ({
        checking: (count: number) => tSearch('v2.clusterChecking', { count }),
        hotels:   (count: number) => tSearch('v2.clusterHotels',   { count }),
    }), [tSearch]);

    const mappableProperties = useMemo(() =>
        properties.filter(p =>
            p.coordinates &&
            isFinite(p.coordinates.lat) &&
            isFinite(p.coordinates.lng) &&
            (p.coordinates.lat !== 0 || p.coordinates.lng !== 0) &&
            p.coordinates.lat >= -90 &&
            p.coordinates.lat <= 90 &&
            p.coordinates.lng >= -180 &&
            p.coordinates.lng <= 180
        ),
        [properties]
    );

    const markerPrices = useMemo(() => {
        const prices: Record<string, number> = {};
        for (const p of mappableProperties) {
            prices[p.id] = convertCurrency(p.price, p.currency || 'USD', targetCurrency);
        }
        return prices;
    }, [mappableProperties, targetCurrency]);

    const _displayPrices = useMemo(() => {
        const formatted: Record<string, string> = {};
        for (const p of mappableProperties) {
            formatted[p.id] = formatCurrency(markerPrices[p.id] || 0, targetCurrency);
        }
        return formatted;
    }, [mappableProperties, markerPrices, targetCurrency]);

    const [currentZoom, setCurrentZoom] = React.useState(12);

    const handleMapLoad = useCallback((_e?: MapEvent) => {
        instanceHandleMapLoad();
    }, [instanceHandleMapLoad]);

    const markerProperties = useMemo(() => {
        if (!districtBbox || showAllProperties || currentZoom < DISTRICT_MARKER_THRESHOLD) return mappableProperties;
        const [minLng, minLat, maxLng, maxLat] = districtBbox;
        return mappableProperties.filter(p =>
            p.coordinates.lng >= minLng && p.coordinates.lng <= maxLng &&
            p.coordinates.lat >= minLat && p.coordinates.lat <= maxLat
        );
    }, [mappableProperties, districtBbox, currentZoom, showAllProperties]);

    // ── Viewport bounds ──────────────────────────────────────────────────────
    // Read back from the map rather than derived from state, so it describes where
    // the map actually is after a programmatic move as well as a user gesture.
    // Refreshed on idle, which fires once the map settles from either.
    const [viewBounds, setViewBounds] = React.useState<ViewBounds | null>(null);

    const updateViewBounds = useCallback(() => {
        const map = mapRef.current?.getMap?.();
        const b = map?.getBounds?.();
        if (!b) return;
        // Padded by 50% so markers just off-screen are already mounted and do not
        // pop in as the user pans onto them.
        const padX = (b.getEast() - b.getWest()) * 0.5;
        const padY = (b.getNorth() - b.getSouth()) * 0.5;
        const next: ViewBounds = {
            minLng: b.getWest()  - padX,
            maxLng: b.getEast()  + padX,
            minLat: b.getSouth() - padY,
            maxLat: b.getNorth() + padY,
        };
        setViewBounds(prev =>
            prev
            && prev.minLng === next.minLng && prev.maxLng === next.maxLng
            && prev.minLat === next.minLat && prev.maxLat === next.maxLat
                ? prev
                : next,
        );
    }, [mapRef]);

    // Clusters carry only ids, so drawing a lone hotel needs its property back.
    const propertyById = useMemo(() => {
        const map = new Map<string, MappableProperty>();
        for (const p of markerProperties) map.set(p.id, p);
        return map;
    }, [markerProperties]);

    // ── Clustering ───────────────────────────────────────────────────────────
    // Without this the map mounts one Mapbox marker per hotel — around 1,100 for a
    // Seoul search — and every one is re-transformed on each frame of a pan. Grouping
    // bounds that count without hiding anything: a cluster says how many it stands
    // for and the cheapest price among them.
    //
    // Fed nothing while the search runs (see `NO_PINS`): with no clusters, the marker
    // effect below removes every pin already up and mounts none, and the moment the
    // search finishes the whole set is drawn in one pass. A hotel picked from the
    // card rail meanwhile still gets its own pin and popup — that is
    // `SelectedPropertyPopup`, which reads `mappableProperties` rather than this.
    const { clusters, getExpansionZoom, getLeaves } = useHotelClusters(
        isSearching ? NO_PINS : markerProperties,
        viewBounds,
        currentZoom,
        markerPrices,
    );

    const [selectedPoi, setSelectedPoi] = React.useState<PoiData | null>(null);
    const [hoveredPoi, setHoveredPoi] = React.useState<PoiData | null>(null);

    const [routeGeometry, setRouteGeometry] = React.useState<GeoJSON.Geometry | null>(null);
    const [carDuration, setCarDuration] = React.useState<string | null>(null);
    const [walkDuration, setWalkDuration] = React.useState<string | null>(null);

    const { handleMapClick, onMouseMove, attachMouseLeave } = useMapInteractions({
        mapRef,
        onSelectId,
        onSelectPoi: setSelectedPoi,
        onHoverPoi: setHoveredPoi,
    });

    React.useEffect(() => {
        if (!isMapLoaded || !mapRef.current) return;
        const map = mapRef.current.getMap();
        if (!map) return;
        const cleanup = attachMouseLeave(map);
        return cleanup;
    }, [isMapLoaded, attachMouseLeave, mapRef]);

    // Track movement so pins can ignore the mouseenter events a moving map
    // generates. Any hover already showing is dropped when the map starts to move.
    React.useEffect(() => {
        if (!isMapLoaded || !mapRef.current) return;
        const map = mapRef.current.getMap();
        if (!map) return;
        const start = () => { mapMovingRef.current = true; onHoverIdRef.current(null); };
        const end   = () => { mapMovingRef.current = false; };
        map.on('movestart', start);
        map.on('zoomstart', start);
        map.on('moveend', end);
        map.on('zoomend', end);
        return () => {
            map.off('movestart', start);
            map.off('zoomstart', start);
            map.off('moveend', end);
            map.off('zoomend', end);
        };
    }, [isMapLoaded, mapRef]);

    // A district search fits the district; everything else keeps the city flyTo.
    //
    // `useMapViewport`'s `center` branch opens at a fixed zoom 12, which frames a city.
    // A **Sub-Area** search is a smaller question — "Alabang", not "Muntinlupa" — and at
    // zoom 12 on a wide monitor the district is a quarter of the screen with half of
    // Metro Manila around it, so the hotels the search is actually about arrive as one
    // cluster bubble nobody can read. Worse, the bbox already filters the markers at
    // zoom 11 and up, so the view is wide and the pins in it are cut back to the
    // district anyway: the emptiness is the filter working and looks like no results.
    useMapViewport({
        mapRef, isMapLoaded, properties: mappableProperties, center: defaultCenter,
        selectedId, disableFlyToSelected: true, skipInitialFit: !!districtBbox,
    });

    /**
     * The district, framed once per district, as soon as the map can be told to.
     *
     * Keyed on the bounds themselves rather than a boolean: a plain "have I fitted yet"
     * flag has to be reset when the district changes, and a reset effect runs on mount
     * too — immediately after the fit it is meant to undo.
     */
    const fittedBboxRef = useRef<string | null>(null);
    useEffect(() => {
        if (!districtBbox || !isMapLoaded) return;
        const key = districtBbox.join(',');
        if (fittedBboxRef.current === key) return;
        const map = mapRef.current;
        if (!map) return;
        fittedBboxRef.current = key;
        const [minLng, minLat, maxLng, maxLat] = districtBbox;
        map.fitBounds([[minLng, minLat], [maxLng, maxLat]], {
            // Padding keeps the edge pins off the card rail and the search bar; the
            // ceiling stops a one-street Sub-Area filling the screen with rooftops.
            padding: { top: 90, bottom: 180, left: 60, right: 60 },
            maxZoom: 15,
            duration: 800,
            pitch: 0,
            bearing: 0,
        });
    }, [districtBbox, isMapLoaded, mapRef]);


    // ── Imperative hotel pin markers ─────────────────────────────────────────
    // We bypass react-map-gl's Marker portal system (which silently fails to
    // paint pins after the map style finishes loading) and create raw
    // mapboxgl.Marker instances directly. createRoot renders React content
    // into each marker's DOM element so the pin visuals still come from React.
    type MarkerEntry = { marker: MapboxMarker; root: Root; el: HTMLDivElement; visible: boolean };
    const imperativeMarkersRef = React.useRef<Map<string, MarkerEntry>>(new Map());
    // mapbox-gl Marker class, loaded once on mount. Kept in state so the
    // marker effect re-fires if it ran before the dynamic import resolved.
    const [MapboxMarkerClass, setMapboxMarkerClass] = React.useState<typeof MapboxMarker | null>(null);

    React.useEffect(() => {
        import('mapbox-gl').then((mod) => {
            const Cls = mod.Marker ?? mod.default?.Marker ?? null;
            // Wrap in arrow so React doesn't treat the class as a setState updater
            setMapboxMarkerClass(() => Cls);
        }).catch(() => { /* ignore */ });
    }, []);

    // True while the map is panning or zooming — see the marker mouseenter below.
    const mapMovingRef = React.useRef(false);

    // Stable refs for callbacks — avoids recreating markers when parent re-renders
    const onSelectIdRef = React.useRef(onSelectId);
    const onHoverIdRef  = React.useRef(onHoverId);
    React.useEffect(() => { onSelectIdRef.current = onSelectId; }, [onSelectId]);
    React.useEffect(() => { onHoverIdRef.current  = onHoverId;  }, [onHoverId]);

    React.useEffect(() => {
        if (!isMapLoaded || !isMapIdle) return;
        const mapInstance = mapRef.current?.getMap?.();
        if (!mapInstance) return;

        const MapboxMarker = MapboxMarkerClass;
        if (!MapboxMarker) return;

        const renderPin = (root: Root, p: MappableProperty, isHov: boolean) => {
            const price = markerPrices[p.id] ?? 0;
            let priceLabel = '';
            try { priceLabel = price > 0 ? formatCurrency(price, targetCurrency) : ''; } catch { /* noop */ }
            root.render(
                // `pointerEvents: none` keeps clicks and hovers on the marker
                // element that owns the listeners. The pin's own colours come
                // from CSS variables, so nothing here depends on the theme.
                <div style={{ pointerEvents: 'none' }}>
                    <HotelPin
                        image={p.image ?? p.images?.[0]}
                        priceLabel={priceLabel}
                        active={isHov}
                    />
                </div>
            );
        };

        const renderCluster = (root: Root, count: number, minPrice: number) => {
            let priceLabel = '';
            try { priceLabel = minPrice > 0 ? formatCurrency(minPrice, targetCurrency) : ''; } catch { /* noop */ }
            root.render(
                <div style={{ pointerEvents: 'none' }}>
                    <ClusterPin count={count} priceLabel={priceLabel} labels={clusterLabels} />
                </div>
            );
        };

        // Markers are keyed by cluster id or property id in one namespace, so the
        // existing diff below removes a cluster when it breaks apart into its hotels
        // and vice versa, without either kind leaking across a zoom change.
        const currentIds = new Set(
            clusters.map(f => (isCluster(f) ? `cluster-${f.properties.cluster_id}` : f.properties.propertyId))
        );

        // Remove markers for hotels no longer in results.
        // Defer root.unmount() — calling it synchronously inside a useEffect body
        // during React's commit phase causes "unmount during render" errors in React 19.
        const staleRoots: Root[] = [];
        for (const [id, entry] of imperativeMarkersRef.current.entries()) {
            if (!currentIds.has(id)) {
                entry.marker.remove();
                staleRoots.push(entry.root);
                imperativeMarkersRef.current.delete(id);
            }
        }
        if (staleRoots.length) {
            const roots = staleRoots;
            setTimeout(() => roots.forEach(r => { try { r.unmount(); } catch { /* noop */ } }), 0);
        }

        // ── Clusters ──
        // Their own pass: a cluster has no property to select or hover, and clicking
        // one moves the camera instead.
        for (const feature of clusters) {
            if (!isCluster(feature)) continue;

            const { cluster_id, point_count, price } = feature.properties;
            const key = `cluster-${cluster_id}`;
            const [lng, lat] = feature.geometry.coordinates;
            const existing = imperativeMarkersRef.current.get(key);

            if (!existing) {
                const el = document.createElement('div');
                el.style.cursor = 'pointer';
                el.style.zIndex = '1';
                el.addEventListener('click', (e) => {
                    e.stopPropagation();
                    const expansionZoom = getExpansionZoom(cluster_id);

                    if (expansionZoom !== null) {
                        mapInstance.easeTo({ center: [lng, lat], zoom: expansionZoom, duration: 500 });
                        return;
                    }

                    // Every hotel here shares one coordinate, so zooming never
                    // separates them. v1 opens a carousel of the stack; app-v2 has no
                    // such component yet, so the cheapest is selected to open its
                    // popup — actionable rather than a dead end, but it does leave the
                    // rest of the stack unreachable until that carousel is ported.
                    const leaves = getLeaves(cluster_id);
                    const cheapest = leaves.reduce<MappableProperty | null>(
                        (best, l) => (!best || (markerPrices[l.id] ?? Infinity) < (markerPrices[best.id] ?? Infinity) ? l : best),
                        null,
                    );
                    if (cheapest) onSelectIdRef.current(cheapest.id);
                    else mapInstance.easeTo({ center: [lng, lat], zoom: mapInstance.getZoom() + 2, duration: 500 });
                });

                const root = createRoot(el);
                renderCluster(root, point_count, price);

                const marker = new MapboxMarker({ element: el, anchor: 'bottom' }).setLngLat([lng, lat]);
                marker.addTo(mapInstance);

                imperativeMarkersRef.current.set(key, { marker, root, el, visible: true });
            } else {
                existing.marker.setLngLat([lng, lat]);
                renderCluster(existing.root, point_count, price);
            }
        }

        // ── Lone hotels ──
        for (const feature of clusters) {
            if (isCluster(feature)) continue;
            const p = propertyById.get(feature.properties.propertyId);
            if (!p) continue;

            const isSelected = p.id === selectedId;
            const isHov     = p.id === hoveredId;
            const existing  = imperativeMarkersRef.current.get(p.id);

            if (!existing) {
                // Create new marker
                const el = document.createElement('div');
                el.style.cursor = 'pointer';
                el.style.zIndex = isHov ? '10' : '1';
                el.addEventListener('click', (e) => {
                    e.stopPropagation();
                    onSelectIdRef.current(p.id);
                });
                // Ignored while the map is moving: zooming and panning slide the
                // pins under a stationary cursor, and the resulting mouseenter
                // made pins pop to their hover size for no reason the user could
                // see. Real hovers land on a settled map.
                el.addEventListener('mouseenter', () => {
                    if (mapMovingRef.current) return;
                    onHoverIdRef.current(p.id);
                });
                el.addEventListener('mouseleave', () => onHoverIdRef.current(null));

                const root = createRoot(el);
                renderPin(root, p, isHov);

                // Bottom-anchored so the pin's tail sits on the coordinate —
                // matches MapMarker, which draws the selected pin.
                const marker = new MapboxMarker({ element: el, anchor: 'bottom' })
                    .setLngLat([p.coordinates.lng, p.coordinates.lat]);

                if (!isSelected) marker.addTo(mapInstance);

                imperativeMarkersRef.current.set(p.id, { marker, root, el, visible: !isSelected });
            } else {
                // Update visibility for selection changes
                if (isSelected && existing.visible) {
                    existing.marker.remove();
                    existing.visible = false;
                } else if (!isSelected && !existing.visible) {
                    existing.marker.addTo(mapInstance);
                    existing.visible = true;
                }
                // Update pin content for hover / price changes
                renderPin(existing.root, p, isHov);
                existing.el.style.zIndex = isHov ? '10' : '1';
            }
        }
    }, [isMapLoaded, isMapIdle, MapboxMarkerClass, clusters, propertyById, getExpansionZoom, getLeaves, selectedId, hoveredId, markerPrices, targetCurrency]); // eslint-disable-line react-hooks/exhaustive-deps

    // Cleanup all imperative markers on unmount
    React.useEffect(() => {
        const markersRef = imperativeMarkersRef;
        return () => {
            const roots: Root[] = [];
            for (const { marker, root } of markersRef.current.values()) {
                try { marker.remove(); } catch { /* noop */ }
                roots.push(root);
            }
            markersRef.current.clear();
            // Defer unmount — synchronously unmounting React roots inside a cleanup
            // that fires during React's own commit phase causes "unmount during render".
            setTimeout(() => roots.forEach(r => { try { r.unmount(); } catch { /* noop */ } }), 0);
        };
    }, []);
    // ─────────────────────────────────────────────────────────────────────────

    const selectedProperty = useMemo(
        () => mappableProperties.find(p => p.id === selectedId) ?? null,
        [mappableProperties, selectedId]
    );
    const selectedLat = selectedProperty?.coordinates.lat;
    const selectedLng = selectedProperty?.coordinates.lng;
    React.useEffect(() => {
        if (!isMapLoaded || selectedLat == null || selectedLng == null) return;
        // Close in on the selection, but never pull back: `max` of the current
        // zoom, so picking a hotel from an already-close view holds that view
        // instead of jumping out to a fixed level.
        const map = mapRef.current?.getMap?.();
        const zoom = Math.max(map?.getZoom?.() ?? SELECT_ZOOM, SELECT_ZOOM);

        // Long and gently eased: at 500ms the move outran tile loading, arriving
        // over blank canvas that only filled in afterwards. The slower glide gives
        // tiles time to arrive during the move, and the ease-out means the last
        // stretch — where the destination is on screen — is the slowest part.
        mapRef.current?.easeTo({
            center: [selectedLng, selectedLat],
            zoom,
            offset: isMobile ? [0, 0] : [0, 60],
            duration: 1100,
            easing: (t) => 1 - Math.pow(1 - t, 3),
            essential: true,
        });
    }, [selectedId, selectedLat, selectedLng, isMapLoaded, isMobile, mapRef]);

    const _propertyIndexMap = useMemo(() => {
        const map: Record<string, number> = {};
        mappableProperties.forEach((p, i) => { map[p.id] = i + 1; });
        return map;
    }, [mappableProperties]);

    const handleDragStart = useCallback(() => {
        setSelectedPoi(null);
        setActiveGemName(null);
        setSelectedNearbyPlace(null);
    }, []);

    // onStyleReady fires after style changes — re-signals isMapLoaded so pins
    // re-appear after the user switches map styles.
    const handleStyleReady = useCallback(() => {
        instanceHandleMapLoad();
    }, [instanceHandleMapLoad]);

    const handleMoveEnd = useCallback(() => {
        const map  = mapRef.current?.getMap?.();
        const zoom = map?.getZoom?.() ?? currentZoom;
        setCurrentZoom(zoom);
        updateViewBounds();
        onZoomChange?.(zoom);
        const c = map?.getCenter?.();
        if (c) onCameraChange?.({ lng: c.lng, lat: c.lat, zoom });
    }, [onZoomChange, onCameraChange, updateViewBounds]); // eslint-disable-line react-hooks/exhaustive-deps

    // `moveend` covers gestures; `idle` also covers the camera moves the code makes
    // itself — fitBounds to a district, flyTo a selection, useMapViewport. Without
    // it the marker set can end up filtered against a viewport the map has left.
    React.useEffect(() => {
        const map = mapRef.current?.getMap?.();
        if (!isMapLoaded || !map) return;
        const onIdle = () => updateViewBounds();
        map.on('idle', onIdle);
        updateViewBounds();
        return () => { map.off('idle', onIdle); };
    }, [isMapLoaded, updateViewBounds]); // eslint-disable-line react-hooks/exhaustive-deps

    const hoveredProperty = useMemo(
        () => mappableProperties.find((p: MappableProperty) => p.id === hoveredId) ?? null,
        [mappableProperties, hoveredId]
    );
    const previewProperty = useMemo(() => hoveredProperty || selectedProperty, [hoveredProperty, selectedProperty]);
    const activePoi = useMemo(() => hoveredPoi || selectedPoi, [hoveredPoi, selectedPoi]);

    const poiDistance = useMemo(
        () => previewProperty && activePoi
            ? calculateDistance(previewProperty.coordinates, activePoi.coordinates)
            : null,
        [previewProperty, activePoi]
    );

    // ── Nearby places ────────────────────────────────────────────────────────
    // Radius is fixed since the panel that carried the control was removed.
    const nearbyRadius = 1000;
    const [activeGemName, setActiveGemName] = React.useState<string | null>(null);
    const [selectedNearbyPlace, setSelectedNearbyPlace] = React.useState<NearbyPlace | null>(null);

    const [gemsEnabled, setGemsEnabled] = React.useState(false);
    const gemsTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
    React.useEffect(() => {
        if (gemsTimerRef.current) clearTimeout(gemsTimerRef.current);
        if (!selectedProperty) { setGemsEnabled(false); return; }
        gemsTimerRef.current = setTimeout(() => setGemsEnabled(true), 900);
        return () => { if (gemsTimerRef.current) clearTimeout(gemsTimerRef.current); };
    }, [selectedProperty?.id]); // eslint-disable-line react-hooks/exhaustive-deps

    // Three categories, three calls: the endpoint takes one category per
    // request, and the hook count has to stay fixed across renders.
    //
    // Not asked at all while the toolbar has nearby places off — which is the
    // default — since these feed nothing but the place markers: every hotel
    // picked would otherwise cost three lookups for discs nobody sees.
    const gemCoords = (isMapLoaded && selectedProperty && gemsEnabled && showPois)
        ? { lat: selectedProperty.coordinates.lat, lng: selectedProperty.coordinates.lng }
        : undefined;

    const { gems: cafeGems,    loading: cafeLoading }    = useNearbyGems({ coordinates: gemCoords, category: 'cafe',    radiusMeters: nearbyRadius, details: 'stubs' });
    const { gems: medicalGems, loading: medicalLoading } = useNearbyGems({ coordinates: gemCoords, category: 'medical', radiusMeters: nearbyRadius, details: 'stubs' });
    const { gems: transitGems, loading: transitLoading } = useNearbyGems({ coordinates: gemCoords, category: 'transit', radiusMeters: nearbyRadius, details: 'stubs' });

    const _isFetchingGems = cafeLoading || medicalLoading || transitLoading;

    // Google and the Mapbox fallback can each return the same place, so merge on id.
    const nearbyGems = useMemo(() => {
        const byId = new Map<string, typeof cafeGems[number]>();
        for (const gem of [...cafeGems, ...medicalGems, ...transitGems]) {
            if (!byId.has(gem.id)) byId.set(gem.id, gem);
        }
        return Array.from(byId.values());
    }, [cafeGems, medicalGems, transitGems]);

    const filteredGems = useMemo(
        () => (selectedProperty ? nearbyGems : []),
        [nearbyGems, selectedProperty],
    );

    const nearbyPlaceMarkers = useMemo<NearbyPlace[]>(() =>
        filteredGems.map((gem) => ({
            name:             gem.name,
            category:         gem.category,
            lat:              gem.coordinates.lat,
            lng:              gem.coordinates.lng,
            rating:           gem.rating ?? undefined,
            userRatingsTotal: gem.userRatingsTotal ?? undefined,
            placeId:          gem.placeId,
            vicinity:         gem.vicinity ?? undefined,
        })),
        [filteredGems]
    );

    /**
     * The places actually drawn, which is not the places we have.
     *
     * Three `useNearbyGems` hooks feed this — one per category — and each of
     * them blanks its own list to `[]` before it refetches, lands at its own
     * moment, and then prunes low-rated entries in the background. Mirroring
     * that straight onto the map renders every intermediate state: markers
     * arrive, a slice of them unmounts when one category resets, and the same
     * discs mount and pop a second time when it comes back.
     *
     * So what is drawn is a batch of its own, with two rules. It is rebuilt
     * from scratch only when the selected hotel changes — a different hotel
     * genuinely invalidates it. For as long as one hotel stays selected it only
     * ever *gains* places: an upstream list going empty is an artefact of
     * refetching, not news that a café closed, and unmounting on it is what
     * made the batch pop in twice.
     */
    const selectedKey  = selectedProperty?.id ?? null;
    /**
     * Nothing to draw: either no hotel is selected, or the toolbar's POI toggle
     * is off. The two are the same state as far as the markers are concerned —
     * both play the exit and both rebuild from scratch on the way back — so they
     * fold into one flag rather than being tracked apart.
     */
    const poisLeaving  = !selectedKey || !showPois;
    const [drawnPlaces, setDrawnPlaces] = React.useState<DrawnPlace[]>([]);
    /** Which hotel `drawnPlaces` was built for, so a change can reset it. */
    const drawnForRef = React.useRef<string | null>(null);

    React.useEffect(() => {
        // Hidden: hold the batch for the length of the exit — an unmounted
        // element cannot animate — then let it go.
        if (poisLeaving) {
            drawnForRef.current = null;
            const t = setTimeout(() => setDrawnPlaces([]), POI_EXIT_MS);
            return () => clearTimeout(t);
        }

        // A different hotel. The old batch describes somewhere else, so it goes
        // at once rather than merging into the new one.
        if (drawnForRef.current !== selectedKey) {
            drawnForRef.current = selectedKey;
            setDrawnPlaces(withPopOrder([], nearbyPlaceMarkers));
            return;
        }

        setDrawnPlaces(prev => withPopOrder(prev, nearbyPlaceMarkers));
    }, [poisLeaving, selectedKey, nearbyPlaceMarkers]);

    /** Blackish over the day basemap, its inverse over the night one. */
    const radiusInk = RADIUS_INK[theme];

    // The radius is the POI layer's own measurement, so it goes with them.
    const radiusCircleGeoJSON = useMemo(() => {
        if (!selectedProperty || !showPois) return null;
        return createCircleGeoJSON(
            [selectedProperty.coordinates.lng, selectedProperty.coordinates.lat],
            nearbyRadius,
        );
    }, [selectedProperty, nearbyRadius, showPois]);

    const nearbyPlaceDistanceKm = useMemo(() => {
        if (!selectedNearbyPlace || !selectedProperty) return null;
        return haversineKm(
            selectedProperty.coordinates.lat, selectedProperty.coordinates.lng,
            selectedNearbyPlace.lat, selectedNearbyPlace.lng,
        );
    }, [selectedNearbyPlace, selectedProperty]);

    const handleGemClick = useCallback((gem: NearbyGem) => {
        const name = gem.name;
        // `NearbyGem` carries `coordinates`, never a GeoJSON `geometry`; the
        // fallback these two used to have was unreachable.
        const { lng, lat } = gem.coordinates;
        if (activeGemName === name) {
            setActiveGemName(null);
            setSelectedNearbyPlace(null);
            return;
        }
        setActiveGemName(name);
        setSelectedNearbyPlace({
            name, category: gem.category || 'place', lat, lng,
            rating: gem.rating ?? undefined, userRatingsTotal: gem.userRatingsTotal ?? undefined,
            placeId: gem.placeId, vicinity: gem.vicinity ?? undefined,
        });
        mapRef.current?.flyTo({ center: [lng, lat], zoom: 16, pitch: 30, duration: 600 });
    }, [activeGemName, mapRef]);

    React.useEffect(() => {
        if (!selectedId) {
            setActiveGemName(null);
            setSelectedNearbyPlace(null);
        }
    }, [selectedId]);

    // GPS route for clicked POI
    React.useEffect(() => {
        if (!previewProperty || !selectedPoi) {
            setRouteGeometry(null);
            setCarDuration(null);
            setWalkDuration(null);
            return;
        }

        const controller = new AbortController();
        const timer = setTimeout(async () => {
            try {
                const base = `https://api.mapbox.com/directions/v5/mapbox`;
                const coords = `${previewProperty.coordinates.lng},${previewProperty.coordinates.lat};${selectedPoi.coordinates.lng},${selectedPoi.coordinates.lat}`;
                const token = `access_token=${env.NEXT_PUBLIC_MAPBOX_TOKEN}`;
                const signal = controller.signal;

                const [drivingJson, walkingJson] = await Promise.all([
                    fetch(`${base}/driving/${coords}?geometries=geojson&overview=full&${token}`, { signal }).then(r => r.json()),
                    fetch(`${base}/walking/${coords}?overview=full&${token}`, { signal }).then(r => r.json()),
                ]);

                if (drivingJson.code === 'Ok' && drivingJson.routes?.length) {
                    const route = drivingJson.routes[0];
                    setRouteGeometry(route.geometry);
                    setCarDuration(`${Math.max(1, Math.round(route.duration / 60))} min`);
                }
                if (walkingJson.code === 'Ok' && walkingJson.routes?.length) {
                    const route = walkingJson.routes[0];
                    setWalkDuration(`${Math.max(1, Math.round(route.duration / 60))} min`);
                }
            } catch (err) {
                if (!isAbortError(err)) console.error('Directions error:', err);
            }
        }, 400);

        return () => { clearTimeout(timer); controller.abort(); };
    }, [previewProperty, selectedPoi]);

    const poiRouteData = useMemo(() => routeGeometry ? ({
        type: 'Feature' as const,
        properties: {},
        geometry: routeGeometry
    }) : null, [routeGeometry]);

    const {
        mapType, setMapType, showDetailsPanel, setShowDetailsPanel,
        showLabels, setShowLabels, mapDetails, handleDetailToggle,
        terrainEnabled, mapStyleUrl, standardConfig,
    } = useMapDetails('default');

    /**
     * Light and dark come from Standard's `lightPreset`, not from swapping
     * style URLs.
     *
     * That is the whole point of using Standard here: a preset change is a
     * config write the running style applies in place, where a URL change tears
     * the style down, refetches it, and hides every pin until the map goes idle
     * again — which is what made the theme toggle stutter.
     *
     * Buildings and road labels are on: the flat `dark-v11`/`light-v11` basemaps
     * gave streets and structures almost no presence at city zooms.
     */
    const searchStandardConfig = React.useMemo(() => ({
        ...standardConfig,
        lightPreset: (theme === 'dark' ? 'night' : 'day') as 'night' | 'day',
        show3dObjects: true,
        show3dBuildings: true,
        show3dLandmarks: true,
        show3dFacades: false,
        show3dTrees: false,
        showRoadLabels: true,
        showPlaceLabels: true,
        // Our own POI discs cover this ground; Mapbox's labels would double up.
        showPointOfInterestLabels: false,
    }), [standardConfig, theme]);

    /**
     * Standard for the default view. Satellite and the 3D type keep their own
     * style URLs.
     */
    const themedMapStyle = React.useMemo(
        () => (mapType === 'default' ? 'standard' : mapStyleUrl),
        [mapType, mapStyleUrl]
    );

    const prevMapStyleRef = React.useRef<string | undefined>();
    React.useEffect(() => {
        if (prevMapStyleRef.current !== undefined && prevMapStyleRef.current !== themedMapStyle) {
            handleMapStyleChange();
        }
        prevMapStyleRef.current = themedMapStyle;
    }, [themedMapStyle, handleMapStyleChange]);

    /**
     * Where the search is about: the map opens on it, and the loading pin stands
     * on it. Always prefer the explicit search coordinates from the URL (lat/lng
     * from autocomplete). The bbox center can land in the sea for coastal cities.
     */
    const searchCenter = useMemo(() => {
        if (defaultCenter) return { lng: defaultCenter.lng, lat: defaultCenter.lat };
        if (districtBbox) return { lng: (districtBbox[0] + districtBbox[2]) / 2, lat: (districtBbox[1] + districtBbox[3]) / 2 };
        return null;
    }, [defaultCenter?.lat, defaultCenter?.lng, districtBbox]); // eslint-disable-line react-hooks/exhaustive-deps

    const initialViewState = useMemo(() => ({
        longitude: searchCenter?.lng ?? 139.6917,
        latitude:  searchCenter?.lat ?? 35.6895,
        zoom: defaultZoom ?? 12, pitch: 0, bearing: 0,
    }), [searchCenter, defaultZoom]);

    // ── Loading pin ──────────────────────────────────────────────────────────
    // One pin at the centre of the search while its hotels are still coming in;
    // see LoadingPin. A search with no centre of its own stands it wherever the
    // map is looking when it is first shown.
    const [revealCenter, setRevealCenter] = React.useState<{ lng: number; lat: number } | null>(null);
    React.useEffect(() => {
        if (!isMapRevealed) return;
        const c = mapRef.current?.getMap?.()?.getCenter?.();
        if (c) setRevealCenter({ lng: c.lng, lat: c.lat });
    }, [isMapRevealed, mapRef]);
    const loadingPinAt = searchCenter ?? revealCenter;

    /**
     * Wanted while the search runs and the map can be seen. It steps aside while
     * a hotel is picked from the rail: the map then centres on that hotel, and
     * the pin would stand on top of its popup.
     */
    const wantLoadingPin = !!isSearching && isMapRevealed && !selectedId && !!loadingPinAt;
    // Held mounted for the length of its exit once it is no longer wanted: an
    // unmounted element cannot animate.
    const [loadingPinMounted, setLoadingPinMounted] = React.useState(false);
    React.useEffect(() => {
        if (wantLoadingPin) { setLoadingPinMounted(true); return; }
        const t = setTimeout(() => setLoadingPinMounted(false), LOADING_PIN_EXIT_MS);
        return () => clearTimeout(t);
    }, [wantLoadingPin]);

    // The cover comes out of the DOM once its fade has run, taking its spinner
    // with it. With reduced motion there is no fade and so no transitionend;
    // the cover then just stays, invisible and pointer-transparent.
    const [coverGone, setCoverGone] = React.useState(false);

    return (
        <div className="relative h-full w-full">
            <MapContainer
                attribution={attribution}
                mapRef={mapRef}
                mapStyle={themedMapStyle}
                standardConfig={themedMapStyle === 'standard' ? searchStandardConfig : undefined}
                enable3DTerrain={terrainEnabled}
                antialias={!isMobile}
                maxPitch={85}
                initialViewState={initialViewState}
                onLoad={handleMapLoad}
                onStyleReady={handleStyleReady}
                onClick={handleMapClick}
                onMouseMove={onMouseMove}
                onDragStart={handleDragStart}
                onMoveEnd={handleMoveEnd}
                hideLayersButton={true}
                topViewOnly={true}
            >
                <>
                        {/* Hotel pins rendered imperatively via mapboxgl.Marker — see useEffect above.
                            None while the search runs: one loading pin stands at the centre
                            instead, and the page shows a searching pill. */}
                        {loadingPinMounted && loadingPinAt && (
                            <LoadingPin
                                longitude={loadingPinAt.lng}
                                latitude={loadingPinAt.lat}
                                leaving={!wantLoadingPin}
                            />
                        )}

                        {radiusCircleGeoJSON && (
                            <Source id="nearby-radius" type="geojson" data={radiusCircleGeoJSON}>
                                <Layer id="nearby-radius-fill" type="fill"
                                    paint={{ 'fill-color': radiusInk, 'fill-opacity': 0.07 }} />
                                <Layer id="nearby-radius-outline" type="line"
                                    paint={{ 'line-color': radiusInk, 'line-width': 1.5, 'line-opacity': 0.34, 'line-dasharray': [3, 2] }} />
                            </Source>
                        )}

                        {drawnPlaces.map((place) => (
                            <NearbyPlaceMarker
                                // The same key the batch dedupes on, so the two
                                // can never disagree about what one place is.
                                key={placeKey(place)}
                                place={place}
                                index={place.popIndex}
                                leaving={poisLeaving}
                                isSelected={activeGemName === place.name}
                                onClick={(p) => {
                                    const gem = filteredGems.find(g => g.name === p.name);
                                    if (gem) handleGemClick(gem);
                                }}
                            />
                        ))}

                        {poiRouteData && (
                            // `lineMetrics` is what lets the line carry a gradient: it gives
                            // Mapbox each point's progress along the route to colour by.
                            <Source id="poi-route-source" type="geojson" data={poiRouteData} lineMetrics>
                                <Layer id="poi-route-layer" type="line"
                                    paint={{
                                        'line-gradient': ['interpolate', ['linear'], ['line-progress'], 0, routeStops.from, 1, routeStops.to],
                                        'line-width': 3, 'line-opacity': 1,
                                    }} />
                            </Source>
                        )}

                        {(selectedPoi || (hoveredPoi && !selectedPoi)) && (
                            <PoiPopup
                                poi={hoveredPoi || selectedPoi!}
                                distance={poiDistance ? `${poiDistance} km` : undefined}
                                carDuration={selectedPoi ? carDuration : null}
                                walkDuration={selectedPoi ? walkDuration : null}
                                onClose={() => setSelectedPoi(null)}
                            />
                        )}
                </>

                <SelectedPropertyPopup
                    selectedProperty={selectedProperty}
                    onClose={() => {
                        onSelectId(null);
                        setSelectedPoi(null);
                        setActiveGemName(null);
                        setSelectedNearbyPlace(null);
                    }}
                    onViewDetails={onViewDetails}
                    onSelect={(id) => onSelectId(id)}
                    isMobile={isMobile}
                />

                {selectedNearbyPlace && (
                    <NearbyPlacePopup
                        place={selectedNearbyPlace}
                        distanceKm={nearbyPlaceDistanceKm}
                        onClose={() => {
                            setSelectedNearbyPlace(null);
                            setActiveGemName(null);
                        }}
                    />
                )}
            </MapContainer>

            {/* The map loads under this and fades in whole once its first frame
                is finished (see `useMapReveal`), rather than filling in tile by
                tile in front of the user. It is the ground the search page's
                "Finding Stays" screen sits on, so the hand-off from that screen
                to the cover is invisible. It takes pointer events while it shows, since a drag
                under it would move the camera and push the reveal back.

                z-15: over the hotel pins (1, or 10 when hovered), which can mount
                under it and arrive with the map, and under the page's own chrome
                (20 and up), which must stay usable while the map loads. */}
            {!coverGone && (
                <div
                    aria-hidden={isMapRevealed || undefined}
                    className="absolute inset-0 z-[15] transition-opacity duration-500 ease-out motion-reduce:transition-none"
                    style={{
                        background: brandTheme(theme).surface,
                        opacity: isMapRevealed ? 0 : 1,
                        pointerEvents: isMapRevealed ? 'none' : 'auto',
                    }}
                    onTransitionEnd={(e) => {
                        if (e.target === e.currentTarget && isMapRevealed) setCoverGone(true);
                    }}
                >
                    {/* A plain blue spinner while the map draws.

                        Stands just above the centre line rather than on it: the
                        phone's "Searching for stays" pill hangs just below the
                        centre, and the loading pin that follows stands above it
                        too, so the two loaders occupy the same spot in turn.

                        Fades in after a beat, so a map that is ready almost at once
                        does not flash a spinner on its way in. */}
                    <div
                        role="status"
                        aria-label={tSearch('v2.mapLoading')}
                        className="map-loader-in absolute bottom-1/2 left-1/2 -translate-x-1/2 pb-2"
                    >
                        <span
                            aria-hidden="true"
                            className="block animate-spin rounded-full motion-reduce:animate-none"
                            style={{
                                width: 32,
                                height: 32,
                                border: '3px solid rgba(var(--brand-primary-rgb,59,130,246),0.2)',
                                borderTopColor: BRAND.primary,
                                animationDuration: '0.8s',
                            }}
                        />
                    </div>
                </div>
            )}

            {/* Map Search Overlay */}
            <MapSearchOverlay
                className={searchOverlayClassName || 'absolute top-4 left-1/2 -translate-x-1/2 z-20 w-[60%] sm:w-[320px] md:w-[400px]'}
                onSelect={(r) => {
                    mapRef.current?.flyTo({ center: [r.lng, r.lat], zoom: 15, pitch: 45, bearing: -10, duration: 1200 });
                    const params = new URLSearchParams(window.location.search);
                    params.set('destination', r.name);
                    params.delete('hotelId');
                    params.set('lat', r.lat.toString());
                    params.set('lng', r.lng.toString());
                    router.push(`/search?${params.toString()}`);
                }}
            />

            {/* Map Details Panel — no longer reachable from this map: the Layers
                button that opened it collided with the page's back button. */}
            <MapDetailsPanel
                isOpen={showDetailsPanel}
                onClose={() => setShowDetailsPanel(false)}
                mapType={mapType}
                onMapTypeChange={setMapType}
                details={mapDetails}
                onDetailToggle={handleDetailToggle}
                showLabels={showLabels}
                onLabelsToggle={() => setShowLabels((prev) => !prev)}
            />
        </div>
    );
});


// `React.memo` returns an anonymous object, so React DevTools and the
// react/display-name rule both need the name spelled out.
SearchMapContainer.displayName = 'SearchMapContainer';
