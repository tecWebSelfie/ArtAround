/**
 * `POST /api/assistant`: one voice turn of the navigation assistant (speech ->
 * transcript -> reply + command id). Feature: Voice assistant, called by
 * `features/assistant/hooks/use-voice-assistant.ts`. See docs/tour-navigation.md.
 */

import { allowRequest } from '@/lib/rate-limit'
import { matchControlledCommand } from '@/features/assistant/lib/voice-vocabulary'
import { parseJson } from '@/lib/parse-json'
import { textModel, transcriptionModel } from '@/features/ai/lib/ai-models'
import { generateText, Output, transcribe } from 'ai'
import { NextResponse } from 'next/server'
import { z } from 'zod'

/**
 * One voice turn of the navigation assistant:
 *
 *   recorded speech (WAV) → Groq Whisper transcript → one language-model call
 *   that fills { reply, commandId } → JSON back to the browser
 *
 * Both models come from src/features/ai/lib/ai-models.ts (mocked under AI_MOCK=true).
 *
 * The browser sends the commands it can run right now (the same list as the
 * navigation search). The model only *chooses* one of their ids; the browser
 * runs it, so there are no tool round-trips between servers.
 *
 * The controlled vocabulary comes first (`src/features/assistant/lib/voice-vocabulary.ts`): a
 * transcript that is one of its fixed phrases ("avanti", "chi è l'autore?")
 * runs its command without asking the model.
 */
export const runtime = 'nodejs'

/** About 30 s of 16 kHz mono WAV; longer recordings are not commands. */
const MAX_AUDIO_BYTES = 1_000_000
// App languages (i18n.config.ts) missing from Whisper's language list: Groq
// refuses them, so they are left to auto-detection.
const WHISPER_UNSUPPORTED = new Set(['ga'])

/**
 * How many commands the model chooses from. A museum with hundreds of works
 * offers more: the browser lists the steps, services and tours first
 * (`navigation-commands.ts`), so what is left out is works to search for by
 * name, while refusing the request took the whole assistant away.
 */
const MAX_COMMANDS = 500

const CommandList = z
  .array(z.object({ id: z.string(), label: z.string(), description: z.string() }))
  // Far beyond any museum: only a bound on what is parsed.
  .max(10_000)
  .transform((commands) => commands.slice(0, MAX_COMMANDS))

export async function POST(request: Request) {
  if (!allowRequest(request, 20)) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 })
  }
  // A body that is not multipart/form-data makes formData() throw: answer 400
  // like the other AI routes instead of an empty 500 (nightly N11).
  const form = await request.formData().catch(() => null)
  if (!form) return NextResponse.json({ error: 'Invalid request' }, { status: 400 })
  // A text field, or the fallback when it is missing or sent as a file.
  const text = (key: string, fallback: string) => {
    const value = form.get(key)
    return typeof value === 'string' ? value : fallback
  }
  const audio = form.get('audio')
  const commands = CommandList.safeParse(parseJson(text('commands', '[]')))
  const language = text('language', 'en')
  const context = text('context', '').slice(0, 2_000)
  if (!(audio instanceof Blob) || audio.size > MAX_AUDIO_BYTES || !commands.success) {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 })
  }

  try {
    const { text: transcript } = await transcribe({
      model: await transcriptionModel(),
      audio: new Uint8Array(await audio.arrayBuffer()),
      // The visitor's language, when it is an ISO 639-1 code: left to guess,
      // Whisper read short Italian commands as gibberish ("E adesso?" became
      // "Iadeso", "Prossima tappa" "Prasima tapa") and the vocabulary missed them.
      ...(/^[a-z]{2}$/.test(language) && !WHISPER_UNSUPPORTED.has(language)
        ? { providerOptions: { groq: { language } } }
        : {}),
    })
    if (!transcript.trim()) return NextResponse.json({ transcript, reply: '', commandId: null })

    const ids = commands.data.map((command) => command.id)
    const controlled = matchControlledCommand(transcript, ids)
    if (controlled && !controlled.reason) {
      return NextResponse.json({ transcript, reply: '', commandId: controlled.command })
    }
    const { output } = await generateText({
      model: await textModel(),
      // The schema is the whole contract: a short spoken reply, plus either
      // one of the offered command ids or "none".
      output: Output.object({
        schema: z.object({
          reply: z.string().describe('One or two short spoken sentences, no markdown.'),
          commandId: z.enum(['none', ...ids]),
        }),
      }),
      instructions: [
        'You are the voice guide of a museum navigation app.',
        'The visitor speaks a request. If one of the available commands does what they ask,',
        'choose its id and say in one sentence what you are doing. Otherwise choose "none"',
        'and answer briefly using only the context given. Never invent rooms, objects or',
        'directions that are not in the commands or the context.',
        `Reply in the language with code "${language}".`,
        `Context: ${context}`,
        // A fixed phrase whose command the navigation state doesn't offer now
        // ("cos'è questo?" with nothing open): the model says why, in the
        // visitor's language, rather than mapping it onto another command.
        ...(controlled
          ? [
              `The visitor asked for "${controlled.command}", which is not available right now.`,
              // `Choose "none"` is also what the AI_MOCK model looks for (src/features/ai/lib/ai-mock.ts).
              `Choose "none" and explain why in one sentence: a group guest (see the context), or ${controlled.reason}`,
            ]
          : []),
        // `id: label` lines: the AI_MOCK model matches the request against them (src/features/ai/lib/ai-mock.ts).
        'Available commands (id: label, kind):',
        ...commands.data.map(
          (command) => `${command.id}: ${command.label}, ${command.description}`,
        ),
      ].join('\n'),
      prompt: transcript,
    })
    return NextResponse.json({
      transcript,
      reply: output.reply,
      commandId: output.commandId === 'none' ? null : output.commandId,
    })
  } catch (error) {
    console.error('Assistant request failed', error)
    return NextResponse.json({ error: 'Assistant unavailable' }, { status: 502 })
  }
}
