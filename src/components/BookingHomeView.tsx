import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  ArrowUpDown,
  CalendarClock,
  Clock,
  Crosshair,
  Lock,
  MapPin,
  Navigation,
} from 'lucide-react';
import { formatNPR, type TranslationStrings } from '../i18n';
import { createRideRequest } from '../services/rideRepository';
import type {
  AppLanguage,
  BookingDraft,
  LocationPoint,
  RideDocument,
  VehicleType,
} from '../types';
import { haversineDistanceKm, RideMapPanel } from './RideMapPanel';
import { NepalPlaceSearch } from './NepalPlaceSearch';

interface BookingHomeViewProps {
  t: TranslationStrings;
  lang: AppLanguage;
  uid: string;
  rides: RideDocument[];
  draftBooking?: BookingDraft | null;
  onDraftConsumed?: () => void;
  onRideCreated: (ride: RideDocument) => void;
  onOpenHistory: () => void;
}

const NEPAL_SEARCH_SHORTCUTS: { label: string; query: string }[] = [
  { label: 'Thamel Chowk', query: 'Thamel Chowk, Kathmandu' },
  { label: 'TIA Airport', query: 'Tribhuvan International Airport, Kathmandu' },
  { label: 'New Baneshwor', query: 'New Baneshwor Chowk, Kathmandu' },
  { label: 'Kalanki Chowk', query: 'Kalanki Chowk, Kathmandu' },
  { label: 'Patan Durbar', query: 'Patan Durbar Square, Lalitpur' },
  { label: 'Bhaktapur', query: 'Bhaktapur Durbar Square' },
  { label: 'Pokhara Lakeside', query: 'Lakeside, Pokhara' },
  { label: 'Chitwan', query: 'Bharatpur, Chitwan' },
  { label: 'Lumbini', query: 'Lumbini' },
  { label: 'Butwal', query: 'Butwal' },
  { label: 'Biratnagar', query: 'Biratnagar' },
  { label: 'Dharan', query: 'Dharan' },
  { label: 'Itahari', query: 'Itahari' },
  { label: 'Janakpurdham', query: 'Janakpurdham' },
  { label: 'Birgunj', query: 'Birgunj' },
  { label: 'Hetauda', query: 'Hetauda' },
  { label: 'Nepalgunj', query: 'Nepalgunj' },
  { label: 'Surkhet', query: 'Birendranagar, Surkhet' },
  { label: 'Dhangadhi', query: 'Dhangadhi' },
];

function toLocalDateTimeInputValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`;
}

function defaultScheduledDate(offsetMinutes = 60): Date {
  const d = new Date(Date.now() + offsetMinutes * 60_000);
  d.setSeconds(0, 0);
  return d;
}

export function BookingHomeView({
  t,
  lang,
  uid,
  rides,
  draftBooking,
  onDraftConsumed,
  onRideCreated,
  onOpenHistory,
}: BookingHomeViewProps) {
  const [pickupAddress, setPickupAddress] = useState('');
  const [pickupLat, setPickupLat] = useState('');
  const [pickupLng, setPickupLng] = useState('');

  const [destAddress, setDestAddress] = useState('');
  const [destLat, setDestLat] = useState('');
  const [destLng, setDestLng] = useState('');

  const [pinTarget, setPinTarget] = useState<'pickup' | 'destination'>('destination');
  const [pickupSearchNonce, setPickupSearchNonce] = useState(0);
  const [destSearchNonce, setDestSearchNonce] = useState(0);
  const [vehicleType, setVehicleType] = useState<VehicleType>('bike');
  const [routeMetrics, setRouteMetrics] = useState<{
    distanceKm: number;
    durationMin: number;
  } | null>(null);
  const [customerNote, setCustomerNote] = useState('');

  const mapsConfigured = Boolean(
    (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined)?.trim()
  );

  const [bookingMode, setBookingMode] = useState<'now' | 'scheduled'>('now');
  const [scheduledDateTime, setScheduledDateTime] = useState<string>(() =>
    toLocalDateTimeInputValue(defaultScheduledDate(60))
  );
  const [draftNotice, setDraftNotice] = useState<string | null>(null);

  const [locating, setLocating] = useState(false);
  const [liveWatching, setLiveWatching] = useState(false);
  const [livePos, setLivePos] = useState<{ lat: number; lng: number } | null>(null);
  const [gpsNotice, setGpsNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  React.useEffect(() => {
    if (!liveWatching || !('geolocation' in navigator)) return;
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        setLivePos({ lat, lng });
        setPickupLat(String(lat));
        setPickupLng(String(lng));
        setGpsNotice(`Live GPS active (±${Math.round(pos.coords.accuracy)} m)`);
      },
      (geoErr) => {
        setLiveWatching(false);
        setError(
          geoErr.code === geoErr.PERMISSION_DENIED
            ? 'Location permission was denied.'
            : 'Live GPS watch interrupted.'
        );
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 2000 }
    );
    return () => navigator.geolocation.clearWatch(watchId);
  }, [liveWatching]);

  React.useEffect(() => {
    if (!draftBooking) return;
    if (draftBooking.pickupAddress) setPickupAddress(draftBooking.pickupAddress);
    if (typeof draftBooking.pickupLat === 'number') setPickupLat(String(draftBooking.pickupLat));
    if (typeof draftBooking.pickupLng === 'number') setPickupLng(String(draftBooking.pickupLng));
    if (draftBooking.destinationAddress) setDestAddress(draftBooking.destinationAddress);
    if (typeof draftBooking.destinationLat === 'number') setDestLat(String(draftBooking.destinationLat));
    if (typeof draftBooking.destinationLng === 'number') setDestLng(String(draftBooking.destinationLng));
    if (draftBooking.vehicleType === 'bike' || draftBooking.vehicleType === 'car') {
      setVehicleType(draftBooking.vehicleType);
    }
    if (draftBooking.customerNote) setCustomerNote(draftBooking.customerNote);
    if (draftBooking.scheduledAtIso) {
      const parsed = new Date(draftBooking.scheduledAtIso);
      if (!Number.isNaN(parsed.getTime()) && parsed.getTime() > Date.now() + 2 * 60_000) {
        setBookingMode('scheduled');
        setScheduledDateTime(toLocalDateTimeInputValue(parsed));
      }
    }
    if (
      draftBooking.destinationAddress &&
      typeof draftBooking.destinationLat !== 'number' &&
      mapsConfigured
    ) {
      setDestSearchNonce((n) => n + 1);
    }
    setDraftNotice('Loaded trip details from your Nepal Ride Assistant conversation.');
    onDraftConsumed?.();
  }, [draftBooking, onDraftConsumed, mapsConfigured]);

  const recentDestinations = useMemo(() => {
    const seen = new Set<string>();
    const list: LocationPoint[] = [];
    for (const r of rides) {
      const key = r.destinationAddress.trim().toLowerCase();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      list.push({
        address: r.destinationAddress,
        lat: r.destinationLat,
        lng: r.destinationLng,
      });
      if (list.length >= 4) break;
    }
    return list;
  }, [rides]);

  const parsedPickup: LocationPoint | null = useMemo(() => {
    const lat = Number(pickupLat);
    const lng = Number(pickupLng);
    if (
      pickupLat.trim() === '' ||
      pickupLng.trim() === '' ||
      Number.isNaN(lat) ||
      Number.isNaN(lng) ||
      lat < -90 ||
      lat > 90 ||
      lng < -180 ||
      lng > 180
    ) {
      return null;
    }
    return { address: pickupAddress.trim() || 'Pickup pin', lat, lng };
  }, [pickupAddress, pickupLat, pickupLng]);

  const parsedDest: LocationPoint | null = useMemo(() => {
    const lat = Number(destLat);
    const lng = Number(destLng);
    if (
      destLat.trim() === '' ||
      destLng.trim() === '' ||
      Number.isNaN(lat) ||
      Number.isNaN(lng) ||
      lat < -90 ||
      lat > 90 ||
      lng < -180 ||
      lng > 180
    ) {
      return null;
    }
    return { address: destAddress.trim() || 'Destination pin', lat, lng };
  }, [destAddress, destLat, destLng]);

  const fareBreakdown = useMemo(() => {
    if (!parsedPickup || !parsedDest) return null;
    const directKm = haversineDistanceKm(parsedPickup, parsedDest);
    const distanceKm = routeMetrics?.distanceKm ?? directKm;
    const isRoadDistance = Boolean(routeMetrics?.distanceKm);
    const base = vehicleType === 'bike' ? 50 : 150;
    const perKm = vehicleType === 'bike' ? 28 : 55;
    const minFare = vehicleType === 'bike' ? 60 : 180;
    const rawTotal = base + distanceKm * perKm;
    const fixedFareNPR = Math.min(
      100000,
      Math.max(minFare, Math.round(rawTotal / 10) * 10)
    );
    return {
      fixedFareNPR,
      distanceKm,
      durationMin: routeMetrics?.durationMin ?? null,
      isRoadDistance,
      base,
      perKm,
    };
  }, [parsedPickup, parsedDest, routeMetrics, vehicleType]);

  const handleReadGps = () => {
    setError(null);
    setGpsNotice(null);
    if (!('geolocation' in navigator)) {
      setError('Browser geolocation is unavailable on this device. Enter coordinates or pick a landmark below.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        setPickupLat(String(lat));
        setPickupLng(String(lng));
        if (!pickupAddress.trim()) {
          setPickupAddress(`GPS Location (${lat.toFixed(4)}, ${lng.toFixed(4)})`);
        }
        setGpsNotice(`GPS locked (±${Math.round(pos.coords.accuracy)} m).`);
        setLocating(false);
      },
      (geoErr) => {
        setLocating(false);
        if (geoErr.code === geoErr.PERMISSION_DENIED) {
          setError('Location permission was denied. Allow browser location access or enter pickup details manually.');
        } else {
          setError('Could not obtain GPS fix. Try again or select a Nepal landmark.');
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  };

  const handleMapPick = (
    lat: number,
    lng: number,
    target: 'pickup' | 'destination'
  ) => {
    const fixedLat = lat.toFixed(6);
    const fixedLng = lng.toFixed(6);
    if (target === 'pickup') {
      setPickupLat(fixedLat);
      setPickupLng(fixedLng);
      if (!pickupAddress.trim() || pickupAddress.startsWith('Pinned')) {
        setPickupAddress(`Pinned (${lat.toFixed(4)}, ${lng.toFixed(4)})`);
      }
      setPinTarget('destination');
    } else {
      setDestLat(fixedLat);
      setDestLng(fixedLng);
      if (!destAddress.trim() || destAddress.startsWith('Pinned')) {
        setDestAddress(`Pinned (${lat.toFixed(4)}, ${lng.toFixed(4)})`);
      }
    }
  };

  const applyLocationPoint = (point: LocationPoint, target: 'pickup' | 'destination') => {
    if (target === 'pickup') {
      setPickupAddress(point.address);
      setPickupLat(String(point.lat));
      setPickupLng(String(point.lng));
    } else {
      setDestAddress(point.address);
      setDestLat(String(point.lat));
      setDestLng(String(point.lng));
    }
  };

  const triggerShortcutSearch = (query: string, target: 'pickup' | 'destination') => {
    setError(null);
    if (target === 'pickup') {
      setPickupAddress(query);
      setPickupLat('');
      setPickupLng('');
      setPickupSearchNonce((n) => n + 1);
    } else {
      setDestAddress(query);
      setDestLat('');
      setDestLng('');
      setDestSearchNonce((n) => n + 1);
    }
  };

  const handleSwapLocations = () => {
    setPickupAddress(destAddress);
    setPickupLat(destLat);
    setPickupLng(destLng);
    setDestAddress(pickupAddress);
    setDestLat(pickupLat);
    setDestLng(pickupLng);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);

    if (!pickupAddress.trim()) {
      setError('Please enter a pickup location.');
      return;
    }
    if (!parsedPickup) {
      setError('Please provide valid pickup latitude and longitude (via GPS, map pin, or hub).');
      return;
    }
    if (!destAddress.trim()) {
      setError('Please enter a destination.');
      return;
    }
    if (!parsedDest) {
      setError('Please provide valid destination latitude and longitude.');
      return;
    }

    if (!fareBreakdown || fareBreakdown.fixedFareNPR <= 0) {
      setError('Set both pickup and destination locations to calculate the fixed distance fare.');
      return;
    }

    let scheduledAtDate: Date | null = null;
    if (bookingMode === 'scheduled') {
      const parsed = scheduledDateTime ? new Date(scheduledDateTime) : null;
      const now = Date.now();
      const maxFutureMs = now + 30 * 24 * 60 * 60 * 1000;
      if (!parsed || Number.isNaN(parsed.getTime())) {
        setError('Please select a valid future pickup date and time.');
        return;
      }
      if (parsed.getTime() <= now + 2 * 60_000) {
        setError('Scheduled pickup must be at least 2 minutes from now.');
        return;
      }
      if (parsed.getTime() > maxFutureMs) {
        setError('Scheduled rides can be booked up to 30 days in advance.');
        return;
      }
      scheduledAtDate = parsed;
    }

    setSubmitting(true);
    try {
      const created = await createRideRequest({
        customerId: uid,
        pickupAddress: pickupAddress.trim(),
        pickupLat: parsedPickup.lat,
        pickupLng: parsedPickup.lng,
        destinationAddress: destAddress.trim(),
        destinationLat: parsedDest.lat,
        destinationLng: parsedDest.lng,
        vehicleType,
        customerOfferNPR: fareBreakdown.fixedFareNPR,
        customerNote,
        scheduledAt: scheduledAtDate,
      });
      onRideCreated(created);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Failed to submit ride request to Firestore.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const applyPresetOffset = (minutesFromNow: number) => {
    setScheduledDateTime(toLocalDateTimeInputValue(defaultScheduledDate(minutesFromNow)));
  };

  const applyTomorrowTime = (hour: number, minute: number) => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    d.setHours(hour, minute, 0, 0);
    setScheduledDateTime(toLocalDateTimeInputValue(d));
  };

  const minDateTimeStr = toLocalDateTimeInputValue(defaultScheduledDate(5));
  const maxDateTimeStr = toLocalDateTimeInputValue(
    new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
  );

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <section className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-extrabold text-slate-900">Request a Ride</h2>
            <p className="text-xs text-slate-500">
              Offer your NPR fare · Live Firestore matching
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenHistory}
            className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700 hover:bg-slate-100 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Clock className="w-3.5 h-3.5" />
            {t.rideHistoryShortcut}
          </button>
        </div>

        {error && (
          <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs text-rose-900 leading-relaxed">
            {error}
          </div>
        )}

        {draftNotice && (
          <div className="rounded-xl bg-slate-900 text-white px-4 py-2.5 text-xs leading-relaxed">
            {draftNotice}
          </div>
        )}

        {gpsNotice && (
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs text-emerald-900">
            {gpsNotice}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Pickup block */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="pickup-address"
                className="text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5"
              >
                <MapPin className="w-3.5 h-3.5 text-slate-900" />
                {t.pickupLabel}
              </label>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={locating}
                  onClick={handleReadGps}
                  className="min-h-[34px] px-2.5 py-1 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 inline-flex items-center gap-1.5 disabled:opacity-60 cursor-pointer whitespace-nowrap"
                >
                  <Crosshair className="w-3.5 h-3.5" />
                  {locating ? t.locatingGps : t.useCurrentLocation}
                </button>
                <button
                  type="button"
                  onClick={() => setLiveWatching((w) => !w)}
                  className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                    liveWatching
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {liveWatching ? 'Live GPS On' : 'Live GPS'}
                </button>
              </div>
            </div>
            <NepalPlaceSearch
              id="pickup-address"
              lang={lang}
              value={pickupAddress}
              placeholder={t.pickupPlaceholder}
              hasCoordinates={Boolean(parsedPickup)}
              mapsConfigured={mapsConfigured}
              searchNonce={pickupSearchNonce}
              searchingLabel={t.searchingPlaces}
              noResultsLabel={t.noPlacesFound}
              verifiedLabel={t.placeVerifiedGps}
              searchBtnLabel={t.searchBtnLabel}
              onTextChange={(text) => setPickupAddress(text)}
              onPlaceSelected={(point) => {
                applyLocationPoint(point, 'pickup');
                setPinTarget('destination');
              }}
              onClear={() => {
                setPickupAddress('');
                setPickupLat('');
                setPickupLng('');
              }}
            />
            {pickupAddress.trim().length > 0 && !parsedPickup && (
              <p className="text-[11px] text-amber-700">{t.coordsMissingHint}</p>
            )}
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                step="any"
                aria-label="Pickup latitude"
                value={pickupLat}
                onChange={(e) => setPickupLat(e.target.value)}
                placeholder="Pickup Lat"
                className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-mono tabular-nums text-slate-800 focus:bg-white focus:outline-none focus:border-rose-500"
              />
              <input
                type="number"
                step="any"
                aria-label="Pickup longitude"
                value={pickupLng}
                onChange={(e) => setPickupLng(e.target.value)}
                placeholder="Pickup Lng"
                className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-mono tabular-nums text-slate-800 focus:bg-white focus:outline-none focus:border-rose-500"
              />
            </div>
          </div>

          {/* Destination block */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="dest-address"
                className="text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5"
              >
                <Navigation className="w-3.5 h-3.5 text-rose-600" />
                {t.destinationLabel}
              </label>
              <button
                type="button"
                onClick={handleSwapLocations}
                className="min-h-[30px] px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <ArrowUpDown className="w-3 h-3" />
                <span>{t.swapLocationsLabel}</span>
              </button>
            </div>
            <NepalPlaceSearch
              id="dest-address"
              lang={lang}
              value={destAddress}
              placeholder={t.destinationPlaceholder}
              hasCoordinates={Boolean(parsedDest)}
              mapsConfigured={mapsConfigured}
              searchNonce={destSearchNonce}
              searchingLabel={t.searchingPlaces}
              noResultsLabel={t.noPlacesFound}
              verifiedLabel={t.placeVerifiedGps}
              searchBtnLabel={t.searchBtnLabel}
              onTextChange={(text) => setDestAddress(text)}
              onPlaceSelected={(point) => applyLocationPoint(point, 'destination')}
              onClear={() => {
                setDestAddress('');
                setDestLat('');
                setDestLng('');
              }}
            />
            {destAddress.trim().length > 0 && !parsedDest && (
              <p className="text-[11px] text-amber-700">{t.coordsMissingHint}</p>
            )}
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                step="any"
                aria-label="Destination latitude"
                value={destLat}
                onChange={(e) => setDestLat(e.target.value)}
                placeholder="Destination Lat"
                className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-mono tabular-nums text-slate-800 focus:bg-white focus:outline-none focus:border-rose-500"
              />
              <input
                type="number"
                step="any"
                aria-label="Destination longitude"
                value={destLng}
                onChange={(e) => setDestLng(e.target.value)}
                placeholder="Destination Lng"
                className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-mono tabular-nums text-slate-800 focus:bg-white focus:outline-none focus:border-rose-500"
              />
            </div>
          </div>

          {/* Nationwide Nepal Cities & Municipalities Quick Search */}
          <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-slate-800">
                  {t.exploreNepalLabel}
                </p>
                <p className="text-[11px] text-slate-500">{t.exploreNepalHint}</p>
              </div>
              <div className="inline-flex rounded-lg bg-white border border-slate-200 p-0.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setPinTarget('pickup')}
                  className={`px-2 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                    pinTarget === 'pickup'
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Source
                </button>
                <button
                  type="button"
                  onClick={() => setPinTarget('destination')}
                  className={`px-2 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                    pinTarget === 'destination'
                      ? 'bg-rose-600 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Destination
                </button>
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {NEPAL_SEARCH_SHORTCUTS.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => triggerShortcutSearch(item.query, pinTarget)}
                  className="min-h-[30px] px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-[11px] font-medium text-slate-700 hover:bg-slate-100 hover:border-slate-300 transition-colors cursor-pointer"
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          {/* Vehicle category */}
          <div className="space-y-2">
            <p className="text-xs font-semibold text-slate-700">{t.selectVehicle}</p>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setVehicleType('bike')}
                className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                  vehicleType === 'bike'
                    ? 'border-rose-600 bg-rose-50/60 ring-1 ring-rose-600'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="h-20 rounded-xl bg-slate-100 overflow-hidden mb-2">
                  <img
                    src="/src/assets/images/vehicle_bike_1797241323927.jpg"
                    alt="Nepal Ride Bike"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                <p className="text-sm font-bold text-slate-900">{t.bikeLabel}</p>
                <p className="text-xs text-slate-500">{t.bikeSub}</p>
              </button>

              <button
                type="button"
                onClick={() => setVehicleType('car')}
                className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                  vehicleType === 'car'
                    ? 'border-rose-600 bg-rose-50/60 ring-1 ring-rose-600'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="h-20 rounded-xl bg-slate-100 overflow-hidden mb-2">
                  <img
                    src="/src/assets/images/vehicle_car_1797241324005.jpg"
                    alt="Nepal Ride Car"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                <p className="text-sm font-bold text-slate-900">{t.carLabel}</p>
                <p className="text-xs text-slate-500">{t.carSub}</p>
              </button>
            </div>
          </div>

          {/* Fixed distance-based fare */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-slate-900" />
                {t.fixedFareLabel}
              </span>
              <span className="text-[11px] font-semibold text-rose-700">
                {t.fixedByDistanceBadge}
              </span>
            </div>

            {fareBreakdown ? (
              <div className="flex items-baseline justify-between gap-3 pt-1">
                <div>
                  <p className="text-2xl font-extrabold font-mono tabular-nums text-slate-900">
                    {formatNPR(fareBreakdown.fixedFareNPR)}
                  </p>
                  <p className="text-[11px] text-slate-600 mt-0.5 tabular-nums">
                    Base {formatNPR(fareBreakdown.base)} + {fareBreakdown.distanceKm} km × NPR{' '}
                    {fareBreakdown.perKm}/km
                  </p>
                </div>
                <div className="text-right text-xs font-mono tabular-nums text-slate-700">
                  <p className="font-semibold">
                    {fareBreakdown.distanceKm} km{' '}
                    <span className="font-sans font-normal text-slate-500">
                      ({fareBreakdown.isRoadDistance
                        ? t.roadRouteLabel
                        : t.directDistanceLabel})
                    </span>
                  </p>
                  {fareBreakdown.durationMin !== null && (
                    <p className="text-[11px] text-slate-500">
                      ~{fareBreakdown.durationMin} min
                    </p>
                  )}
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-500 pt-1">{t.fixedFareWaiting}</p>
            )}
          </div>

          {/* Customer note */}
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-slate-700">{t.notesLabel}</span>
            <input
              type="text"
              maxLength={300}
              value={customerNote}
              onChange={(e) => setCustomerNote(e.target.value)}
              placeholder={t.notesPlaceholder}
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500"
            />
          </label>

          {/* Ride timing: Now vs Schedule Later */}
          <div className="space-y-2.5 pt-1">
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 border border-slate-200">
              <button
                type="button"
                onClick={() => setBookingMode('now')}
                className={`min-h-[40px] px-3 py-2 rounded-lg text-xs font-bold transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                  bookingMode === 'now'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Clock className="w-3.5 h-3.5" />
                <span>{t.rideNowTab}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setBookingMode('scheduled');
                  const current = scheduledDateTime ? new Date(scheduledDateTime) : null;
                  if (!current || Number.isNaN(current.getTime()) || current.getTime() <= Date.now() + 5 * 60_000) {
                    setScheduledDateTime(toLocalDateTimeInputValue(defaultScheduledDate(60)));
                  }
                }}
                className={`min-h-[40px] px-3 py-2 rounded-lg text-xs font-bold transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                  bookingMode === 'scheduled'
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <CalendarClock className="w-3.5 h-3.5" />
                <span>{t.scheduleLaterTab}</span>
              </button>
            </div>

            {bookingMode === 'scheduled' && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-3">
                <div className="space-y-1.5">
                  <label
                    htmlFor="scheduled-datetime"
                    className="text-xs font-semibold text-slate-800 flex items-center justify-between gap-2"
                  >
                    <span>{t.scheduleDateTimeLabel}</span>
                    <span className="text-[11px] font-normal text-slate-500">
                      Max 30 days
                    </span>
                  </label>
                  <input
                    id="scheduled-datetime"
                    type="datetime-local"
                    required
                    min={minDateTimeStr}
                    max={maxDateTimeStr}
                    value={scheduledDateTime}
                    onChange={(e) => setScheduledDateTime(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm font-mono tabular-nums text-slate-900 focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500"
                  />
                </div>

                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => applyPresetOffset(60)}
                    className="min-h-[32px] px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    +1 hr
                  </button>
                  <button
                    type="button"
                    onClick={() => applyPresetOffset(180)}
                    className="min-h-[32px] px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    +3 hrs
                  </button>
                  <button
                    type="button"
                    onClick={() => applyTomorrowTime(8, 0)}
                    className="min-h-[32px] px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    Tomorrow 8:00 AM
                  </button>
                  <button
                    type="button"
                    onClick={() => applyTomorrowTime(17, 0)}
                    className="min-h-[32px] px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    Tomorrow 5:00 PM
                  </button>
                </div>

                <p className="text-[11px] text-slate-500 leading-relaxed">
                  {t.scheduleHint}
                </p>
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-rose-600 text-white text-sm font-bold hover:bg-rose-700 active:scale-[0.99] transition-all inline-flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
          >
            <span>
              {submitting
                ? bookingMode === 'scheduled'
                  ? t.submittingScheduledRide
                  : t.submittingRide
                : bookingMode === 'scheduled'
                ? t.scheduleRideBtn
                : t.findRideBtn}
            </span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>

        {/* Recent Destinations from real Firestore history */}
        <div className="pt-4 border-t border-slate-100 space-y-2.5">
          <h3 className="text-xs font-bold text-slate-700">{t.recentDestinations}</h3>
          {recentDestinations.length === 0 ? (
            <p className="text-xs text-slate-500">{t.noRecentDestinations}</p>
          ) : (
            <div className="space-y-1.5">
              {recentDestinations.map((item) => (
                <button
                  key={`${item.address}-${item.lat}`}
                  type="button"
                  onClick={() => applyLocationPoint(item, 'destination')}
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer"
                >
                  <span className="text-xs font-medium text-slate-800 truncate">
                    {item.address}
                  </span>
                  <span className="text-[11px] font-mono tabular-nums text-slate-500 shrink-0">
                    {item.lat.toFixed(3)}, {item.lng.toFixed(3)}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </section>

      <div className="lg:col-span-7">
        <RideMapPanel
          t={t}
          lang={lang}
          pickup={parsedPickup}
          destination={parsedDest}
          livePosition={livePos}
          pinTarget={pinTarget}
          onPinTargetChange={setPinTarget}
          onMapPick={handleMapPick}
          onPlacePicked={(point, target) => {
            applyLocationPoint(point, target);
            if (target === 'pickup') setPinTarget('destination');
          }}
          onClearTarget={(target) => {
            if (target === 'pickup') {
              setPickupAddress('');
              setPickupLat('');
              setPickupLng('');
            } else {
              setDestAddress('');
              setDestLat('');
              setDestLng('');
            }
          }}
          onRouteMetricsChange={setRouteMetrics}
          interactive
        />
      </div>
    </div>
  );
}
