import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  CalendarClock,
  ExternalLink,
  Globe,
  RotateCcw,
  Search,
  Send,
  Sparkles,
} from 'lucide-react';
import { formatNPR, type TranslationStrings } from '../i18n';
import { toDateValue } from '../services/rideRepository';
import type { AppLanguage, BookingDraft, RideDocument } from '../types';

interface AssistantViewProps {
  t: TranslationStrings;
  lang: AppLanguage;
  uid: string;
  customerName: string;
  rides: RideDocument[];
  onApplyBookingDraft: (draft: BookingDraft) => void;
}

interface GroundingSource {
  title: string;
  uri: string;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  sources?: GroundingSource[];
  bookingDraft?: BookingDraft;
}

const SUGGESTED_QUESTIONS = [
  'Help me book a ride from Thamel Chowk to Tribhuvan Airport tomorrow at 7:30 AM by car',
  'What is the current traffic or weather update in Kathmandu today?',
  'Check my active or scheduled rides and recommend next steps',
  'My ride is searching or GPS failed — help me troubleshoot step by step',
];

function getStorageKey(uid: string): string {
  return `nepal_ride_assistant_v1_${uid}`;
}

export function AssistantView({
  t,
  lang,
  uid,
  customerName,
  rides,
  onApplyBookingDraft,
}: AssistantViewProps) {
  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    try {
      const raw = localStorage.getItem(getStorageKey(uid));
      if (!raw) return [];
      const parsed = JSON.parse(raw) as unknown;
      return Array.isArray(parsed) ? (parsed as ChatMessage[]).slice(-40) : [];
    } catch {
      return [];
    }
  });
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scrollAnchorRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(getStorageKey(uid), JSON.stringify(messages.slice(-40)));
    } catch {
      // Ignore storage quota errors
    }
  }, [messages, uid]);

  useEffect(() => {
    scrollAnchorRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, loading]);

  const rideContextSummary = useMemo(() => {
    return rides.slice(0, 5).map((r) => ({
      rideId: r.rideId,
      status: r.status,
      pickupAddress: r.pickupAddress,
      destinationAddress: r.destinationAddress,
      vehicleType: r.vehicleType,
      customerOfferNPR: r.customerOfferNPR,
      agreedFareNPR: r.agreedFareNPR,
      scheduledAt: toDateValue(r.scheduledAt)?.toISOString() ?? null,
    }));
  }, [rides]);

  const askQuestion = async (questionText: string) => {
    const trimmed = questionText.trim();
    if (!trimmed || loading) return;

    setError(null);
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: trimmed,
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');
    setLoading(true);

    try {
      const res = await fetch('/api/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: trimmed,
          lang,
          history: messages.slice(-20).map((m) => ({ role: m.role, text: m.text })),
          context: {
            customerName,
            localDateTime: new Date().toLocaleString(),
            rides: rideContextSummary,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Assistant request failed.');
      }
      setMessages([
        ...nextHistory,
        {
          id: `m-${Date.now()}`,
          role: 'model',
          text: data.answer,
          sources: Array.isArray(data.sources) ? data.sources : [],
          bookingDraft: data.bookingDraft ?? undefined,
        },
      ]);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not reach the Search-grounded assistant.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleClearChat = () => {
    setMessages([]);
    setError(null);
    try {
      localStorage.removeItem(getStorageKey(uid));
    } catch {
      // Ignore storage errors
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void askQuestion(input);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <section className="lg:col-span-8 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 flex flex-col min-h-[560px]">
        <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-100">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-700 flex items-center justify-center shrink-0">
              <Search className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-slate-900">
                {t.assistantTitle}
              </h2>
              <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                {t.assistantSubtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="text-xs text-slate-500 inline-flex items-center gap-1">
              <Globe className="w-3.5 h-3.5" />
              Search + Memory
            </span>
            {messages.length > 0 && (
              <button
                type="button"
                onClick={handleClearChat}
                className="min-h-[34px] px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700 hover:bg-slate-100 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>New Chat</span>
              </button>
            )}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto py-4 space-y-4 max-h-[460px]">
          {messages.length === 0 ? (
            <div className="py-10 text-center space-y-3">
              <div className="w-11 h-11 rounded-2xl bg-slate-100 text-slate-700 flex items-center justify-center mx-auto">
                <Sparkles className="w-5 h-5" />
              </div>
              <p className="text-sm font-bold text-slate-900">
                Context-Aware Nepal Ride Support &amp; Multi-Step Booking
              </p>
              <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
                I remember your conversation across steps, see your active or scheduled rides, check live web conditions, and can prepare booking drafts directly for your trip form.
              </p>
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex ${
                  msg.role === 'user' ? 'justify-end' : 'justify-start'
                }`}
              >
                <div
                  className={`max-w-[88%] rounded-2xl px-4 py-3 text-sm leading-relaxed space-y-3 ${
                    msg.role === 'user'
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-50 border border-slate-200 text-slate-900'
                  }`}
                >
                  <p className="whitespace-pre-wrap">{msg.text}</p>

                  {msg.bookingDraft && (
                    <div className="rounded-xl bg-white border border-rose-200 p-3.5 space-y-2.5 text-xs">
                      <p className="font-bold text-rose-800 inline-flex items-center gap-1.5">
                        <CalendarClock className="w-4 h-4" />
                        <span>Prepared Booking Draft</span>
                      </p>
                      <div className="space-y-1 text-slate-700">
                        {msg.bookingDraft.pickupAddress && (
                          <p>
                            <span className="font-semibold">Pickup:</span>{' '}
                            {msg.bookingDraft.pickupAddress}
                          </p>
                        )}
                        {msg.bookingDraft.destinationAddress && (
                          <p>
                            <span className="font-semibold">Destination:</span>{' '}
                            {msg.bookingDraft.destinationAddress}
                          </p>
                        )}
                        <p className="flex flex-wrap gap-3">
                          {msg.bookingDraft.vehicleType && (
                            <span>
                              <span className="font-semibold">Vehicle:</span>{' '}
                              <span className="capitalize">
                                {msg.bookingDraft.vehicleType}
                              </span>
                            </span>
                          )}
                          {typeof msg.bookingDraft.customerOfferNPR === 'number' && (
                            <span className="font-mono font-bold">
                              {formatNPR(msg.bookingDraft.customerOfferNPR)}
                            </span>
                          )}
                          {msg.bookingDraft.scheduledAtIso && (
                            <span className="font-mono text-amber-800">
                              Scheduled: {msg.bookingDraft.scheduledAtIso}
                            </span>
                          )}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onApplyBookingDraft(msg.bookingDraft!)}
                        className="w-full min-h-[38px] px-3 py-2 rounded-lg bg-rose-600 text-white text-xs font-bold hover:bg-rose-700 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <span>Load Into Booking Form</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  {msg.sources && msg.sources.length > 0 && (
                    <div className="pt-2 border-t border-slate-200 space-y-1.5">
                      <p className="text-[11px] font-bold text-slate-600">
                        Verified Web Sources
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {msg.sources.map((src) => (
                          <a
                            key={src.uri}
                            href={src.uri}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-medium text-rose-700 hover:underline bg-white border border-slate-200 rounded-lg px-2.5 py-1 max-w-xs truncate"
                          >
                            <span className="truncate">{src.title}</span>
                            <ExternalLink className="w-3 h-3 shrink-0" />
                          </a>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ))
          )}

          {loading && (
            <div className="text-xs text-slate-500 px-2">
              Thinking with conversation memory &amp; live context...
            </div>
          )}
          <div ref={scrollAnchorRef} />
        </div>

        {error && (
          <div className="mb-3 rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs text-rose-900">
            {error}
          </div>
        )}

        <form
          onSubmit={handleSubmit}
          className="pt-3 border-t border-slate-100 flex items-center gap-2"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={t.assistantPlaceholder}
            className="flex-1 min-h-[46px] px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="min-h-[46px] px-5 py-2.5 rounded-xl bg-rose-600 text-white text-sm font-bold hover:bg-rose-700 inline-flex items-center gap-2 disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            <Send className="w-4 h-4" />
            <span>{t.sendBtn}</span>
          </button>
        </form>
      </section>

      <aside className="lg:col-span-4 space-y-5">
        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
          <h3 className="text-base font-bold text-slate-900">Active Context</h3>
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 text-xs text-slate-700 space-y-1.5">
            <p>
              <span className="font-semibold text-slate-900">Account:</span>{' '}
              {customerName}
            </p>
            <p>
              <span className="font-semibold text-slate-900">Rides in Context:</span>{' '}
              <span className="font-mono tabular-nums">{rideContextSummary.length}</span>
            </p>
            <p>
              <span className="font-semibold text-slate-900">Conversation Memory:</span>{' '}
              <span className="font-mono tabular-nums">{messages.length}</span> messages saved
            </p>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <h3 className="text-base font-bold text-slate-900">Quick Prompts</h3>
          <div className="space-y-2">
            {SUGGESTED_QUESTIONS.map((q) => (
              <button
                key={q}
                type="button"
                disabled={loading}
                onClick={() => void askQuestion(q)}
                className="w-full p-3.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-left text-xs font-medium text-slate-800 leading-relaxed transition-colors cursor-pointer disabled:opacity-50"
              >
                {q}
              </button>
            ))}
          </div>
        </div>
      </aside>
    </div>
  );
}
