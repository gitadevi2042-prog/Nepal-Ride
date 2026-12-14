import { useMemo, useState } from 'react';
import { ArrowRight, Bike, CalendarClock, Car, Clock, Star } from 'lucide-react';
import { formatNPR, type TranslationStrings } from '../i18n';
import { toDateValue } from '../services/rideRepository';
import type { RideDocument } from '../types';

interface RideHistoryViewProps {
  t: TranslationStrings;
  rides: RideDocument[];
  loading: boolean;
  error: string | null;
  onSelectRide: (ride: RideDocument) => void;
}

type HistoryFilter = 'all' | 'scheduled' | 'active' | 'past';

function formatRideDate(ts: unknown): string {
  const date = toDateValue(ts);
  if (!date) return 'Just now';
  return date.toLocaleString('en-NP', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function RideHistoryView({
  t,
  rides,
  loading,
  error,
  onSelectRide,
}: RideHistoryViewProps) {
  const [filter, setFilter] = useState<HistoryFilter>('all');

  const counts = useMemo(() => {
    let scheduled = 0;
    let active = 0;
    let past = 0;
    for (const r of rides) {
      if (r.status === 'scheduled') scheduled += 1;
      else if (['searching', 'accepted', 'driver_arriving', 'in_progress'].includes(r.status)) {
        active += 1;
      } else {
        past += 1;
      }
    }
    return { all: rides.length, scheduled, active, past };
  }, [rides]);

  const filteredRides = useMemo(() => {
    if (filter === 'all') return rides;
    if (filter === 'scheduled') {
      return [...rides]
        .filter((r) => r.status === 'scheduled')
        .sort((a, b) => {
          const ta = toDateValue(a.scheduledAt)?.getTime() ?? 0;
          const tb = toDateValue(b.scheduledAt)?.getTime() ?? 0;
          return ta - tb;
        });
    }
    if (filter === 'active') {
      return rides.filter((r) =>
        ['searching', 'accepted', 'driver_arriving', 'in_progress'].includes(r.status)
      );
    }
    return rides.filter((r) => ['completed', 'cancelled'].includes(r.status));
  }, [rides, filter]);

  const filterButtons: { id: HistoryFilter; label: string; count: number }[] = [
    { id: 'all', label: t.allRidesFilter, count: counts.all },
    { id: 'scheduled', label: t.scheduledRidesFilter, count: counts.scheduled },
    { id: 'active', label: t.activeRidesFilter, count: counts.active },
    { id: 'past', label: t.pastRidesFilter, count: counts.past },
  ];

  return (
    <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-800 flex items-center justify-center">
            <Clock className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-extrabold text-slate-900">
              {t.rideHistoryTitle}
            </h2>
            <p className="text-xs text-slate-500">
              Live records from Cloud Firestore ({rides.length})
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {filterButtons.map((btn) => (
            <button
              key={btn.id}
              type="button"
              onClick={() => setFilter(btn.id)}
              className={`min-h-[36px] px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                filter === btn.id
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              {btn.label} ({btn.count})
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs text-rose-900">
          {error}
        </div>
      )}

      {loading ? (
        <div className="py-12 text-center text-xs text-slate-500">
          Loading your rides from Firestore...
        </div>
      ) : filteredRides.length === 0 ? (
        <div className="py-12 text-center space-y-2 border border-dashed border-slate-200 rounded-2xl">
          <p className="text-sm font-semibold text-slate-800">{t.noRidesYet}</p>
          <p className="text-xs text-slate-500">
            Book an immediate or scheduled ride to track its status in Firestore here.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-slate-100">
          {filteredRides.map((ride) => {
            const fare = ride.agreedFareNPR ?? ride.customerOfferNPR;
            const scheduledDate = toDateValue(ride.scheduledAt);
            return (
              <button
                key={ride.rideId}
                type="button"
                onClick={() => onSelectRide(ride)}
                className="w-full py-4 px-3 hover:bg-slate-50 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-left rounded-xl cursor-pointer"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0 mt-0.5">
                    {ride.vehicleType === 'car' ? (
                      <Car className="w-4 h-4" />
                    ) : (
                      <Bike className="w-4 h-4" />
                    )}
                  </div>
                  <div className="min-w-0 space-y-1">
                    <p className="text-sm font-bold text-slate-900 truncate">
                      {ride.pickupAddress} → {ride.destinationAddress}
                    </p>
                    <p className="text-xs text-slate-500">
                      <span>{formatRideDate(ride.createdAt)}</span>
                      <span aria-hidden="true" className="mx-1.5">·</span>
                      <span className="capitalize">{ride.vehicleType}</span>
                      <span aria-hidden="true" className="mx-1.5">·</span>
                      <span
                        className={`font-semibold ${
                          ride.status === 'scheduled'
                            ? 'text-amber-800'
                            : 'text-slate-700'
                        }`}
                      >
                        {t.statusLabels[ride.status]}
                      </span>
                      {ride.driverId && (
                        <>
                          <span aria-hidden="true" className="mx-1.5">·</span>
                          <span className="font-mono">Driver {ride.driverId.slice(0, 6)}</span>
                        </>
                      )}
                    </p>
                    {scheduledDate && (
                      <p className="text-xs font-semibold text-amber-800 inline-flex items-center gap-1.5">
                        <CalendarClock className="w-3.5 h-3.5" />
                        <span>
                          {t.scheduledForLabel}: {formatRideDate(scheduledDate)}
                        </span>
                      </p>
                    )}
                    {ride.status === 'completed' && (
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        {typeof ride.driverRating === 'number' ? (
                          <span className="inline-flex items-center gap-1 font-semibold text-amber-700">
                            <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                            <span className="font-mono">{ride.driverRating}/5</span>
                            {typeof ride.tipAmountNPR === 'number' && ride.tipAmountNPR > 0 && (
                              <span className="text-emerald-700 font-mono">
                                · +{formatNPR(ride.tipAmountNPR)} tip
                              </span>
                            )}
                          </span>
                        ) : (
                          <span className="font-semibold text-emerald-700">
                            {t.rateCompletedBannerBtn} →
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                  <span className="text-sm font-mono font-bold tabular-nums text-slate-900">
                    {formatNPR(fare)}
                  </span>
                  <ArrowRight className="w-4 h-4 text-slate-400" />
                </div>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
