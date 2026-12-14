import { useEffect, useRef, useState } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  CalendarClock,
  Clock,
  Globe,
  MapPin,
  Mic,
  Search,
  Star,
  User as UserIcon,
} from 'lucide-react';
import { ActiveRideView } from './components/ActiveRideView';
import { AssistantView } from './components/AssistantView';
import { AuthView } from './components/AuthView';
import { BookingHomeView } from './components/BookingHomeView';
import { OnboardingView } from './components/OnboardingView';
import { ProfileView } from './components/ProfileView';
import { RideHistoryView } from './components/RideHistoryView';
import { SplashView } from './components/SplashView';
import { VoiceLiveView } from './components/VoiceLiveView';
import { translations } from './i18n';
import { ensureAndLoadCustomerProfile } from './services/authRepository';
import { auth, testFirestoreConnection } from './services/firebase';
import { subscribeToCustomerRides, toDateValue } from './services/rideRepository';
import type {
  AppLanguage,
  AppTab,
  BookingDraft,
  CustomerProfile,
  RideDocument,
} from './types';

export default function App() {
  const [lang, setLang] = useState<AppLanguage>(() => {
    const saved = localStorage.getItem('nepal_ride_lang');
    return saved === 'ne' ? 'ne' : 'en';
  });
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<CustomerProfile | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);

  const [seenOnboarding, setSeenOnboarding] = useState<boolean>(() => {
    return localStorage.getItem('nepal_ride_onboarded') === '1';
  });

  const [activeTab, setActiveTab] = useState<AppTab>('home');
  const [rides, setRides] = useState<RideDocument[]>([]);
  const [ridesLoading, setRidesLoading] = useState(false);
  const [ridesError, setRidesError] = useState<string | null>(null);
  const [selectedRide, setSelectedRide] = useState<RideDocument | null>(null);
  const [draftBooking, setDraftBooking] = useState<BookingDraft | null>(null);
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState(false);
  const trackedActiveRideIdRef = useRef<string | null>(null);

  const t = translations[lang];

  const toggleLanguage = () => {
    const next: AppLanguage = lang === 'en' ? 'ne' : 'en';
    setLang(next);
    localStorage.setItem('nepal_ride_lang', next);
  };

  useEffect(() => {
    const onQuotaExceeded = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  useEffect(() => {
    void testFirestoreConnection();
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (!user) {
        setProfile(null);
        setRides([]);
        setSelectedRide(null);
        setAuthReady(true);
        return;
      }

      try {
        const loaded = await ensureAndLoadCustomerProfile(user);
        setProfile(loaded);
        setProfileError(null);
      } catch (err) {
        setProfileError(
          err instanceof Error ? err.message : 'Unable to load customer profile.'
        );
      } finally {
        setAuthReady(true);
      }
    });
    return unsub;
  }, []);

  const uid = firebaseUser?.uid;
  useEffect(() => {
    if (!authReady || !uid) return;
    setRidesLoading(true);
    const unsub = subscribeToCustomerRides(
      uid,
      (list) => {
        setRides(list);
        setRidesLoading(false);
        setRidesError(null);

        const prevActiveId = trackedActiveRideIdRef.current;
        if (prevActiveId) {
          const justCompleted = list.find(
            (r) =>
              r.rideId === prevActiveId &&
              r.status === 'completed' &&
              r.driverRating == null
          );
          if (justCompleted) {
            setSelectedRide(justCompleted);
          }
        }
        const currentOngoing = list.find((r) =>
          ['searching', 'accepted', 'driver_arriving', 'in_progress'].includes(r.status)
        );
        trackedActiveRideIdRef.current = currentOngoing?.rideId ?? null;
      },
      (err) => {
        setRidesError(err.message);
        setRidesLoading(false);
      }
    );
    return unsub;
  }, [authReady, uid]);

  if (!authReady) {
    return <SplashView t={t} />;
  }

  if (!firebaseUser) {
    if (!seenOnboarding) {
      return (
        <OnboardingView
          t={t}
          lang={lang}
          onToggleLang={toggleLanguage}
          onGetStarted={() => {
            localStorage.setItem('nepal_ride_onboarded', '1');
            setSeenOnboarding(true);
          }}
        />
      );
    }
    return (
      <AuthView
        t={t}
        lang={lang}
        onToggleLang={toggleLanguage}
        onBackToOnboarding={() => setSeenOnboarding(false)}
      />
    );
  }

  if (!profile) {
    if (profileError) {
      return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-rose-200 rounded-2xl p-6 space-y-3">
            <h2 className="text-base font-bold text-slate-900">
              Profile Sync Issue
            </h2>
            <p className="text-xs text-rose-800 break-words">{profileError}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold cursor-pointer"
            >
              Retry
            </button>
          </div>
        </div>
      );
    }
    return <SplashView t={t} />;
  }

  const navItems: { id: AppTab; label: string; icon: typeof MapPin }[] = [
    { id: 'home', label: t.navBook, icon: MapPin },
    { id: 'history', label: t.navRides, icon: Clock },
    { id: 'assistant', label: t.navAssistant, icon: Search },
    { id: 'voice', label: t.navVoice, icon: Mic },
    { id: 'profile', label: t.navProfile, icon: UserIcon },
  ];

  const activeOngoingRide = rides.find((r) =>
    ['searching', 'accepted', 'driver_arriving', 'in_progress'].includes(r.status)
  );

  const nextScheduledRide = [...rides]
    .filter((r) => r.status === 'scheduled')
    .sort((a, b) => {
      const ta = toDateValue(a.scheduledAt)?.getTime() ?? Number.MAX_SAFE_INTEGER;
      const tb = toDateValue(b.scheduledAt)?.getTime() ?? Number.MAX_SAFE_INTEGER;
      return ta - tb;
    })[0];

  const unratedCompletedRide = rides.find(
    (r) => r.status === 'completed' && r.driverRating == null
  );

  const mapsApiKey =
    (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined)?.trim() || '';

  const content = (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {gmpQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-8">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setSelectedRide(null);
              setActiveTab('home');
            }}
            className="text-lg font-extrabold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            {t.brandName}
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            {navItems.map((item) => {
              const active = activeTab === item.id && !selectedRide;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setSelectedRide(null);
                    setActiveTab(item.id);
                  }}
                  className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'border-rose-600 text-slate-900 font-semibold'
                      : 'border-transparent hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={toggleLanguage}
              className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5" />
              <span>{lang === 'en' ? 'नेपाली' : 'English'}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 py-6 pb-24 md:pb-10 space-y-6">
        {/* Live ongoing ride banner when browsing other tabs */}
        {activeOngoingRide && !selectedRide && (
          <div className="bg-white border border-rose-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-rose-700">
                {t.statusLabels[activeOngoingRide.status]}
              </p>
              <p className="text-sm font-bold text-slate-900 truncate">
                {activeOngoingRide.pickupAddress} → {activeOngoingRide.destinationAddress}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSelectedRide(activeOngoingRide)}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold hover:bg-rose-700 transition-colors cursor-pointer whitespace-nowrap"
            >
              Track Live Ride
            </button>
          </div>
        )}

        {/* Upcoming scheduled ride banner */}
        {nextScheduledRide && !selectedRide && (
          <div className="bg-white border border-amber-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 flex items-start gap-3">
              <CalendarClock className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-amber-800">
                  {t.upcomingScheduledTitle} ·{' '}
                  {toDateValue(nextScheduledRide.scheduledAt)?.toLocaleString('en-NP', {
                    month: 'short',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  }) ?? ''}
                </p>
                <p className="text-sm font-bold text-slate-900 truncate">
                  {nextScheduledRide.pickupAddress} → {nextScheduledRide.destinationAddress}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSelectedRide(nextScheduledRide)}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
            >
              Manage Scheduled Ride
            </button>
          </div>
        )}

        {/* Completed ride awaiting rating & tip banner */}
        {unratedCompletedRide && !selectedRide && (
          <div className="bg-white border border-emerald-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 flex items-start gap-3">
              <Star className="w-5 h-5 fill-amber-400 text-amber-500 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-emerald-700">
                  {t.statusLabels.completed}
                </p>
                <p className="text-sm font-bold text-slate-900 truncate">
                  {unratedCompletedRide.pickupAddress} → {unratedCompletedRide.destinationAddress}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSelectedRide(unratedCompletedRide)}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-emerald-700 text-white text-xs font-bold hover:bg-emerald-800 transition-colors cursor-pointer whitespace-nowrap"
            >
              {t.rateCompletedBannerBtn}
            </button>
          </div>
        )}

        {selectedRide ? (
          <ActiveRideView
            t={t}
            lang={lang}
            uid={profile.uid}
            initialRide={selectedRide}
            onBack={() => setSelectedRide(null)}
          />
        ) : activeTab === 'home' ? (
          <BookingHomeView
            t={t}
            lang={lang}
            uid={profile.uid}
            rides={rides}
            draftBooking={draftBooking}
            onDraftConsumed={() => setDraftBooking(null)}
            onRideCreated={(created) => setSelectedRide(created)}
            onOpenHistory={() => setActiveTab('history')}
          />
        ) : activeTab === 'history' ? (
          <RideHistoryView
            t={t}
            rides={rides}
            loading={ridesLoading}
            error={ridesError}
            onSelectRide={(ride) => setSelectedRide(ride)}
          />
        ) : activeTab === 'assistant' ? (
          <AssistantView
            t={t}
            lang={lang}
            uid={profile.uid}
            customerName={profile.name}
            rides={rides}
            onApplyBookingDraft={(draft) => {
              setDraftBooking(draft);
              setSelectedRide(null);
              setActiveTab('home');
            }}
          />
        ) : activeTab === 'voice' ? (
          <VoiceLiveView t={t} lang={lang} />
        ) : (
          <ProfileView
            t={t}
            lang={lang}
            onToggleLang={toggleLanguage}
            profile={profile}
            onProfileUpdated={setProfile}
          />
        )}
      </main>

      {/* Mobile Bottom Tab Bar (Thumb Zone) */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200">
        <div className="grid grid-cols-5 h-16">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id && !selectedRide;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setSelectedRide(null);
                  setActiveTab(item.id);
                }}
                className={`min-h-[44px] flex flex-col items-center justify-center gap-1 cursor-pointer ${
                  active ? 'text-rose-600 font-semibold' : 'text-slate-500'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] leading-none truncate max-w-[64px]">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );

  if (mapsApiKey) {
    return (
      <APIProvider
        apiKey={mapsApiKey}
        libraries={['marker', 'routes', 'places']}
        region="NP"
      >
        {content}
      </APIProvider>
    );
  }

  return content;
}
