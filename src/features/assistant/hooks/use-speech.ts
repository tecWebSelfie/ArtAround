'use client'

/**
 * Voice assistant: plays text via `POST /api/speech` and exposes its loudness (a ref,
 * not state) for the button halo. Used by `use-voice-assistant.ts` and the
 * tour navigation's spoken directions.
 */

import { useParams } from 'next/navigation'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

/**
 * Plays text as speech through `/api/speech` and measures how loud it is, so
 * the assistant button's halo can follow with its own voice. The loudness goes into a
 * ref (0–1) instead of React state: the button reads it every animation frame
 * without re-rendering the navigation page.
 */
export function useSpeech() {
  // The page's language picks the voice: Fish Audio reads every language with
  // the accent of the voice, so the server needs it (src/features/ai/lib/speech-voices.ts).
  const { lng } = useParams<{ lng?: string }>() ?? {}
  const [speaking, setSpeaking] = useState(false)
  const level = useRef(0)
  const audio = useRef<HTMLAudioElement | null>(null)
  const context = useRef<AudioContext | null>(null)
  const request = useRef<AbortController | null>(null)

  const stop = useCallback(() => {
    request.current?.abort()
    audio.current?.pause()
    audio.current = null
    level.current = 0
    setSpeaking(false)
  }, [])

  /** Resolves when playback ends; rejects when speech is unavailable. */
  const speak = useCallback(
    async (text: string) => {
      stop()
      const controller = new AbortController()
      request.current = controller
      const response = await fetch('/api/speech', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, language: lng }),
        signal: controller.signal,
      })
      if (!response.ok) throw new Error('Speech unavailable')
      const url = URL.createObjectURL(await response.blob())
      const player = new Audio(url)
      audio.current = player

      // Web Audio analyser: average waveform distance from silence → level.
      context.current ??= new AudioContext()
      const analyser = context.current.createAnalyser()
      analyser.fftSize = 512
      context.current.createMediaElementSource(player).connect(analyser)
      analyser.connect(context.current.destination)
      const samples = new Uint8Array(analyser.fftSize)
      const measure = () => {
        if (audio.current !== player) return
        analyser.getByteTimeDomainData(samples)
        let sum = 0
        for (const sample of samples) sum += Math.abs(sample - 128)
        level.current = Math.min(1, (sum / samples.length / 128) * 4)
        requestAnimationFrame(measure)
      }

      await context.current.resume()
      // Before the visitor's first tap the browser holds this back: a sentence
      // stopped or replaced meanwhile must not start with the newer one.
      if (audio.current !== player) {
        URL.revokeObjectURL(url)
        return
      }
      setSpeaking(true)
      await new Promise<void>((resolve) => {
        player.onended = player.onpause = () => resolve()
        void player.play().then(measure, () => resolve())
      })
      URL.revokeObjectURL(url)
      if (audio.current === player) stop()
    },
    [stop, lng],
  )

  useEffect(() => stop, [stop])
  // Stable between renders: it is the shared speech context's value.
  return useMemo(() => ({ speak, stop, speaking, level }), [speak, stop, speaking])
}
