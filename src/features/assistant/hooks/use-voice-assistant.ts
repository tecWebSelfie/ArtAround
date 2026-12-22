'use client'

/**
 * Voice assistant: one tap-to-talk turn (mic, VAD, `POST /api/assistant`, run the
 * chosen command, speak the reply). Used by `NavigationAssistant`. The VAD is
 * created lazily on first tap (see its comment below); the commands it may run
 * mirror the navigation search. See docs/tour-navigation.md.
 */

import type { MicVAD } from '@ricky0123/vad-web'
import { loadVadModule, prewarmVad } from '@/features/assistant/lib/vad-module'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { AssistantState } from '../components/AssistantButton'
import type { useSpeech } from './use-speech'

/** What the assistant may do, as sent to `/api/assistant`. */
export type AssistantCommand = { id: string; label: string; description: string }

export type AssistantTurn = { transcript: string; reply: string; commandId: string | null }

/**
 * One tap-to-talk turn, start to finish:
 *
 *   tap → mic opens → voice activity detection hears the visitor stop
 *   → mic closes → `/api/assistant` transcribes and picks a command
 *   → `onTurn` runs it → the reply is spoken
 *
 * Voice activity detection (Silero VAD, run in the browser by
 * `@ricky0123/vad-web`) is what closes the mic by itself, so the assistant
 * never keeps listening to people nearby.
 *
 * The detector is created once, on the first tap, and reused (its library
 * is only prefetched on mount, see src/features/assistant/lib/vad-module.ts). Creating it on
 * mount (as `useMicVAD` does) downloaded ~16 MB for visitors who never talk,
 * and under React Strict Mode's double mount two detectors initialised the
 * ONNX runtime at once and neither finished.
 */
export function useVoiceAssistant({
  commands,
  context,
  language,
  speech,
  onTurn,
  onError,
}: {
  commands: AssistantCommand[]
  /** Short description of where the visitor is and is going. */
  context: string
  language: string
  speech: ReturnType<typeof useSpeech>
  onTurn: (turn: AssistantTurn) => void
  onError: (reason: 'mic' | 'request' | 'speech') => void
}) {
  const [starting, setStarting] = useState(false)
  const [listening, setListening] = useState(false)
  const [thinking, setThinking] = useState(false)
  // Loudness (0–1) of the latest mic frame: the voice strip's waveform
  // draws it while listening.
  const micLevel = useRef(0)
  const detector = useRef<Promise<MicVAD> | null>(null)

  // The detector outlives renders, so it calls the latest values through a
  // ref, refreshed after each render (never written during render).
  const latest = useRef({ commands, context, language, speech, onTurn, onError })
  useLayoutEffect(() => {
    latest.current = { commands, context, language, speech, onTurn, onError }
  })

  const sendTurn = useCallback(async (audio: Float32Array) => {
    const { commands, context, language, speech, onTurn, onError } = latest.current
    setThinking(true)
    try {
      // Already loaded: the detector that recorded this audio came from it.
      const { utils } = await loadVadModule()
      const form = new FormData()
      form.append('audio', new Blob([utils.encodeWAV(audio)], { type: 'audio/wav' }), 'turn.wav')
      form.append('commands', JSON.stringify(commands))
      form.append('context', context)
      form.append('language', language)
      const response = await fetch('/api/assistant', { method: 'POST', body: form })
      if (!response.ok) throw new Error(String(response.status))
      const turn = (await response.json()) as AssistantTurn
      setThinking(false)
      onTurn(turn)
      if (turn.reply) await speech.speak(turn.reply).catch(() => onError('speech'))
    } catch {
      setThinking(false)
      onError('request')
    }
  }, [])

  const getDetector = useCallback(() => {
    // The library loads on demand (src/features/assistant/lib/vad-module.ts), usually prewarmed.
    detector.current ??= loadVadModule().then(({ MicVAD }) =>
      MicVAD.new({
        startOnLoad: false,
        model: 'v5',
        // Copied into public/vad by scripts/copy-vad-assets.mjs (postinstall).
        baseAssetPath: '/vad/',
        onnxWASMBasePath: '/vad/',
        // Silence that ends a turn: long enough for a pause between words.
        redemptionMs: 900,
        onFrameProcessed: (_probabilities, frame) => {
          micLevel.current = loudness(frame)
        },
        onSpeechEnd: async (audio) => {
          // Close the mic first: one request per tap.
          const vad = await detector.current
          await vad?.pause()
          setListening(false)
          micLevel.current = 0
          await sendTurn(audio)
        },
      }),
    )
    return detector.current
  }, [sendTurn])

  // Mounted only while the assistant is on: fetch the detection library in
  // idle time so the first tap waits only for the model and the microphone.
  useEffect(() => prewarmVad(), [])

  // Release the microphone and the model when the assistant is switched off.
  useEffect(
    () => () => {
      void detector.current?.then((vad) => vad.destroy())
      detector.current = null
    },
    [],
  )

  // The first that holds, in this order: starting up, then the turn's phases.
  let state: AssistantState = 'ready'
  if (starting) state = 'loading'
  else if (listening) state = 'listening'
  else if (thinking) state = 'thinking'
  else if (speech.speaking) state = 'speaking'

  /** The button's tap: talk, or stop whatever is happening now. */
  const press = useCallback(async () => {
    if (state === 'listening') {
      await (await detector.current)?.pause()
      return setListening(false)
    }
    if (state === 'speaking') return speech.stop()
    if (state !== 'ready') return
    // The first tap downloads the model and asks for the microphone.
    setStarting(true)
    try {
      const vad = await getDetector()
      await vad.start()
      setListening(true)
    } catch (error) {
      console.warn('Voice assistant unavailable:', error)
      detector.current = null
      onError(isMicrophoneError(error) ? 'mic' : 'request')
    } finally {
      setStarting(false)
    }
  }, [state, speech, getDetector, onError])

  const level = state === 'listening' ? micLevel : speech.level
  return { state, press, level }
}

/**
 * Whether the start failed on the microphone (refused, missing, in use, or a
 * page that can't ask for one): `getUserMedia` rejects with a DOMException.
 * Anything else is the voice model that didn't download, which allowing the
 * microphone wouldn't fix.
 */
function isMicrophoneError(error: unknown) {
  return error instanceof DOMException || !navigator.mediaDevices
}

/**
 * A frame's loudness for the waveform (0–1): its RMS, square-rooted so a
 * quiet voice still draws visible bars (speech sits around 0.02–0.2 RMS)
 * and a loud one doesn't clip at once.
 */
function loudness(frame: Float32Array) {
  let sum = 0
  for (const sample of frame) sum += sample * sample
  const rms = Math.sqrt(sum / (frame.length || 1))
  return Math.min(1, Math.sqrt(rms) * 1.8)
}
