import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Globe,
  KeyRound,
  LogOut,
  PhoneCall,
  RefreshCw,
  ShieldCheck,
  User as UserIcon,
} from 'lucide-react';
import type { TranslationStrings } from '../i18n';
import { ensureUserKeyPair } from '../services/crypto';
import { logoutCustomer, updateCustomerProfile } from '../services/authRepository';
import { FIREBASE_PROJECT_ID, FIRESTORE_DATABASE_ID } from '../services/firebase';
import type { AppLanguage, CustomerProfile } from '../types';

interface ProfileViewProps {
  t: TranslationStrings;
  lang: AppLanguage;
  onToggleLang: () => void;
  profile: CustomerProfile;
  onProfileUpdated: (updated: CustomerProfile) => void;
}

export function ProfileView({
  t,
  lang,
  onToggleLang,
  profile,
  onProfileUpdated,
}: ProfileViewProps) {
  const [name, setName] = useState(profile.name);
  const [phone, setPhone] = useState(profile.phone);
  const [saving, setSaving] = useState(false);
  const [rotating, setRotating] = useState(false);
  const [fingerprint, setFingerprint] = useState<string>('Generating...');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setName(profile.name);
    setPhone(profile.phone);
  }, [profile.name, profile.phone]);

  useEffect(() => {
    let mounted = true;
    ensureUserKeyPair(profile.uid)
      .then((res) => {
        if (mounted) setFingerprint(res.fingerprint);
      })
      .catch(() => {
        if (mounted) setFingerprint('WebCrypto unavailable');
      });
    return () => {
      mounted = false;
    };
  }, [profile.uid]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);

    if (!name.trim()) {
      setError('Name cannot be empty.');
      return;
    }
    setSaving(true);
    try {
      await updateCustomerProfile(profile.uid, { name, phone });
      onProfileUpdated({
        ...profile,
        name: name.trim(),
        phone: phone.trim(),
      });
      setFeedback('Profile saved to Cloud Firestore.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleRotateKeys = async () => {
    setRotating(true);
    setError(null);
    setFeedback(null);
    try {
      const next = await ensureUserKeyPair(profile.uid, true);
      await updateCustomerProfile(profile.uid, {
        name: name.trim() || profile.name,
        phone: phone.trim(),
        publicKey: next.publicKeyBase64,
      });
      setFingerprint(next.fingerprint);
      onProfileUpdated({
        ...profile,
        publicKey: next.publicKeyBase64,
      });
      setFeedback('ECDH P-256 encryption keys rotated and synced.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not rotate encryption keys.');
    } finally {
      setRotating(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <section className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-rose-50 text-rose-700 flex items-center justify-center">
              <UserIcon className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">{t.profileTitle}</h2>
              <p className="text-xs text-slate-500">
                <span>Role: {profile.role}</span>
                <span aria-hidden="true" className="mx-1.5">·</span>
                <span>{profile.isActive ? 'Active Account' : 'Inactive'}</span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onToggleLang}
            className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700 hover:bg-slate-100 inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
          >
            <Globe className="w-4 h-4" />
            {lang === 'en' ? 'Switch to नेपाली' : 'Switch to English'}
          </button>
        </div>

        {error && (
          <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs text-rose-900">
            {error}
          </div>
        )}
        {feedback && (
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs text-emerald-900 inline-flex items-center gap-2 w-full">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{feedback}</span>
          </div>
        )}

        <form onSubmit={handleSave} className="space-y-4">
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-slate-700">
              {t.fullNameLabel}
            </span>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-slate-700">
              {t.emailLabel}
            </span>
            <input
              type="email"
              disabled
              value={profile.email}
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-100 text-sm text-slate-500 cursor-not-allowed"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-slate-700">
              {t.phoneLabel}
            </span>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+977 98XXXXXXXX"
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-900 font-mono tabular-nums focus:bg-white focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500"
            />
          </label>

          <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-rose-600 text-white text-sm font-bold hover:bg-rose-700 transition-colors disabled:opacity-60 cursor-pointer whitespace-nowrap"
            >
              {saving ? 'Saving...' : t.saveProfile}
            </button>

            <button
              type="button"
              onClick={() => void logoutCustomer()}
              className="min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-800 text-sm font-semibold hover:bg-slate-50 inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <LogOut className="w-4 h-4" />
              {t.signOut}
            </button>
          </div>
        </form>
      </section>

      <aside className="lg:col-span-5 space-y-6">
        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-emerald-700 shrink-0" />
            <h3 className="text-base font-bold text-slate-900">
              {t.securityCenterTitle}
            </h3>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            Ride chat messages are encrypted in your browser using ECDH P-256 key agreement and AES-256-GCM before being written to Cloud Firestore. Private keys remain in your browser keystore.
          </p>
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-1">
            <p className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
              <KeyRound className="w-3.5 h-3.5 text-slate-500" />
              {t.keyFingerprintLabel}
            </p>
            <p className="text-xs font-mono tabular-nums text-slate-900 break-all">
              {fingerprint}
            </p>
          </div>
          <button
            type="button"
            disabled={rotating}
            onClick={handleRotateKeys}
            className="w-full min-h-[42px] px-4 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-50 inline-flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${rotating ? 'animate-spin' : ''}`} />
            {t.rotateKeysBtn}
          </button>

          <div className="pt-3 border-t border-slate-100 text-xs text-slate-500 space-y-1">
            <p className="font-semibold text-slate-700">Shared Firebase Backend</p>
            <p className="font-mono break-all">Project: {FIREBASE_PROJECT_ID}</p>
            <p className="font-mono break-all">Database: {FIRESTORE_DATABASE_ID}</p>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
          <h3 className="text-base font-bold text-slate-900">{t.emergencyTitle}</h3>
          <div className="grid grid-cols-3 gap-2.5">
            <a
              href="tel:100"
              className="min-h-[48px] rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 flex flex-col items-center justify-center text-center hover:bg-rose-100 transition-colors"
            >
              <PhoneCall className="w-4 h-4 text-rose-700 mb-1" />
              <span className="text-xs font-bold text-rose-900 font-mono">100</span>
              <span className="text-[11px] text-rose-700">Police</span>
            </a>
            <a
              href="tel:102"
              className="min-h-[48px] rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 flex flex-col items-center justify-center text-center hover:bg-slate-100 transition-colors"
            >
              <PhoneCall className="w-4 h-4 text-slate-700 mb-1" />
              <span className="text-xs font-bold text-slate-900 font-mono">102</span>
              <span className="text-[11px] text-slate-600">Ambulance</span>
            </a>
            <a
              href="tel:103"
              className="min-h-[48px] rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 flex flex-col items-center justify-center text-center hover:bg-slate-100 transition-colors"
            >
              <PhoneCall className="w-4 h-4 text-slate-700 mb-1" />
              <span className="text-xs font-bold text-slate-900 font-mono">103</span>
              <span className="text-[11px] text-slate-600">Traffic</span>
            </a>
          </div>
        </div>
      </aside>
    </div>
  );
}
