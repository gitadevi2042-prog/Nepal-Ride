import React, { useEffect, useRef, useState } from 'react';
import { FileAudio, Languages, Mic, MicOff, Upload, Volume2 } from 'lucide-react';
import type { TranslationStrings } from '../i18n';
import type { AppLanguage } from '../types';

interface VoiceLiveViewProps {
  t: TranslationStrings;
  lang: AppLanguage;
}

type VoiceMode = 'assistant' | 'translate' | 'transcribe';

const TARGET_LANGUAGES = [
  { code: 'ne', label: 'Nepali (नेपाली)' },
  { code: 'en', label: 'English' },
  { code: 'hi', label: 'Hindi (हिन्दी)' },
  { code: 'zh', label: 'Chinese (中文)' },
  { code: 'ja', label: 'Japanese (日本語)' },
  { code: 'ko', label: 'Korean (한국어)' },
  { code: 'es', label: 'Spanish (Español)' },
  { code: 'fr', label: 'French (Français)' },
  { code: 'de', label: 'German (Deutsch)' },
];

function float32ToInt16Base64(float32: Float32Array): string {
  const int16 = new Int16Array(float32.length);
  for (let i = 0; i < float32.length; i++) {
    const s = Math.max(-1, Math.min(1, float32[i]));
    int16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  const bytes = new Uint8Array(int16.buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64Int16ToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const int16 = new Int16Array(bytes.buffer);
  const float32 = new Float32Array(int16.length);
  for (let i = 0; i < int16.length; i++) {
    float32[i] = int16[i] / 32768;
  }
  return float32;
}

export function VoiceLiveView({ t, lang }: VoiceLiveViewProps) {
  const [mode, setMode] = useState<VoiceMode>('assistant');
  const [targetLang, setTargetLang] = useState('ne');
  const [connected, setConnected] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [interimText, setInterimText] = useState('');
  const [transcripts, setTranscripts] = useState<
    { id: string; speaker: 'you' | 'gemini' | 'file'; text: string }[]
  >([]);
  const [uploading, setUploading] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const nextStartTimeRef = useRef(0);
  const activeSourcesRef = useRef<AudioBufferSourceNode[]>([]);

  const cleanupSession = () => {
    activeSourcesRef.current.forEach((src) => {
      try {
        src.stop();
      } catch {
        // ignore
      }
    });
    activeSourcesRef.current = [];
    nextStartTimeRef.current = 0;

    if (processorRef.current) {
      processorRef.current.disconnect();
      processorRef.current.onaudioprocess = null;
      processorRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    }
    if (inputCtxRef.current) {
      void inputCtxRef.current.close();
      inputCtxRef.current = null;
    }
    if (outputCtxRef.current) {
      void outputCtxRef.current.close();
      outputCtxRef.current = null;
    }
    if (wsRef.current) {
      if (wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.close();
      }
      wsRef.current = null;
    }
    setConnected(false);
    setConnecting(false);
    setInterimText('');
  };

  useEffect(() => {
    return () => {
      cleanupSession();
    };
  }, []);

  const schedulePcmPlayback = (base64Audio: string) => {
    const ctx = outputCtxRef.current;
    if (!ctx) return;

    const samples = base64Int16ToFloat32(base64Audio);
    const buffer = ctx.createBuffer(1, samples.length, 24000);
    buffer.getChannelData(0).set(samples);

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);

    const now = ctx.currentTime;
    if (nextStartTimeRef.current < now) {
      nextStartTimeRef.current = now + 0.02;
    }
    source.start(nextStartTimeRef.current);
    nextStartTimeRef.current += buffer.duration;

    activeSourcesRef.current.push(source);
    source.onended = () => {
      activeSourcesRef.current = activeSourcesRef.current.filter((s) => s !== source);
    };
  };

  const startSession = async () => {
    if (connected || connecting) return;
    setError(null);
    setConnecting(true);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const inputCtx = new AudioContext({ sampleRate: 16000 });
      const outputCtx = new AudioContext({ sampleRate: 24000 });
      inputCtxRef.current = inputCtx;
      outputCtxRef.current = outputCtx;

      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${proto}//${window.location.host}/live?mode=${mode}&target=${encodeURIComponent(
        targetLang
      )}&lang=${lang}`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data) as {
            ready?: boolean;
            audio?: string;
            interrupted?: boolean;
            interimTranscript?: string;
            inputTranscript?: string;
            outputTranscript?: string;
            error?: string;
          };

          if (msg.error) {
            setError(msg.error);
            cleanupSession();
            return;
          }

          if (msg.ready) {
            setConnecting(false);
            setConnected(true);
            const source = inputCtx.createMediaStreamSource(stream);
            const processor = inputCtx.createScriptProcessor(4096, 1, 1);
            processorRef.current = processor;
            source.connect(processor);
            processor.connect(inputCtx.destination);
            processor.onaudioprocess = (e) => {
              if (ws.readyState === WebSocket.OPEN) {
                const base64 = float32ToInt16Base64(e.inputBuffer.getChannelData(0));
                ws.send(JSON.stringify({ audio: base64 }));
              }
            };
          }

          if (msg.interrupted) {
            activeSourcesRef.current.forEach((s) => {
              try {
                s.stop();
              } catch {
                // ignore
              }
            });
            activeSourcesRef.current = [];
            nextStartTimeRef.current = 0;
          }

          if (msg.audio) {
            schedulePcmPlayback(msg.audio);
          }

          if (msg.interimTranscript) {
            setInterimText(msg.interimTranscript);
          }

          if (msg.inputTranscript) {
            setInterimText('');
            setTranscripts((prev) => [
              ...prev.slice(-19),
              {
                id: `in-${Date.now()}-${Math.random()}`,
                speaker: 'you',
                text: msg.inputTranscript!,
              },
            ]);
          }
          if (msg.outputTranscript) {
            setTranscripts((prev) => [
              ...prev.slice(-19),
              {
                id: `out-${Date.now()}-${Math.random()}`,
                speaker: 'gemini',
                text: msg.outputTranscript!,
              },
            ]);
          }
        } catch {
          // ignore malformed messages
        }
      };

      ws.onerror = () => {
        setError('WebSocket connection error while connecting to Gemini Live Voice.');
        cleanupSession();
      };

      ws.onclose = () => {
        cleanupSession();
      };
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Microphone access is required for Gemini Live Voice.'
      );
      cleanupSession();
    }
  };

  const handleAudioUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (file.size > 9 * 1024 * 1024) {
      setError('Audio file must be under 9 MB.');
      return;
    }

    setError(null);
    setUploading(true);

    try {
      const arrayBuf = await file.arrayBuffer();
      const bytes = new Uint8Array(arrayBuf);
      let binary = '';
      for (let i = 0; i < bytes.byteLength; i++) {
        binary += String.fromCharCode(bytes[i]);
      }
      const audioBase64 = btoa(binary);

      const res = await fetch('/api/transcribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          audioBase64,
          mimeType: file.type || 'audio/mp3',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Transcription failed.');
      }

      setTranscripts((prev) => [
        ...prev.slice(-19),
        {
          id: `file-${Date.now()}`,
          speaker: 'file',
          text: `${file.name}: ${data.transcript || '(No speech detected)'}`,
        },
      ]);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to transcribe uploaded audio.'
      );
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <section className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-700 flex items-center justify-center shrink-0">
            <Volume2 className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-extrabold text-slate-900">{t.voiceTitle}</h2>
            <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
              {t.voiceSubtitle}
            </p>
          </div>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-semibold text-slate-700">Experience Mode</p>
          <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 rounded-xl">
            <button
              type="button"
              disabled={connected || connecting}
              onClick={() => setMode('assistant')}
              className={`min-h-[40px] px-2 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap ${
                mode === 'assistant'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Voice Help
            </button>
            <button
              type="button"
              disabled={connected || connecting}
              onClick={() => setMode('translate')}
              className={`min-h-[40px] px-2 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap ${
                mode === 'translate'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Translator
            </button>
            <button
              type="button"
              disabled={connected || connecting}
              onClick={() => setMode('transcribe')}
              className={`min-h-[40px] px-2 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap ${
                mode === 'transcribe'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Transcribe
            </button>
          </div>
        </div>

        {mode === 'translate' && (
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5">
              <Languages className="w-3.5 h-3.5 text-slate-600" />
              Translate Spoken Audio Into
            </span>
            <select
              disabled={connected || connecting}
              value={targetLang}
              onChange={(e) => setTargetLang(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-900 focus:bg-white focus:outline-none focus:border-rose-500"
            >
              {TARGET_LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.label}
                </option>
              ))}
            </select>
          </label>
        )}

        {error && (
          <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs text-rose-900 leading-relaxed">
            {error}
          </div>
        )}

        {!connected ? (
          <button
            type="button"
            disabled={connecting}
            onClick={() => void startSession()}
            className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-rose-600 text-white text-sm font-bold hover:bg-rose-700 inline-flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
          >
            <Mic className="w-4 h-4" />
            <span>{connecting ? 'Connecting Live Audio...' : t.startLiveVoice}</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={cleanupSession}
            className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-slate-900 text-white text-sm font-bold hover:bg-slate-800 inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <MicOff className="w-4 h-4" />
            <span>{t.stopLiveVoice}</span>
          </button>
        )}

        <div className="pt-4 border-t border-slate-100 space-y-2.5">
          <p className="text-xs font-bold text-slate-700 inline-flex items-center gap-1.5">
            <FileAudio className="w-4 h-4 text-slate-600" />
            Upload Audio Recording (MP3, WAV, WEBM, M4A)
          </p>
          <label className="w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-dashed border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-800 flex items-center justify-center gap-2 cursor-pointer transition-colors">
            <Upload className="w-4 h-4" />
            <span>{uploading ? 'Transcribing audio...' : 'Choose Audio File to Transcribe'}</span>
            <input
              type="file"
              accept="audio/*"
              disabled={uploading}
              onChange={(e) => void handleAudioUpload(e)}
              className="sr-only"
            />
          </label>
        </div>
      </section>

      <section className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 space-y-4 min-h-[420px] flex flex-col">
        <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <h3 className="text-base font-bold text-slate-900">
            Live Captions &amp; Transcripts
          </h3>
          <span className="text-xs font-medium text-slate-500">
            {connected
              ? 'Microphone streaming live'
              : connecting
              ? 'Connecting...'
              : uploading
              ? 'Transcribing file...'
              : 'Idle'}
          </span>
        </div>

        <div className="flex-1 overflow-y-auto space-y-2.5">
          {transcripts.length === 0 && !interimText ? (
            <div className="py-12 text-center text-xs text-slate-500">
              Press &ldquo;{t.startLiveVoice}&rdquo; to stream live microphone audio or upload an audio recording for accurate transcription.
            </div>
          ) : (
            <>
              {transcripts.map((item) => (
                <div
                  key={item.id}
                  className={`rounded-xl px-4 py-2.5 text-sm leading-relaxed ${
                    item.speaker === 'you'
                      ? 'bg-slate-100 text-slate-900 ml-8'
                      : item.speaker === 'file'
                      ? 'bg-slate-50 border border-slate-200 text-slate-900'
                      : 'bg-rose-50 border border-rose-200 text-slate-900 mr-8'
                  }`}
                >
                  <p className="text-[11px] font-bold text-slate-500 mb-0.5">
                    {item.speaker === 'you'
                      ? 'You'
                      : item.speaker === 'file'
                      ? 'Audio File Transcript'
                      : 'Nepal Ride Voice'}
                  </p>
                  <p>{item.text}</p>
                </div>
              ))}
              {interimText && (
                <div className="rounded-xl px-4 py-2.5 text-sm bg-slate-100/70 text-slate-600 ml-8 italic">
                  {interimText}...
                </div>
              )}
            </>
          )}
        </div>
      </section>
    </div>
  );
}
