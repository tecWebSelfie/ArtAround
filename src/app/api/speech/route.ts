/**
 * `POST /api/speech`: text-to-speech (MP3) for the assistant's replies and spoken
 * directions. Feature: Voice assistant, called by `use-speech.ts`; model from
 * `features/ai/lib/ai-models.ts` (mocked under AI_MOCK).
 */

import { AUDIO_MODEL } from '@/features/contents/lib/content-audio'
import { allowRequest } from '@/lib/rate-limit'
import { speechModel } from '@/features/ai/lib/ai-models'
import { speechVoice } from '@/features/ai/lib/speech-voices'
import { generateSpeech } from 'ai'
import { NextResponse } from 'next/server'

/**
 * Text-to-speech for the assistant's replies and spoken directions: text in,
 * MP3 out, read by a native voice of the visitor's `language` (the app
 * locale; English, the LiveKit agent's voice, when absent): Fish Audio takes
 * the accent from the voice, not from the text.
 * The browser plays the audio through an analyser so the assistant button follows it.
 * Voices and model are shared with the contents' read-aloud audio
 * (src/features/contents/lib/content-audio.ts); the model comes from src/features/ai/lib/ai-models.ts.
 */
export const runtime = 'nodejs'

export async function POST(request: Request) {
  if (!allowRequest(request, 40)) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 })
  }
  // The JSON body `null` parses fine, so fall back to {} for it too, not only
  // for unparsable bodies (destructuring null threw a 500; nightly N11).
  const body = (await request.json().catch(() => null)) as {
    text?: unknown
    language?: unknown
  } | null
  const text = body?.text
  if (typeof text !== 'string' || !text.trim() || text.length > 600) {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 })
  }
  try {
    const { audio } = await generateSpeech({
      model: await speechModel(AUDIO_MODEL),
      text,
      voice: speechVoice(typeof body?.language === 'string' ? body.language : undefined),
      outputFormat: 'mp3',
    })
    return new Response(Buffer.from(audio.uint8Array), {
      headers: { 'Content-Type': audio.mediaType || 'audio/mpeg', 'Cache-Control': 'no-store' },
    })
  } catch (error) {
    console.error('Speech request failed', error)
    return NextResponse.json({ error: 'Speech unavailable' }, { status: 502 })
  }
}
