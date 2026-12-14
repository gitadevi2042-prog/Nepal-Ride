import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  Lock,
  MapPin,
  Navigation,
  PhoneCall,
  Send,
  Share2,
  ShieldCheck,
  Star,
  XCircle,
} from 'lucide-react';
import { formatNPR, type TranslationStrings } from '../i18n';
import { deriveRideVerificationPin } from '../services/crypto';
import {
  cancelSearchingRide,
  dispatchScheduledRideNow,
  fetchMatchedDriver,
  rescheduleRide,
  sendEncryptedRideMessage,
  submitRideRatingAndTip,
  subscribeToRide,
  subscribeToRideMessages,
  toDateValue,
} from '../services/rideRepository';
import type {
  AppLanguage,
  DecryptedRideMessage,
  DriverProfile,
  RideDocument,
  RideStatus,
} from '../types';
import { RideMapPanel } from './RideMapPanel';

interface ActiveRideViewProps {
  t: TranslationStrings;
  lang: AppLanguage;
  uid: string;
  initialRide: RideDocument;
  onBack: () => void;
}

const STATUS_ORDER: RideStatus[] = [
  'searching',
  'accepted',
  'driver_arriving',
  'in_progress',
  'completed',
];

function toLocalInputStr(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`;
}

export function ActiveRideView({
  t,
  lang,
  uid,
  initialRide,
  onBack,
}: ActiveRideViewProps) {
  const [ride, setRide] = useState<RideDocument>(initialRide);
  const [driver, setDriver] = useState<DriverProfile | null>(null);
  const [driverError, setDriverError] = useState<string | null>(null);
  const [messages, setMessages] = useState<DecryptedRideMessage[]>([]);
  const [chatText, setChatText] = useState('');
  const [sendingMsg, setSendingMsg] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [dispatchingNow, setDispatchingNow] = useState(false);
  const [reschedulingOpen, setReschedulingOpen] = useState(false);
  const [rescheduleInput, setRescheduleInput] = useState(() => {
    const existingDate = toDateValue(initialRide.scheduledAt);
    return toLocalInputStr(existingDate ?? new Date(Date.now() + 60 * 60_000));
  });
  const [savingSchedule, setSavingSchedule] = useState(false);
  const [ratingValue, setRatingValue] = useState<number>(5);
  const [reviewComment, setReviewComment] = useState('');
  const [tipPreset, setTipPreset] = useState<number | 'custom'>(0);
  const [customTip, setCustomTip] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shareNotice, setShareNotice] = useState<string | null>(null);

  useEffect(() => {
    const unsub = subscribeToRide(
      initialRide.rideId,
      (updated) => {
        if (updated) setRide(updated);
      },
      (err) => setError(err.message)
    );
    return unsub;
  }, [initialRide.rideId]);

  useEffect(() => {
    if (!ride.driverId) {
      setDriver(null);
      return;
    }
    let active = true;
    fetchMatchedDriver(ride.driverId)
      .then((d) => {
        if (active) {
          setDriver(d);
          setDriverError(null);
        }
      })
      .catch((err) => {
        if (active) {
          setDriverError(
            err instanceof Error ? err.message : 'Unable to load driver profile.'
          );
        }
      });
    return () => {
      active = false;
    };
  }, [ride.driverId]);

  useEffect(() => {
    if (!ride.driverId) {
      setMessages([]);
      return;
    }
    const unsub = subscribeToRideMessages(
      ride.rideId,
      uid,
      driver?.publicKey,
      (msgs) => setMessages(msgs),
      (err) => setError(err.message)
    );
    return unsub;
  }, [ride.rideId, ride.driverId, uid, driver?.publicKey]);

  const handleCancel = async () => {
    if (cancelling || !['searching', 'scheduled'].includes(ride.status)) return;
    setCancelling(true);
    setError(null);
    try {
      await cancelSearchingRide(ride.rideId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to cancel ride.');
    } finally {
      setCancelling(false);
    }
  };

  const handleDispatchNow = async () => {
    if (dispatchingNow || ride.status !== 'scheduled') return;
    setDispatchingNow(true);
    setError(null);
    try {
      await dispatchScheduledRideNow(ride.rideId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to request driver now.');
    } finally {
      setDispatchingNow(false);
    }
  };

  const handleRescheduleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingSchedule || ride.status !== 'scheduled') return;
    const parsed = rescheduleInput ? new Date(rescheduleInput) : null;
    const now = Date.now();
    if (!parsed || Number.isNaN(parsed.getTime()) || parsed.getTime() <= now + 2 * 60_000) {
      setError('Rescheduled pickup time must be at least 2 minutes in the future.');
      return;
    }
    if (parsed.getTime() > now + 30 * 24 * 60 * 60 * 1000) {
      setError('Scheduled rides can be booked up to 30 days in advance.');
      return;
    }
    setSavingSchedule(true);
    setError(null);
    try {
      await rescheduleRide(ride.rideId, parsed);
      setReschedulingOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update scheduled pickup time.');
    } finally {
      setSavingSchedule(false);
    }
  };

  const resolvedTipAmount =
    tipPreset === 'custom'
      ? Math.max(0, Math.round(Number(customTip) || 0))
      : tipPreset;

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingReview || ride.status !== 'completed') return;
    setSubmittingReview(true);
    setError(null);
    try {
      await submitRideRatingAndTip(
        ride.rideId,
        ratingValue,
        reviewComment,
        resolvedTipAmount
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to save rating and tip.'
      );
    } finally {
      setSubmittingReview(false);
    }
  };

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatText.trim() || sendingMsg || !ride.driverId) return;
    setSendingMsg(true);
    setError(null);
    try {
      await sendEncryptedRideMessage(
        ride.rideId,
        uid,
        chatText.trim(),
        driver?.publicKey
      );
      setChatText('');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not send encrypted message.'
      );
    } finally {
      setSendingMsg(false);
    }
  };

  const handleShareTrip = async () => {
    const summary = `Nepal Ride Trip (${ride.rideId})\nPickup: ${ride.pickupAddress}\nDestination: ${ride.destinationAddress}\nStatus: ${t.statusLabels[ride.status]}\n${
      driver ? `Driver: ${driver.name} (${driver.vehicleNumber})` : 'Awaiting driver match'
    }`;
    try {
      if (navigator.share) {
        await navigator.share({ title: 'Nepal Ride Trip Status', text: summary });
      } else {
        await navigator.clipboard.writeText(summary);
        setShareNotice('Trip details copied to clipboard.');
        setTimeout(() => setShareNotice(null), 3000);
      }
    } catch {
      // User dismissed share sheet
    }
  };

  const pin = deriveRideVerificationPin(ride.rideId, ride.customerId);
  const canChat =
    Boolean(ride.driverId) &&
    ['accepted', 'driver_arriving', 'in_progress'].includes(ride.status);

  const currentIdx = STATUS_ORDER.indexOf(ride.status);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-50 inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Booking
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleShareTrip}
            className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-50 inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
          >
            <Share2 className="w-3.5 h-3.5" />
            Share Trip
          </button>
          <a
            href="tel:100"
            className="min-h-[40px] px-3.5 py-2 rounded-xl border border-rose-200 bg-rose-50 text-xs font-bold text-rose-800 hover:bg-rose-100 inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <PhoneCall className="w-3.5 h-3.5" />
            SOS 100
          </a>
        </div>
      </div>

      {shareNotice && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs text-emerald-900">
          {shareNotice}
        </div>
      )}

      {error && (
        <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs text-rose-900">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-6 space-y-5">
          {/* Immediate Driver Rating & Tipping Screen when Completed */}
          {ride.status === 'completed' && (
            <section className="bg-white border-2 border-emerald-200 rounded-2xl p-6 space-y-5 shadow-sm">
              {typeof ride.driverRating === 'number' ? (
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">
                        Verified Trip Review
                      </p>
                      <h2 className="text-lg font-extrabold text-slate-900 mt-0.5">
                        {t.ratingSavedTitle}
                      </h2>
                    </div>
                    <div className="flex items-center gap-0.5">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <Star
                          key={star}
                          className={`w-5 h-5 ${
                            star <= (ride.driverRating ?? 0)
                              ? 'fill-amber-400 text-amber-500'
                              : 'text-slate-200'
                          }`}
                        />
                      ))}
                    </div>
                  </div>

                  {ride.reviewComment && (
                    <div className="rounded-xl bg-slate-50 border border-slate-200 px-4 py-3 text-xs text-slate-700 leading-relaxed">
                      &ldquo;{ride.reviewComment}&rdquo;
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-100 text-xs">
                    <div>
                      <p className="text-slate-500">Driver Tip</p>
                      <p className="font-mono font-bold tabular-nums text-emerald-700 mt-0.5">
                        {formatNPR(ride.tipAmountNPR ?? 0)}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-500">{t.totalWithTipLabel}</p>
                      <p className="font-mono font-bold tabular-nums text-slate-900 mt-0.5">
                        {formatNPR(
                          (ride.agreedFareNPR ?? ride.customerOfferNPR) +
                            (ride.tipAmountNPR ?? 0)
                        )}
                      </p>
                    </div>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleReviewSubmit} className="space-y-5">
                  <div className="space-y-1">
                    <div className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>{t.statusLabels.completed}</span>
                    </div>
                    <h2 className="text-lg font-extrabold text-slate-900">
                      {t.rateDriverTitle}
                    </h2>
                    <p className="text-xs text-slate-600">{t.rateDriverSubtitle}</p>
                  </div>

                  {driver && (
                    <div className="rounded-xl bg-slate-50 border border-slate-200 px-4 py-3 flex items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-bold text-slate-900">
                          {driver.name}
                        </p>
                        <p className="text-xs text-slate-600 font-mono">
                          {driver.vehicleNumber}
                        </p>
                      </div>
                      <span className="text-xs font-mono font-bold tabular-nums text-slate-800">
                        {formatNPR(ride.agreedFareNPR ?? ride.customerOfferNPR)}
                      </span>
                    </div>
                  )}

                  {/* Star selector */}
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-slate-800">
                      {t.ratingLabel}
                    </p>
                    <div className="flex items-center gap-2">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          key={star}
                          type="button"
                          onClick={() => setRatingValue(star)}
                          aria-label={`Rate ${star} stars`}
                          className={`min-w-[44px] min-h-[44px] rounded-xl border flex items-center justify-center transition-all cursor-pointer ${
                            star <= ratingValue
                              ? 'border-amber-300 bg-amber-50'
                              : 'border-slate-200 bg-white hover:bg-slate-50'
                          }`}
                        >
                          <Star
                            className={`w-6 h-6 ${
                              star <= ratingValue
                                ? 'fill-amber-400 text-amber-500'
                                : 'text-slate-300'
                            }`}
                          />
                        </button>
                      ))}
                      <span className="ml-2 text-sm font-mono font-bold tabular-nums text-slate-900">
                        {ratingValue}/5
                      </span>
                    </div>
                  </div>

                  {/* Quick compliment tags */}
                  <div className="flex flex-wrap gap-1.5">
                    {['Safe driving', 'Polite & punctual', 'Clean vehicle', 'Smooth route'].map(
                      (tag) => (
                        <button
                          key={tag}
                          type="button"
                          onClick={() =>
                            setReviewComment((prev) =>
                              prev.includes(tag)
                                ? prev
                                : prev.trim()
                                ? `${prev.trim()} · ${tag}`
                                : tag
                            )
                          }
                          className="min-h-[32px] px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                        >
                          + {tag}
                        </button>
                      )
                    )}
                  </div>

                  {/* Review comment */}
                  <label className="block space-y-1.5">
                    <span className="text-xs font-semibold text-slate-700">
                      Review comments (optional)
                    </span>
                    <textarea
                      rows={3}
                      maxLength={500}
                      value={reviewComment}
                      onChange={(e) => setReviewComment(e.target.value)}
                      placeholder={t.reviewPlaceholder}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500 resize-none"
                    />
                  </label>

                  {/* Tip selector */}
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-slate-800">
                      {t.tipDriverLabel}
                    </p>
                    <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                      {[0, 20, 50, 100, 200].map((amt) => (
                        <button
                          key={amt}
                          type="button"
                          onClick={() => setTipPreset(amt)}
                          className={`min-h-[40px] px-2 py-1.5 rounded-xl border text-xs font-mono font-bold tabular-nums transition-colors cursor-pointer ${
                            tipPreset === amt
                              ? 'border-slate-900 bg-slate-900 text-white'
                              : 'border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100'
                          }`}
                        >
                          {amt === 0 ? 'No Tip' : `NPR ${amt}`}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => setTipPreset('custom')}
                        className={`min-h-[40px] px-2 py-1.5 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                          tipPreset === 'custom'
                            ? 'border-slate-900 bg-slate-900 text-white'
                            : 'border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100'
                        }`}
                      >
                        Custom
                      </button>
                    </div>

                    {tipPreset === 'custom' && (
                      <div className="relative pt-1">
                        <span className="absolute left-3.5 top-1/2 -translate-y-1/2 pt-1 text-xs font-bold text-slate-500 font-mono">
                          NPR
                        </span>
                        <input
                          type="number"
                          min={0}
                          max={50000}
                          value={customTip}
                          onChange={(e) => setCustomTip(e.target.value)}
                          placeholder={t.customTipLabel}
                          className="w-full min-h-[42px] pl-12 pr-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm font-mono font-bold tabular-nums text-slate-900 focus:bg-white focus:outline-none focus:border-rose-500"
                        />
                      </div>
                    )}
                  </div>

                  <div className="rounded-xl bg-slate-50 border border-slate-200 px-4 py-3 flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-700">
                      {t.totalWithTipLabel}
                    </span>
                    <span className="font-mono font-extrabold text-sm tabular-nums text-slate-900">
                      {formatNPR(
                        (ride.agreedFareNPR ?? ride.customerOfferNPR) +
                          resolvedTipAmount
                      )}
                    </span>
                  </div>

                  <button
                    type="submit"
                    disabled={submittingReview}
                    className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-emerald-700 text-white text-sm font-bold hover:bg-emerald-800 transition-colors disabled:opacity-60 cursor-pointer"
                  >
                    {submittingReview ? t.submittingRatingBtn : t.submitRatingBtn}
                  </button>
                </form>
              )}
            </section>
          )}

          {/* Status & Route Card */}
          <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-xs text-slate-500 font-mono tabular-nums">
                  Ride ID: {ride.rideId}
                </p>
                <h2 className="text-lg font-extrabold text-slate-900 mt-0.5">
                  {t.statusLabels[ride.status]}
                </h2>
              </div>
              <div className="text-right">
                <p className="text-xs text-slate-500">{t.ridePinLabel}</p>
                <p className="text-lg font-mono font-extrabold tabular-nums text-rose-700">
                  {pin}
                </p>
              </div>
            </div>

            {ride.status === 'scheduled' ? (
              <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3.5 flex items-start gap-3">
                <CalendarClock className="w-5 h-5 text-amber-800 shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <p className="text-xs font-bold text-amber-950">
                    {t.scheduledForLabel}:{' '}
                    {toDateValue(ride.scheduledAt)?.toLocaleString('en-NP', {
                      weekday: 'short',
                      month: 'short',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    }) ?? 'Pending timestamp'}
                  </p>
                  <p className="text-xs text-amber-900/90 leading-relaxed">
                    Saved in Firestore. You can update the pickup time, request a driver early, or cancel before dispatch.
                  </p>
                </div>
              </div>
            ) : ride.status !== 'cancelled' ? (
              <div className="space-y-2">
                <div className="grid grid-cols-5 gap-1.5">
                  {STATUS_ORDER.map((step, idx) => {
                    const active = idx <= currentIdx;
                    return (
                      <div key={step} className="space-y-1.5">
                        <div
                          className={`h-1.5 rounded-full ${
                            active ? 'bg-rose-600' : 'bg-slate-200'
                          }`}
                        />
                        <p
                          className={`text-[10px] leading-tight truncate ${
                            active ? 'font-bold text-slate-900' : 'text-slate-400'
                          }`}
                        >
                          {t.statusLabels[step]}
                        </p>
                      </div>
                    );
                  })}
                </div>
                {toDateValue(ride.scheduledAt) && (
                  <p className="text-[11px] text-slate-500 inline-flex items-center gap-1.5">
                    <CalendarClock className="w-3.5 h-3.5" />
                    <span>
                      {t.scheduledForLabel}:{' '}
                      {toDateValue(ride.scheduledAt)?.toLocaleString('en-NP', {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </p>
                )}
              </div>
            ) : (
              <div className="rounded-xl bg-slate-100 border border-slate-200 px-4 py-3 flex items-center gap-2 text-xs text-slate-700">
                <XCircle className="w-4 h-4 text-slate-600 shrink-0" />
                <span>This ride request was cancelled.</span>
              </div>
            )}

            <div className="space-y-3 pt-2 border-t border-slate-100">
              <div className="flex items-start gap-2.5">
                <MapPin className="w-4 h-4 text-slate-900 mt-0.5 shrink-0" />
                <div>
                  <p className="text-xs font-semibold text-slate-500">
                    Source (Customer Pickup)
                  </p>
                  <p className="text-sm font-semibold text-slate-900">
                    {ride.pickupAddress}
                  </p>
                  <p className="text-[11px] font-mono tabular-nums text-slate-500">
                    {ride.pickupLat.toFixed(5)}, {ride.pickupLng.toFixed(5)}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <Navigation className="w-4 h-4 text-rose-600 mt-0.5 shrink-0" />
                <div>
                  <p className="text-xs font-semibold text-slate-500">Destination</p>
                  <p className="text-sm font-semibold text-slate-900">
                    {ride.destinationAddress}
                  </p>
                  <p className="text-[11px] font-mono tabular-nums text-slate-500">
                    {ride.destinationLat.toFixed(5)}, {ride.destinationLng.toFixed(5)}
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3 pt-3 border-t border-slate-100 text-xs">
              <div>
                <p className="text-slate-500">Vehicle</p>
                <p className="font-bold text-slate-900 capitalize mt-0.5">
                  {ride.vehicleType}
                </p>
              </div>
              <div>
                <p className="text-slate-500">{t.offeredFare}</p>
                <p className="font-mono font-bold tabular-nums text-slate-900 mt-0.5">
                  {formatNPR(ride.customerOfferNPR)}
                </p>
              </div>
              <div>
                <p className="text-slate-500">{t.agreedFare}</p>
                <p className="font-mono font-bold tabular-nums text-rose-700 mt-0.5">
                  {ride.agreedFareNPR !== null
                    ? formatNPR(ride.agreedFareNPR)
                    : 'Pending'}
                </p>
              </div>
            </div>

            {ride.customerNote && (
              <div className="rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 text-xs text-slate-700">
                <span className="font-semibold">Note:</span> {ride.customerNote}
              </div>
            )}

            {ride.status === 'scheduled' && (
              <div className="space-y-3 pt-1">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={dispatchingNow}
                    onClick={handleDispatchNow}
                    className="min-h-[44px] px-4 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 transition-colors disabled:opacity-60 cursor-pointer"
                  >
                    {dispatchingNow ? 'Requesting Driver...' : t.requestDriverNowBtn}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const d = toDateValue(ride.scheduledAt);
                      if (d) setRescheduleInput(toLocalInputStr(d));
                      setReschedulingOpen((open) => !open);
                    }}
                    className="min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-slate-800 text-xs font-bold hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    {t.rescheduleBtn}
                  </button>
                </div>

                {reschedulingOpen && (
                  <form
                    onSubmit={handleRescheduleSubmit}
                    className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2.5"
                  >
                    <label
                      htmlFor="reschedule-datetime"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      {t.scheduleDateTimeLabel}
                    </label>
                    <input
                      id="reschedule-datetime"
                      type="datetime-local"
                      required
                      min={toLocalInputStr(new Date(Date.now() + 5 * 60_000))}
                      max={toLocalInputStr(new Date(Date.now() + 30 * 24 * 60 * 60 * 1000))}
                      value={rescheduleInput}
                      onChange={(e) => setRescheduleInput(e.target.value)}
                      className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm font-mono tabular-nums text-slate-900 focus:outline-none focus:border-rose-500"
                    />
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setReschedulingOpen(false)}
                        className="min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-200 cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={savingSchedule}
                        className="min-h-[36px] px-3.5 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-bold hover:bg-rose-700 disabled:opacity-60 cursor-pointer"
                      >
                        {savingSchedule ? 'Saving...' : t.saveNewTimeBtn}
                      </button>
                    </div>
                  </form>
                )}

                <button
                  type="button"
                  disabled={cancelling}
                  onClick={handleCancel}
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-rose-300 bg-rose-50 text-rose-800 text-sm font-bold hover:bg-rose-100 transition-colors disabled:opacity-60 cursor-pointer"
                >
                  {cancelling ? 'Cancelling...' : t.cancelRideBtn}
                </button>
              </div>
            )}

            {ride.status === 'searching' && (
              <button
                type="button"
                disabled={cancelling}
                onClick={handleCancel}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-rose-300 bg-rose-50 text-rose-800 text-sm font-bold hover:bg-rose-100 transition-colors disabled:opacity-60 cursor-pointer"
              >
                {cancelling ? 'Cancelling...' : t.cancelRideBtn}
              </button>
            )}
          </section>

          {/* Driver Matching Card (no invented driver!) */}
          <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-bold text-slate-900">
                {t.driverDetailsTitle}
              </h3>
              <span className="text-xs text-slate-500 inline-flex items-center gap-1">
                <ShieldCheck className="w-4 h-4 text-emerald-700" />
                Firestore Live Sync
              </span>
            </div>

            {!ride.driverId ? (
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 text-xs text-slate-600 leading-relaxed">
                {ride.status === 'cancelled'
                  ? 'Ride was cancelled before a driver accepted.'
                  : ride.status === 'scheduled'
                  ? 'This ride is scheduled for a future pickup time. Driver matching begins when dispatched or when you tap "Request Driver Now".'
                  : t.waitingForDriver}
              </div>
            ) : driverError ? (
              <div className="rounded-xl bg-rose-50 border border-rose-200 p-4 text-xs text-rose-900">
                {driverError}
              </div>
            ) : !driver ? (
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 text-xs text-slate-600">
                Driver assigned ({ride.driverId}). Loading driver details...
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <p className="text-base font-extrabold text-slate-900">
                      {driver.name}
                    </p>
                    <p className="text-xs text-slate-600 mt-0.5">
                      <span className="capitalize">{driver.vehicleType}</span>
                      <span aria-hidden="true" className="mx-1.5">·</span>
                      <span className="font-mono font-semibold text-slate-800">
                        {driver.vehicleNumber}
                      </span>
                      {typeof driver.rating === 'number' && (
                        <>
                          <span aria-hidden="true" className="mx-1.5">·</span>
                          <span className="inline-flex items-center gap-1 font-mono tabular-nums text-amber-700">
                            <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                            {driver.rating.toFixed(1)}
                          </span>
                        </>
                      )}
                    </p>
                  </div>

                  {driver.phone && (
                    <a
                      href={`tel:${driver.phone}`}
                      className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 inline-flex items-center gap-2 whitespace-nowrap"
                    >
                      <PhoneCall className="w-4 h-4" />
                      {t.callDriverBtn}
                    </a>
                  )}
                </div>

                <div className="text-xs text-emerald-800 inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>
                    Share pickup PIN <strong className="font-mono">{pin}</strong> only when boarding.
                  </span>
                </div>
              </div>
            )}
          </section>

          {/* End-to-End Encrypted Ride Chat */}
          <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-bold text-slate-900 inline-flex items-center gap-2">
                <Lock className="w-4 h-4 text-emerald-700" />
                {t.encryptedChatTitle}
              </h3>
              <span className="text-[11px] font-mono text-slate-500">
                ECDH P-256 · AES-GCM
              </span>
            </div>

            {!ride.driverId ? (
              <p className="text-xs text-slate-500">
                Encrypted messaging activates automatically once a driver accepts your ride.
              </p>
            ) : (
              <>
                <div className="max-h-56 overflow-y-auto space-y-2 rounded-xl bg-slate-50 border border-slate-200 p-3">
                  {messages.length === 0 ? (
                    <p className="text-xs text-slate-500 text-center py-4">
                      No messages yet. Say hello safely with end-to-end encryption.
                    </p>
                  ) : (
                    messages.map((m) => {
                      const isMine = m.senderId === uid;
                      return (
                        <div
                          key={m.messageId}
                          className={`flex ${isMine ? 'justify-end' : 'justify-start'}`}
                        >
                          <div
                            className={`max-w-[82%] rounded-xl px-3.5 py-2 text-xs leading-relaxed ${
                              isMine
                                ? 'bg-slate-900 text-white'
                                : 'bg-white border border-slate-200 text-slate-900'
                            }`}
                          >
                            <p>{m.plaintext}</p>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                {canChat && (
                  <form onSubmit={handleSendChat} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={chatText}
                      onChange={(e) => setChatText(e.target.value)}
                      placeholder={t.chatPlaceholder}
                      className="flex-1 min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-900 focus:bg-white focus:outline-none focus:border-rose-500"
                    />
                    <button
                      type="submit"
                      disabled={sendingMsg || !chatText.trim()}
                      className="min-h-[44px] px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold hover:bg-rose-700 inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                    >
                      <Send className="w-3.5 h-3.5" />
                      {t.sendBtn}
                    </button>
                  </form>
                )}
              </>
            )}
          </section>
        </div>

        <div className="lg:col-span-6">
          <RideMapPanel
            t={t}
            lang={lang}
            pickup={{
              address: ride.pickupAddress,
              lat: ride.pickupLat,
              lng: ride.pickupLng,
            }}
            destination={{
              address: ride.destinationAddress,
              lat: ride.destinationLat,
              lng: ride.destinationLng,
            }}
            interactive={false}
          />
        </div>
      </div>
    </div>
  );
}
