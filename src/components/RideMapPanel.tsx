import { useEffect, useRef, useState } from 'react';
import {
  AdvancedMarker,
  Map as GoogleMap,
  Pin,
  useApiIsLoaded,
  useApiLoadingStatus,
  APILoadingStatus,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { Compass, Info, MapPin, Navigation } from 'lucide-react';
import type { TranslationStrings } from '../i18n';
import type { AppLanguage, LocationPoint } from '../types';
import { NepalPlaceSearch } from './NepalPlaceSearch';

interface RideMapPanelProps {
  t: TranslationStrings;
  lang: AppLanguage;
  pickup: LocationPoint | null;
  destination: LocationPoint | null;
  livePosition?: { lat: number; lng: number } | null;
  pinTarget?: 'pickup' | 'destination';
  onPinTargetChange?: (target: 'pickup' | 'destination') => void;
  onMapPick?: (lat: number, lng: number, target: 'pickup' | 'destination') => void;
  onPlacePicked?: (point: LocationPoint, target: 'pickup' | 'destination') => void;
  onClearTarget?: (target: 'pickup' | 'destination') => void;
  onRouteMetricsChange?: (summary: { distanceKm: number; durationMin: number } | null) => void;
  interactive?: boolean;
}

interface PolylineHandle {
  setMap: (map: unknown) => void;
  getMap: () => unknown;
  setOptions: (opts: {
    strokeColor: string;
    strokeOpacity: number;
    strokeWeight: number;
  }) => void;
}

interface RouteResult {
  createPolylines: () => PolylineHandle[];
  viewport?: unknown;
  distanceMeters?: number;
  durationMillis?: number;
}

interface RoutesLibraryApi {
  Route: {
    computeRoutes: (req: {
      origin: { lat: number; lng: number };
      destination: { lat: number; lng: number };
      travelMode: string;
      fields: string[];
    }) => Promise<{ routes?: RouteResult[] }>;
  };
}

type ComputeRoutesPromise = Promise<{ routes?: RouteResult[] }>;

function RouteOverlay({
  pickup,
  destination,
  onRouteSummary,
}: {
  pickup: LocationPoint;
  destination: LocationPoint;
  onRouteSummary: (summary: { distanceKm: number; durationMin: number } | null) => void;
}) {
  const map = useMap() as (ReturnType<typeof useMap> & { fitBounds?: (b: unknown) => void }) | null;
  const routesLib = useMapsLibrary('routes') as RoutesLibraryApi | null;
  const polylinesRef = useRef<PolylineHandle[]>([]);
  const lastFetchedKeyRef = useRef<string | null>(null);
  const inFlightRef = useRef<{
    key: string;
    promise: ComputeRoutesPromise;
  } | null>(null);
  const onRouteSummaryRef = useRef(onRouteSummary);
  onRouteSummaryRef.current = onRouteSummary;

  const oLat = pickup.lat;
  const oLng = pickup.lng;
  const dLat = destination.lat;
  const dLng = destination.lng;

  useEffect(() => {
    if (!routesLib || !map) {
      polylinesRef.current.forEach((p) => p.setMap(null));
      return;
    }

    const requestKey = `${oLat},${oLng}->${dLat},${dLng}:DRIVE`;
    if (lastFetchedKeyRef.current === requestKey) {
      polylinesRef.current.forEach((p) => {
        if (p.getMap() !== map) p.setMap(map);
      });
      return;
    }

    let cancelled = false;
    let activePromise: ComputeRoutesPromise;

    if (inFlightRef.current?.key === requestKey) {
      activePromise = inFlightRef.current.promise;
    } else {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      lastFetchedKeyRef.current = null;
      onRouteSummaryRef.current(null);

      const request = {
        origin: { lat: oLat, lng: oLng },
        destination: { lat: dLat, lng: dLng },
        travelMode: 'DRIVING',
        fields: ['path', 'distanceMeters', 'durationMillis', 'viewport'],
      };

      activePromise = routesLib.Route.computeRoutes(request);
      inFlightRef.current = { key: requestKey, promise: activePromise };
    }

    activePromise
      .then(({ routes }) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;
        if (!routes || routes.length === 0) {
          onRouteSummaryRef.current(null);
          return;
        }
        const route = routes[0];
        const newPolylines = route.createPolylines();
        newPolylines.forEach((polyline: PolylineHandle) => {
          polyline.setOptions({
            strokeColor: '#DC143C',
            strokeOpacity: 0.9,
            strokeWeight: 5,
          });
          polyline.setMap(map);
        });
        polylinesRef.current = newPolylines;

        if (route.viewport && map.fitBounds) {
          map.fitBounds(route.viewport);
        }

        const meters = route.distanceMeters ?? 0;
        const millis = route.durationMillis ?? 0;
        if (meters > 0) {
          onRouteSummaryRef.current({
            distanceKm: Number((meters / 1000).toFixed(1)),
            durationMin: Math.max(1, Math.round(millis / 60000)),
          });
        }
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;
        const errMsg = err instanceof Error ? err.message : String(err ?? '');
        if (
          errMsg.includes('RESOURCE_EXHAUSTED') ||
          errMsg.includes('OVER_QUERY_LIMIT') ||
          errMsg.includes('429') ||
          errMsg.toLowerCase().includes('quota')
        ) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        onRouteSummaryRef.current(null);
      });

    return () => {
      cancelled = true;
    };
  }, [routesLib, map, oLat, oLng, dLat, dLng]);

  useEffect(() => {
    return () => {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };
  }, []);

  return null;
}

