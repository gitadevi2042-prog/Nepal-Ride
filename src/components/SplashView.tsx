import type { TranslationStrings } from '../i18n';

interface SplashViewProps {
  t: TranslationStrings;
}

export function SplashView({ t }: SplashViewProps) {
  return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6">
      <div className="flex flex-col items-center text-center max-w-sm">
        <div className="w-20 h-20 rounded-2xl bg-white border border-slate-200 shadow-sm flex items-center justify-center overflow-hidden mb-5">
          <img
            src="/src/assets/images/nepal_ride_logo_1797241324209.jpg"
            alt="Nepal Ride logo"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        </div>
        <p className="text-xs font-semibold tracking-[0.2em] text-rose-700 mb-1">
          {t.brandSubtitle}
        </p>
        <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 mb-3">
          {t.brandName}
        </h1>
        <p className="text-sm text-slate-600 mb-6">{t.loadingApp}</p>
        <div className="w-40 h-1 bg-slate-200 rounded-full overflow-hidden">
          <div className="h-full w-1/2 bg-rose-600 rounded-full animate-pulse" />
        </div>
      </div>
    </div>
  );
}
