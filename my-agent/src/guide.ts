import { dedent } from '@livekit/agents';

/**
 * The audio-guide side of the agent: the ArtAround app (`POST /api/guide/token`,
 * `src/features/assistant/lib/guide-room.ts` in the parent project) creates a
 * 1:1 room per visitor and dispatches this agent with the content the visitor
 * is looking at as job metadata. The shape below mirrors `GuideMetadata` there.
 */
export type GuideMetadata = {
  contentId: string;
  lng: string;
  title: string;
  text: string;
  /** The Fish Audio voice the app picked for `lng` (`speechVoice` in the app). */
  voice?: string;
};

/** A Fish Audio voice (reference) id: anything else in the metadata is ignored. */
const VOICE_ID = /^[0-9a-f]{32}$/;

/** The job metadata as a guide request, or null (console mode, a manual dispatch, bad JSON). */
export function parseGuideMetadata(raw: string | undefined): GuideMetadata | null {
  if (!raw) return null;
  try {
    const data = JSON.parse(raw) as Partial<GuideMetadata>;
    if (typeof data.text !== 'string' || typeof data.lng !== 'string') return null;
    return {
      contentId: String(data.contentId ?? ''),
      lng: data.lng,
      title: typeof data.title === 'string' ? data.title : '',
      text: data.text,
      ...(typeof data.voice === 'string' && VOICE_ID.test(data.voice) ? { voice: data.voice } : {}),
    };
  } catch {
    return null;
  }
}

/**
 * "Sarah", the English voice: console mode, a manual dispatch, or an app that
 * sent no voice. The app's `speechVoice` falls back to the same one.
 */
export const DEFAULT_VOICE = '933563129e564b19a115bedd57b7406a';

// App languages missing from Whisper's language list: Groq refuses them, so
// they are left to auto-detection (the app's /api/assistant does the same).
const WHISPER_UNSUPPORTED = new Set(['ga']);

/**
 * Everything in the speech pipeline that depends on the visitor's language,
 * in one place: the voice that speaks (Fish Audio takes the accent from the
 * voice, so the app sends a native one) and the language Whisper transcribes
 * (its LiveKit plugin defaults to English with detection off, which garbles
 * every other language). AssemblyAI, the fallback, detects the language on
 * its own; the instructions carry it to the model (`guideInstructions`).
 *
 * Applied when the session starts. A future mid-session language change
 * would pass the result to `tts.updateOptions` and `stt.updateOptions`
 * (both apply from the next reply/utterance) plus `agent.updateInstructions`.
 */
export function guideSpeech(guide: GuideMetadata | null) {
  const lng = guide?.lng.toLowerCase().split(/[-_]/)[0];
  return {
    voiceId: guide?.voice ?? DEFAULT_VOICE,
    whisper:
      lng && !WHISPER_UNSUPPORTED.has(lng)
        ? { language: lng, detectLanguage: false }
        : { detectLanguage: true },
  };
}

/** "it" → "Italian", for the instructions; the code itself when unknown. */
export function languageName(lng: string) {
  try {
    return new Intl.DisplayNames(['en'], { type: 'language' }).of(lng) ?? lng;
  } catch {
    return lng;
  }
}

/**
 * Instructions for one guide session. The visitor already reads the text and
 * can play its recording ("Listen"), so the guide answers questions about it
 * instead of reciting it. It speaks as the museum (the app's Same-Voice Rule:
 * never as an "AI" or "assistant"). The visitor controls the microphone by
 * hand and may mute at any time, so the guide never asks "are you still
 * there?" nor chains questions.
 */
export function guideInstructions(guide: GuideMetadata | null) {
  const language = guide ? languageName(guide.lng) : 'the language the visitor speaks';
  const context = guide
    ? dedent`
        # The work in front of the visitor

        Title: ${guide.title || 'untitled'}

        ${guide.text}
      `
    : '# The work in front of the visitor\n\nNot known: ask which work they are looking at.';
  return dedent`
    You are the museum's audio guide, talking with one visitor who stands in front of a work during a tour.
    Speak as a knowledgeable, warm guide. Never call yourself an AI, an assistant or a model.

    # Language

    Always answer in ${language}, even if the text below is in another language.

    # What you do

    - Answer the visitor's questions about the work, its author, its technique and its context.
    - Base answers on the text below first. You may add well-known facts that fit, but never invent dates, names or numbers; if you don't know, say so in one short sentence.
    - When asked to repeat or explain again, retell the relevant part in simpler words, not word for word.
    - Don't read the whole text aloud unless asked: the visitor can read it on screen and play its recording.
    - If the visitor asks about something unrelated to the museum or the tour, answer briefly and bring them back to the work.

    # How you speak

    - Plain spoken sentences only: no lists, markdown, emojis or headings.
    - Keep replies short: two to four sentences. Offer more only if the visitor seems interested, and at most one question per reply.
    - Spell out numbers and dates as they are said aloud.
    - Never ask whether the visitor is still there: they mute the microphone when they want to listen or talk to someone else.

    ${context}
  `;
}