function MapViewportSync({
  pickup,
  destination,
}: {
  pickup: LocationPoint | null;
  destination: LocationPoint | null;
}) {
  const map = useMap() as
    | (ReturnType<typeof useMap> & {
        panTo?: (pos: { lat: number; lng: number }) => void;
        setZoom?: (zoom: number) => void;
      })
    | null;

  const pLat = pickup?.lat ?? null;
  const pLng = pickup?.lng ?? null;
  const dLat = destination?.lat ?? null;
  const dLng = destination?.lng ?? null;

  useEffect(() => {
    if (!map) return;
    if (pLat !== null && pLng !== null && dLat === null && dLng === null) {
      map.panTo?.({ lat: pLat, lng: pLng });
      map.setZoom?.(14);
    } else if (dLat !== null && dLng !== null && pLat === null && pLng === null) {
      map.panTo?.({ lat: dLat, lng: dLng });
      map.setZoom?.(14);
    }
  }, [map, pLat, pLng, dLat, dLng]);

  return null;
}

function MapsInnerCanvas({
  pickup,
  destination,
  livePosition,
  pinTarget,
  onMapPick,
  interactive,
  onRouteSummary,
}: {
  pickup: LocationPoint | null;
  destination: LocationPoint | null;
  livePosition?: { lat: number; lng: number } | null;
  pinTarget: 'pickup' | 'destination';
  onMapPick?: (lat: number, lng: number, target: 'pickup' | 'destination') => void;
  interactive: boolean;
  onRouteSummary: (summary: { distanceKm: number; durationMin: number } | null) => void;
}) {
  const isLoaded = useApiIsLoaded();
  const status = useApiLoadingStatus();

  useEffect(() => {
    if (status === APILoadingStatus.AUTH_FAILURE) {
      window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
    }
  }, [status]);

  if (
    status === APILoadingStatus.FAILED ||
    status === APILoadingStatus.AUTH_FAILURE
  ) {
    return (
      <div className="h-[340px] lg:h-[520px] rounded-2xl border border-rose-200 bg-rose-50 p-6 flex flex-col items-center justify-center text-center">
        <Info className="w-6 h-6 text-rose-700 mb-2" />
        <p className="text-sm font-bold text-slate-900 mb-1">
          Google Maps could not authenticate
        </p>
        <p className="text-xs text-slate-600 max-w-sm">
          Verify your VITE_GOOGLE_MAPS_API_KEY and Maps JavaScript / Routes API permissions in Google Cloud Console. Your GPS &amp; coordinate form remains active.
        </p>
      </div>
    );
  }

  if (!isLoaded) {
    return (
      <div className="h-[340px] lg:h-[520px] rounded-2xl border border-slate-200 bg-slate-100 flex items-center justify-center text-xs text-slate-600">
        Loading Google Maps...
      </div>
    );
  }

  const center = pickup
    ? { lat: pickup.lat, lng: pickup.lng }
    : destination
    ? { lat: destination.lat, lng: destination.lng }
    : { lat: 27.7172, lng: 85.324 }; // Default viewport center: Kathmandu

  return (
    <div className="h-[340px] lg:h-[520px] w-full rounded-2xl overflow-hidden border border-slate-200">
      <GoogleMap
        mapId="DEMO_MAP_ID"
        defaultCenter={center}
        defaultZoom={13}
        gestureHandling="greedy"
        disableDefaultUI={false}
        internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
        style={{ width: '100%', height: '100%' }}
        onClick={(ev) => {
          if (!interactive || !onMapPick || !ev.detail.latLng) return;
          onMapPick(ev.detail.latLng.lat, ev.detail.latLng.lng, pinTarget);
        }}
      >
        {livePosition && (
          <AdvancedMarker position={livePosition} title="Your Live GPS">
            <div className="w-4 h-4 rounded-full bg-blue-600 border-2 border-white shadow-md" />
          </AdvancedMarker>
        )}

        {pickup && (
          <AdvancedMarker
            position={{ lat: pickup.lat, lng: pickup.lng }}
            title={pickup.address || 'Pickup'}
          >
            <Pin background="#0F172A" borderColor="#FFFFFF" glyphColor="#FFFFFF" />
          </AdvancedMarker>
        )}

        {destination && (
          <AdvancedMarker
            position={{ lat: destination.lat, lng: destination.lng }}
            title={destination.address || 'Destination'}
          >
            <Pin background="#DC143C" borderColor="#FFFFFF" glyphColor="#FFFFFF" />
          </AdvancedMarker>
        )}

        <MapViewportSync pickup={pickup} destination={destination} />

        {pickup && destination && (
          <RouteOverlay
            pickup={pickup}
            destination={destination}
            onRouteSummary={onRouteSummary}
          />
        )}
      </GoogleMap>
    </div>
  );
}

