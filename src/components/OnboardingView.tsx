import { ArrowRight, Globe, Lock, MapPin, ShieldCheck } from 'lucide-react';
import type { TranslationStrings } from '../i18n';
import type { AppLanguage } from '../types';

interface OnboardingViewProps {
  t: TranslationStrings;
  lang: AppLanguage;
  onToggleLang: () => void;
  onGetStarted: () => void;
}

export function OnboardingView({
  t,
  lang,
  onToggleLang,
  onGetStarted,
}: OnboardingViewProps) {
  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="w-full max-w-6xl mx-auto px-6 py-4 flex items-center justify-between gap-8">
        <span className="text-lg font-extrabold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
          {t.brandName}
        </span>
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onToggleLang}
            className="min-h-[40px] px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Globe className="w-4 h-4" />
            {lang === 'en' ? 'नेपाली' : 'English'}
          </button>
        </div>
      </header>

      <main className="flex-1 w-full max-w-6xl mx-auto px-6 py-6 lg:py-12 grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
          <div className="flex items-center gap-3">
            <img
              src="/src/assets/images/nepal_ride_logo_1797241324209.jpg"
              alt="Nepal Ride emblem"
              referrerPolicy="no-referrer"
              className="w-12 h-12 rounded-xl border border-slate-200 object-cover bg-white"
            />
            <div className="text-xs text-slate-500 font-medium">
              <span>{t.brandSubtitle}</span>
              <span aria-hidden="true" className="mx-2">·</span>
              <span>NPR Fare Transparency</span>
            </div>
          </div>

          <h1
            className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-slate-900 leading-tight"
            style={{ textWrap: 'balance' }}
          >
            {t.onboardingTitle1}
          </h1>

          <p className="text-base text-slate-600 leading-relaxed max-w-xl">
            {t.onboardingDesc1}
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
            <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2">
              <div className="w-9 h-9 rounded-xl bg-rose-50 text-rose-700 flex items-center justify-center">
                <MapPin className="w-5 h-5" />
              </div>
              <h2 className="text-sm font-bold text-slate-900">
                Real GPS &amp; Fare Offers
              </h2>
              <p className="text-xs text-slate-600 leading-relaxed">
                Pick Bike or Car, verify pickup coordinates via GPS, and set your NPR offer.
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2">
              <div className="w-9 h-9 rounded-xl bg-slate-100 text-slate-900 flex items-center justify-center">
                <Lock className="w-5 h-5" />
              </div>
              <h2 className="text-sm font-bold text-slate-900">
                {t.onboardingTitle2}
              </h2>
              <p className="text-xs text-slate-600 leading-relaxed">
                {t.onboardingDesc2}
              </p>
            </div>
          </div>

          <div className="pt-2 flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={onGetStarted}
              className="min-h-[48px] px-7 py-3 rounded-xl bg-rose-600 text-white text-sm font-bold hover:bg-rose-700 active:scale-[0.99] transition-all inline-flex items-center gap-2.5 shadow-sm cursor-pointer whitespace-nowrap"
            >
              {t.getStarted}
              <ArrowRight className="w-4 h-4" />
            </button>
            <div className="inline-flex items-center gap-2 text-xs text-slate-500">
              <ShieldCheck className="w-4 h-4 text-slate-700" />
              <span>Shared Firestore &amp; ECDH P-256 E2EE</span>
            </div>
          </div>
        </div>

        <div className="lg:col-span-6 flex">
          <div className="relative w-full min-h-[300px] lg:h-full rounded-3xl overflow-hidden border border-slate-200 bg-slate-200">
            <img
              src="/src/assets/images/onboarding_kathmandu_1797241324637.jpg"
              alt="Kathmandu Valley commute with motorbike and car beneath the Himalayas"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-slate-950/20 to-transparent flex flex-col justify-end p-6 text-white">
              <p className="text-xs font-medium text-slate-200 mb-1">
                Kathmandu Valley · Pokhara · Lalitpur · Bhaktapur
              </p>
              <p className="text-lg font-bold">
                Built for daily commuters across Nepal
              </p>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
