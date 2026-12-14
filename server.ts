import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import {
  FunctionDeclaration,
  GoogleGenAI,
  LiveServerMessage,
  Modality,
  Type,
} from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

function getGeminiApiKey(): string {
  return process.env.GEMINI_API_KEY?.trim() || '';
}

const ai = new GoogleGenAI({
  apiKey: getGeminiApiKey(),
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const liveAi = new GoogleGenAI({
  apiKey: getGeminiApiKey(),
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

function isSafeHttpUrl(raw: string | undefined): boolean {
  if (!raw) return false;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

const prepareBookingDraftDeclaration: FunctionDeclaration = {
  name: 'prepareBookingDraft',
  description:
    'Prepare a structured Nepal Ride booking draft when the customer wants to book or schedule a ride and provides trip parameters across the conversation.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      pickupAddress: {
        type: Type.STRING,
        description: 'Pickup address or landmark in Nepal.',
      },
      pickupLat: {
        type: Type.NUMBER,
        description: 'Pickup latitude if known from context or standard Nepal hub.',
      },
      pickupLng: {
        type: Type.NUMBER,
        description: 'Pickup longitude if known from context or standard Nepal hub.',
      },
      destinationAddress: {
        type: Type.STRING,
        description: 'Destination address or landmark in Nepal.',
      },
      destinationLat: {
        type: Type.NUMBER,
        description: 'Destination latitude if known from context or standard Nepal hub.',
      },
      destinationLng: {
        type: Type.NUMBER,
        description: 'Destination longitude if known from context or standard Nepal hub.',
      },
      vehicleType: {
        type: Type.STRING,
        description: 'Vehicle category: either "bike" or "car".',
      },
      customerOfferNPR: {
        type: Type.NUMBER,
        description: 'Suggested or customer-chosen fare offer in NPR.',
      },
      customerNote: {
        type: Type.STRING,
        description: 'Optional pickup note for the driver.',
      },
      scheduledAtIso: {
        type: Type.STRING,
        description:
          'Optional future pickup date-time in local ISO format (YYYY-MM-DDTHH:mm) when scheduling a ride for later.',
      },
    },
  },
};

function sanitizeDraftArgs(raw: Record<string, unknown> | undefined) {
  if (!raw) return undefined;
  const draft: Record<string, string | number> = {};
  if (typeof raw.pickupAddress === 'string' && raw.pickupAddress.trim()) {
    draft.pickupAddress = raw.pickupAddress.trim().slice(0, 300);
  }
  if (typeof raw.pickupLat === 'number' && raw.pickupLat >= -90 && raw.pickupLat <= 90) {
    draft.pickupLat = Number(raw.pickupLat.toFixed(6));
  }
  if (typeof raw.pickupLng === 'number' && raw.pickupLng >= -180 && raw.pickupLng <= 180) {
    draft.pickupLng = Number(raw.pickupLng.toFixed(6));
  }
  if (typeof raw.destinationAddress === 'string' && raw.destinationAddress.trim()) {
    draft.destinationAddress = raw.destinationAddress.trim().slice(0, 300);
  }
  if (typeof raw.destinationLat === 'number' && raw.destinationLat >= -90 && raw.destinationLat <= 90) {
    draft.destinationLat = Number(raw.destinationLat.toFixed(6));
  }
  if (typeof raw.destinationLng === 'number' && raw.destinationLng >= -180 && raw.destinationLng <= 180) {
    draft.destinationLng = Number(raw.destinationLng.toFixed(6));
  }
  if (raw.vehicleType === 'bike' || raw.vehicleType === 'car') {
    draft.vehicleType = raw.vehicleType;
  }
  if (
    typeof raw.customerOfferNPR === 'number' &&
    raw.customerOfferNPR >= 20 &&
    raw.customerOfferNPR <= 100000
  ) {
    draft.customerOfferNPR = Math.round(raw.customerOfferNPR);
  }
  if (typeof raw.customerNote === 'string' && raw.customerNote.trim()) {
    draft.customerNote = raw.customerNote.trim().slice(0, 300);
  }
  if (typeof raw.scheduledAtIso === 'string' && raw.scheduledAtIso.trim()) {
    draft.scheduledAtIso = raw.scheduledAtIso.trim().slice(0, 40);
  }
  return Object.keys(draft).length > 0 ? draft : undefined;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '15mb' }));

  // Context-Aware Multi-Turn Support & Booking Assistant
  app.post('/api/assistant', async (req, res) => {
    const apiKey = getGeminiApiKey();
    if (!apiKey) {
      res.status(503).json({
        error:
          'GEMINI_API_KEY is not configured. Add your key in the Settings > Secrets panel.',
      });
      return;
    }

    const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
    const lang = req.body?.lang === 'ne' ? 'ne' : 'en';
    const rawHistory = Array.isArray(req.body?.history) ? req.body.history.slice(-20) : [];
    const ctx =
      typeof req.body?.context === 'object' && req.body.context !== null
        ? (req.body.context as {
            customerName?: unknown;
            localDateTime?: unknown;
            rides?: unknown;
          })
        : {};

    if (!prompt || prompt.length > 2000) {
      res.status(400).json({ error: 'Please provide a question between 1 and 2000 characters.' });
      return;
    }

    try {
      const chatHistory = rawHistory
        .filter(
          (m: unknown): m is { role: 'user' | 'model'; text: string } =>
            typeof m === 'object' &&
            m !== null &&
            'role' in m &&
            'text' in m &&
            (m.role === 'user' || m.role === 'model') &&
            typeof m.text === 'string' &&
            m.text.trim().length > 0
        )
        .map((m: { role: 'user' | 'model'; text: string }) => ({
          role: m.role,
          parts: [{ text: m.text.slice(0, 2000) }],
        }));

      const customerName =
        typeof ctx.customerName === 'string' && ctx.customerName.trim()
          ? ctx.customerName.trim().slice(0, 60)
          : 'Customer';
      const localDateTime =
        typeof ctx.localDateTime === 'string'
          ? ctx.localDateTime.slice(0, 60)
          : new Date().toISOString();
      const rideSummaries = Array.isArray(ctx.rides)
        ? ctx.rides
            .slice(0, 5)
            .map((r: unknown) => {
              if (typeof r !== 'object' || r === null) return '';
              const item = r as Record<string, unknown>;
              return `- Ride ${String(item.rideId ?? '').slice(0, 12)}: status=${String(
                item.status ?? ''
              )}, ${String(item.vehicleType ?? '')}, "${String(
                item.pickupAddress ?? ''
              )}" -> "${String(item.destinationAddress ?? '')}", offer=NPR ${String(
                item.customerOfferNPR ?? ''
              )}${
                item.scheduledAt ? `, scheduledAt=${String(item.scheduledAt)}` : ''
              }`;
            })
            .filter(Boolean)
            .join('\n')
        : '';

      const coordsGuidance =
        'For pickupLat/pickupLng or destinationLat/destinationLng, only include coordinates if explicitly given by the user or present in their existing Firestore rides; otherwise omit coordinates so the user can pick the exact chowk, street, or municipality via live Google Places search in the booking form. Ride fares in Nepal Ride are fixed automatically by destination distance (Bike: NPR 50 base + NPR 28/km, min NPR 60; Car: NPR 150 base + NPR 55/km, min NPR 180).';

      const contextBlock = `Current Customer Context:\n- Name: ${customerName}\n- Customer Local Time: ${localDateTime}\n- Active & Recent Rides:\n${
        rideSummaries || '- No rides yet'
      }\n- ${coordsGuidance}`;

      const systemInstruction =
        lang === 'ne'
          ? `तपाईं "नेपाल राइड" (Nepal Ride) को प्रसंग-बुझ्ने (context-aware) ग्राहक सहयोग र बुकिङ सहायक हुनुहुन्छ। पूरा कुराकानी सम्झनुहोस् र बहु-चरण (multi-step) राइड बुकिङ, तालिकाबद्ध राइड (Scheduled Rides), GPS/ट्राफिक समस्या समाधान, गन्तव्य दूरी अनुसारको निश्चित भाडा (NPR), चालक मूल्याङ्कन/टिप र E2EE च्याटमा सहयोग गर्नुहोस्। यदि प्रयोगकर्ताले राइड बुक वा तालिका बनाउने विवरण दिएमा (पिकअप, गन्तव्य, सवारी वा मिति/समय), बाँकी आवश्यक कुरा सोध्नुहोस् वा पर्याप्त विवरण भएपछि prepareBookingDraft टुल प्रयोग गरी बुकिङ ड्राफ्ट तयार गर्नुहोस्।\n\n${contextBlock}`
          : `You are the context-aware customer support and multi-step booking assistant for Nepal Ride (PROJECT RIDE NEPAL). Remember details across the conversation so users can plan multi-step immediate or scheduled rides, troubleshoot GPS/driver-matching/E2EE chat/rating issues, and check live Nepal travel conditions via Google Search. Guide users through missing trip details (pickup, destination, bike vs car, or future scheduled pickup date/time) and call prepareBookingDraft once key details are ready so they can load the draft into the booking form with one tap.\n\n${contextBlock}`;

      const tools = [
        { googleSearch: {} },
        { functionDeclarations: [prepareBookingDraftDeclaration] },
      ];
      const toolConfig = { includeServerSideToolInvocations: true };

      const chat = ai.chats.create({
        model: 'gemini-4-hydrogen',
        history: chatHistory,
        config: {
          systemInstruction,
          tools,
          toolConfig,
        },
      });

      let response = await chat.sendMessage({ message: prompt });

      const allChunks = [
        ...(response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? []),
      ];

      let bookingDraft: Record<string, string | number> | undefined;
      const draftCall = response.functionCalls?.find(
        (fc) => fc.name === 'prepareBookingDraft'
      );
      if (draftCall) {
        bookingDraft = sanitizeDraftArgs(draftCall.args);
        response = await chat.sendMessage({
          message: [
            {
              functionResponse: {
                id: draftCall.id,
                name: 'prepareBookingDraft',
                response: {
                  status: 'draft_ready',
                  bookingDraft: bookingDraft ?? {},
                },
              },
            },
          ],
        });
        allChunks.push(
          ...(response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [])
        );
      }

      const seen = new Set<string>();
      const sources: { title: string; uri: string }[] = [];

      for (const chunk of allChunks) {
        const uri = chunk.web?.uri;
        const title = chunk.web?.title;
        if (uri && isSafeHttpUrl(uri) && !seen.has(uri)) {
          seen.add(uri);
          sources.push({
            title: title?.trim() || uri,
            uri,
          });
        }
      }

      res.json({
        answer: response.text || 'I could not generate a response for that query.',
        sources,
        bookingDraft,
      });
    } catch (err) {
      console.error('Assistant API error:', err);
      const message =
        err instanceof Error ? err.message : 'Failed to reach Gemini assistant.';
      res.status(502).json({ error: message });
    }
  });

  // Audio File Transcription (gemini-3.5-transcribe)
  app.post('/api/transcribe', async (req, res) => {
    const apiKey = getGeminiApiKey();
    if (!apiKey) {
      res.status(503).json({
        error:
          'GEMINI_API_KEY is not configured. Add your key in the Settings > Secrets panel.',
      });
      return;
    }

    const base64Audio =
      typeof req.body?.audioBase64 === 'string' ? req.body.audioBase64.trim() : '';
    const mimeType =
      typeof req.body?.mimeType === 'string' && req.body.mimeType.startsWith('audio/')
        ? req.body.mimeType
        : 'audio/mp3';

    if (!base64Audio || base64Audio.length > 14_000_000) {
      res.status(400).json({ error: 'Provide a valid audio file under 10 MB.' });
      return;
    }

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-3.5-transcribe',
        contents: {
          parts: [
            { inlineData: { mimeType, data: base64Audio } },
            {
              text: 'Transcribe this audio recording accurately in the original spoken language (such as Nepali or English).',
            },
          ],
        },
      });
      res.json({ transcript: response.text || '' });
    } catch (err) {
      console.error('Transcribe API error:', err);
      res.status(502).json({
        error:
          err instanceof Error ? err.message : 'Failed to transcribe audio.',
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const server = http.createServer(app);

  // Gemini Live API WebSocket bridge on /live
  const wss = new WebSocketServer({ server, path: '/live' });

  wss.on('connection', async (clientWs: WebSocket, req) => {
    const apiKey = getGeminiApiKey();
    if (!apiKey) {
      clientWs.send(
        JSON.stringify({
          error:
            'GEMINI_API_KEY is not configured. Add your key in Settings > Secrets.',
        })
      );
      clientWs.close();
      return;
    }

    const url = new URL(req.url || '/live', `http://${req.headers.host || 'localhost'}`);
    const rawMode = url.searchParams.get('mode');
    const mode =
      rawMode === 'translate'
        ? 'translate'
        : rawMode === 'transcribe'
        ? 'transcribe'
        : 'assistant';
    const targetLang = (url.searchParams.get('target') || 'ne').slice(0, 12);
    const uiLang = url.searchParams.get('lang') === 'ne' ? 'ne' : 'en';

    let session: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;
    let closed = false;

    try {
      if (mode === 'transcribe') {
        session = await liveAi.live.connect({
          model: 'gemini-3.5-transcribe-live',
          config: {
            responseModalities: [Modality.TEXT],
            inputAudioTranscription: {
              languageCodes: [],
            },
          },
          callbacks: {
            onmessage: (message: LiveServerMessage) => {
              if (closed || clientWs.readyState !== WebSocket.OPEN) return;
              const content = message.serverContent;
              if (content?.interimInputTranscription?.text) {
                clientWs.send(
                  JSON.stringify({
                    interimTranscript: content.interimInputTranscription.text,
                  })
                );
              }
              if (content?.inputTranscription?.text) {
                clientWs.send(
                  JSON.stringify({
                    inputTranscript: content.inputTranscription.text,
                  })
                );
              }
            },
            onerror: (err) => {
              if (clientWs.readyState === WebSocket.OPEN) {
                clientWs.send(
                  JSON.stringify({
                    error:
                      err instanceof Error
                        ? err.message
                        : 'Live transcription error.',
                  })
                );
              }
            },
          },
        });
      } else if (mode === 'translate') {
        session = await liveAi.live.connect({
          model: 'gemini-4-live-translate',
          config: {
            responseModalities: [Modality.AUDIO],
            inputAudioTranscription: {},
            outputAudioTranscription: {},
            translationConfig: {
              targetLanguageCode: targetLang,
              echoTargetLanguage: false,
            },
          },
          callbacks: {
            onmessage: (message: LiveServerMessage) => {
              if (closed || clientWs.readyState !== WebSocket.OPEN) return;
              const content = message.serverContent;
              if (content?.inputTranscription?.text) {
                clientWs.send(
                  JSON.stringify({ inputTranscript: content.inputTranscription.text })
                );
              }
              if (content?.outputTranscription?.text) {
                clientWs.send(
                  JSON.stringify({ outputTranscript: content.outputTranscription.text })
                );
              }
              if (content?.interrupted) {
                clientWs.send(JSON.stringify({ interrupted: true }));
              }
              for (const part of content?.modelTurn?.parts ?? []) {
                if (part.inlineData?.data) {
                  clientWs.send(JSON.stringify({ audio: part.inlineData.data }));
                }
              }
            },
            onerror: (err) => {
              if (clientWs.readyState === WebSocket.OPEN) {
                clientWs.send(
                  JSON.stringify({
                    error: err instanceof Error ? err.message : 'Live translation error.',
                  })
                );
              }
            },
          },
        });
      } else {
        session = await liveAi.live.connect({
          model: 'gemini-4-live',
          config: {
            responseModalities: [Modality.AUDIO],
            inputAudioTranscription: {},
            outputAudioTranscription: {},
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: 'Zephyr' },
              },
            },
            systemInstruction:
              uiLang === 'ne'
                ? 'तपाईं नेपाल राइड (Nepal Ride) को प्रत्यक्ष आवाज सहायक हुनुहुन्छ। छोटो, स्पष्ट र मैत्रीपूर्ण स्वरमा नेपाली वा अंग्रेजीमा जवाफ दिनुहोस्।'
                : 'You are Nepal Ride Live Voice Assistant. Help riders in Nepal with booking steps, NPR fare etiquette, Kathmandu and Pokhara routes, and safety tips in concise, friendly spoken responses. Respond in English or Nepali as spoken by the user.',
          },
          callbacks: {
            onmessage: (message: LiveServerMessage) => {
              if (closed || clientWs.readyState !== WebSocket.OPEN) return;
              const content = message.serverContent;
              if (content?.inputTranscription?.text) {
                clientWs.send(
                  JSON.stringify({ inputTranscript: content.inputTranscription.text })
                );
              }
              if (content?.outputTranscription?.text) {
                clientWs.send(
                  JSON.stringify({ outputTranscript: content.outputTranscription.text })
                );
              }
              if (content?.interrupted) {
                clientWs.send(JSON.stringify({ interrupted: true }));
              }
              for (const part of content?.modelTurn?.parts ?? []) {
                if (part.inlineData?.data) {
                  clientWs.send(JSON.stringify({ audio: part.inlineData.data }));
                }
              }
            },
            onerror: (err) => {
              if (clientWs.readyState === WebSocket.OPEN) {
                clientWs.send(
                  JSON.stringify({
                    error: err instanceof Error ? err.message : 'Live voice session error.',
                  })
                );
              }
            },
          },
        });
      }

      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify({ ready: true, mode, targetLang }));
      }
    } catch (err) {
      console.error('Gemini Live connect failed:', err);
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(
          JSON.stringify({
            error:
              err instanceof Error
                ? err.message
                : 'Failed to connect to Gemini Live API.',
          })
        );
        clientWs.close();
      }
      return;
    }

    clientWs.on('message', (raw) => {
      if (closed || !session) return;
      try {
        const parsed = JSON.parse(raw.toString()) as { audio?: string; text?: string };
        if (parsed.audio) {
          session.sendRealtimeInput({
            audio: { data: parsed.audio, mimeType: 'audio/pcm;rate=16000' },
          });
        } else if (parsed.text && mode === 'assistant') {
          session.sendRealtimeInput({ text: parsed.text });
        }
      } catch {
        // Ignore malformed client frames
      }
    });

    clientWs.on('close', () => {
      closed = true;
      try {
        session?.close();
      } catch {
        // Ignore close errors
      }
    });
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Nepal Ride server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