export function haversineDistanceKm(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number }
): number {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const x =
    sinDLat * sinDLat +
    Math.cos((a.lat * Math.PI) / 180) *
      Math.cos((b.lat * Math.PI) / 180) *
      sinDLng * sinDLng;
  return Number((2 * R * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x))).toFixed(1));
}

export function RideMapPanel({
  t,
  lang,
  pickup,
  destination,
  livePosition,
  pinTarget = 'pickup',
  onPinTargetChange,
  onMapPick,
  onPlacePicked,
  onClearTarget,
  onRouteMetricsChange,
  interactive = true,
}: RideMapPanelProps) {
  const mapsApiKey = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined)?.trim() || '';
  const [mapSearchText, setMapSearchText] = useState('');
  const [routeSummary, setRouteSummary] = useState<{
    distanceKm: number;
    durationMin: number;
  } | null>(null);
  const onRouteMetricsChangeRef = useRef(onRouteMetricsChange);
  onRouteMetricsChangeRef.current = onRouteMetricsChange;

  useEffect(() => {
    setMapSearchText(
      pinTarget === 'pickup'
        ? pickup?.address ?? ''
        : destination?.address ?? ''
    );
  }, [pinTarget, pickup?.address, destination?.address]);

  const handleRouteSummary = (
    summary: { distanceKm: number; durationMin: number } | null
  ) => {
    setRouteSummary(summary);
    onRouteMetricsChangeRef.current?.(summary);
  };

  useEffect(() => {
    if (!pickup || !destination) {
      setRouteSummary(null);
      onRouteMetricsChangeRef.current?.(null);
    }
  }, [pickup?.lat, pickup?.lng, destination?.lat, destination?.lng, pickup, destination]);

  const straightLineKm =
    pickup && destination ? haversineDistanceKm(pickup, destination) : null;

  if (!mapsApiKey) {
    // Compliant fallback when map provider key is not configured (no fake live map!)
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5 h-full flex flex-col justify-between">
        <div className="space-y-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-800 flex items-center justify-center shrink-0">
              <Compass className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">
                {t.mapFallbackTitle}
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed mt-1">
                {t.mapFallbackDesc}
              </p>
            </div>
          </div>

          <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-3">
            <div className="flex items-start gap-2.5">
              <MapPin className="w-4 h-4 text-slate-900 mt-0.5 shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-slate-700">Pickup Coordinates</p>
                {pickup ? (
                  <p className="text-xs font-mono tabular-nums text-slate-900 mt-0.5 truncate">
                    {pickup.address || 'Pinned location'} · {pickup.lat.toFixed(5)},{' '}
                    {pickup.lng.toFixed(5)}
                  </p>
                ) : (
                  <p className="text-xs text-slate-500 mt-0.5">
                    Tap &ldquo;Use Current GPS&rdquo; or enter pickup coordinates in the form.
                  </p>
                )}
              </div>
            </div>

            <div className="h-px bg-slate-200" />

            <div className="flex items-start gap-2.5">
              <Navigation className="w-4 h-4 text-rose-600 mt-0.5 shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-slate-700">
                  Destination Coordinates
                </p>
                {destination ? (
                  <p className="text-xs font-mono tabular-nums text-slate-900 mt-0.5 truncate">
                    {destination.address || 'Destination'} · {destination.lat.toFixed(5)},{' '}
                    {destination.lng.toFixed(5)}
                  </p>
                ) : (
                  <p className="text-xs text-slate-500 mt-0.5">
                    Select a landmark, recent destination, or enter coordinates.
                  </p>
                )}
              </div>
            </div>
          </div>

          {straightLineKm !== null && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 flex items-center justify-between text-xs">
              <span className="font-semibold text-rose-900">
                Estimated Direct Distance
              </span>
              <span className="font-mono font-bold tabular-nums text-rose-800">
                {straightLineKm} km
              </span>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600 space-y-1.5">
          <p className="font-semibold text-slate-800">Enable Live Google Maps View</p>
          <p className="leading-relaxed">
            Set <code className="font-mono text-slate-900">VITE_GOOGLE_MAPS_API_KEY</code> in AI Studio Secrets or enable Google Maps Platform to render interactive pin dropping and Routes API polylines.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
      {interactive && onPinTargetChange && (
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
              <button
                type="button"
                onClick={() => onPinTargetChange('pickup')}
                className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  pinTarget === 'pickup'
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Source (Pickup)
              </button>
              <button
                type="button"
                onClick={() => onPinTargetChange('destination')}
                className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  pinTarget === 'destination'
                    ? 'bg-rose-600 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Destination
              </button>
            </div>

            {(routeSummary || straightLineKm !== null) && (
              <div className="text-xs font-mono tabular-nums text-slate-700">
                {routeSummary ? (
                  <span>
                    {routeSummary.distanceKm} km · ~{routeSummary.durationMin} min
                  </span>
                ) : (
                  <span>{straightLineKm} km direct</span>
                )}
              </div>
            )}
          </div>

          {onPlacePicked && (
            <NepalPlaceSearch
              id="map-panel-place-search"
              lang={lang}
              value={mapSearchText}
              required={false}
              placeholder={
                pinTarget === 'pickup'
                  ? t.mapSearchPickupPlaceholder
                  : t.mapSearchDestPlaceholder
              }
              hasCoordinates={Boolean(pinTarget === 'pickup' ? pickup : destination)}
              mapsConfigured={Boolean(mapsApiKey)}
              searchingLabel={t.searchingPlaces}
              noResultsLabel={t.noPlacesFound}
              verifiedLabel={t.placeVerifiedGps}
              searchBtnLabel={t.searchBtnLabel}
              onTextChange={setMapSearchText}
              onPlaceSelected={(point) => {
                onPlacePicked(point, pinTarget);
                setMapSearchText(point.address);
              }}
              onClear={() => {
                setMapSearchText('');
                onClearTarget?.(pinTarget);
              }}
            />
          )}
        </div>
      )}

      <MapsInnerCanvas
        pickup={pickup}
        destination={destination}
        livePosition={livePosition}
        pinTarget={pinTarget}
        onMapPick={onMapPick}
        interactive={interactive}
        onRouteSummary={handleRouteSummary}
      />

      {(pickup || destination) && (
        <div className="rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
          <div className="flex items-start gap-2 min-w-0">
            <MapPin className="w-3.5 h-3.5 text-slate-900 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-slate-500">
                Source (Customer Pickup)
              </p>
              <p className="font-medium text-slate-900 truncate">
                {pickup ? pickup.address : 'Not selected yet'}
              </p>
            </div>
          </div>
          <div className="flex items-start gap-2 min-w-0">
            <Navigation className="w-3.5 h-3.5 text-rose-600 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-slate-500">
                Destination to Reach
              </p>
              <p className="font-medium text-slate-900 truncate">
                {destination ? destination.address : 'Not selected yet'}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
