'use client'

import { useEffect, useRef, useState } from 'react'
import type { ExpansionRequest } from '@/features/content-expansion/lib/expansion'
import { useSharedSpeech } from '@/features/assistant/lib/speech-context'
import { expansionChunks } from '@/features/content-expansion/lib/read-aloud'
import { useVoiceSlot } from '@/features/assistant/lib/voice-slot'

/**
 * A content's recording (`/api/content-audio/[id]`), without its look: the
 * "Listen" button of the content page (`ContentAudioButton`) and the voice bar
 * of the map's modals (`ModalVoiceBar`) both play it through this hook.
 *
 * The first press may have to wait while the audio is generated (or the
 * translation it reads is written): `preparing`, asking the server again every
 * few seconds. After the stored audio it goes on with the "Tell me more" texts
 * opened so far (`read-aloud.ts`), each chunk fetched from `/api/speech` as the
 * player's next track, then rewinds and stops.
 *
 * One voice at a time (`voice-slot.ts`): playing takes the slot, which mutes
 * the conversational guide and the tour's shared speech player; losing it
 * pauses the recording where it is.
 *
 * Mount it under `key={url}`: a new language, reader or version owns a fresh
 * player, so a stale preparation cannot resume.
 */

type State = 'idle' | 'preparing' | 'open' | 'unavailable'

/** What the bar plays: the stored audio or one "Tell me more" chunk (`part`, 1-based). */
type Track = { src: string; autoPlay: boolean; part?: { index: number; total: number } }

/** How often, and for how long, to ask whether the audio is ready. */
const POLL_MS = 3_000
const MAX_POLLS = 40

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** The recording of a content, or of the version of it on screen, in the page's language. */
export function contentAudioUrl(
  contentId: string,
  lng: string,
  version?: Extract<ExpansionRequest, { kind: 'version' }>,
) {
  const query = new URLSearchParams({ locale: lng })
  if (version) query.set('version', JSON.stringify(version))
  return `/api/content-audio/${contentId}?${query}`
}

/** `onDone`: the reading is over, or there is no audio to read. */
export function useContentAudio(url: string, onDone?: () => void) {
  const [state, setState] = useState<State>('idle')
  const [track, setTrack] = useState<Track | null>(null)
  const speech = useSharedSpeech()
  // Index of the next expansion chunk to read; reset when the reading starts over.
  const nextChunk = useRef(0)
  // Bumped on close: a chunk still being fetched for an older session is dropped.
  const session = useRef(0)
  // The bar's play state, held here so another voice can pause it (the
  // player follows `playing` and reports its own play/pause back).
  const [playing, setPlaying] = useState(false)
  // False once another voice took the slot: a press still waiting for the
  // audio, or the next chunk being fetched, then arrives paused.
  const wanted = useRef(false)
  const slot = useVoiceSlot(() => {
    wanted.current = false
    setPlaying(false)
  })

  // Aborted on unmount: a press still waiting for the audio must not start
  // it once the visitor has left the modal. (Unmounting the bar removes its
  // `<audio>` element, which pauses it.)
  const unmounted = useRef<AbortController | null>(null)
  useEffect(() => {
    const controller = new AbortController()
    unmounted.current = controller
    return () => controller.abort()
  }, [])

  // A chunk's object URL lives as long as it is the bar's track.
  const src = track?.src
  useEffect(
    () => () => {
      if (src?.startsWith('blob:')) URL.revokeObjectURL(src)
    },
    [src],
  )

  const prepare = async () => {
    const signal = unmounted.current?.signal
    if (!signal) return
    setState('preparing')
    // The press takes the voice now (muting the guide), so the last voice
    // asked for wins even if the audio takes a while.
    wanted.current = true
    slot.claim()
    const ready = await audioReady(url, signal)
    if (signal.aborted) return
    if (!ready) {
      setState('unavailable')
      onDone?.()
      return
    }
    speech?.stop()
    nextChunk.current = 0
    openTrack({ src: url, autoPlay: true })
    setState('open')
  }

  /** Shows `next` in the bar, playing it if asked and the voice is still ours. */
  const openTrack = (next: Track) => {
    setTrack(next)
    setPlaying(next.autoPlay && wanted.current)
  }

  /**
   * The track after the one that just ended: the next "Tell me more" chunk,
   * waiting for a step still being written, or, once all are read, the
   * stored audio again, rewound and paused.
   */
  const playNext = async () => {
    const signal = unmounted.current?.signal
    const current = session.current
    const stale = () => !signal || signal.aborted || session.current !== current
    for (;;) {
      const { chunks, pending } = expansionChunks()
      if (stale()) return
      const index = nextChunk.current
      if (index < chunks.length) {
        nextChunk.current = index + 1
        const response = await fetch('/api/speech', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: chunks[index] }),
          signal,
        }).catch(() => null)
        // A chunk that can't be spoken is skipped rather than ending the reading.
        const blob = response?.ok ? await response.blob().catch(() => null) : null
        if (stale()) return
        if (!blob) continue
        openTrack({
          src: URL.createObjectURL(blob),
          autoPlay: true,
          part: { index: index + 1, total: chunks.length },
        })
        return
      }
      if (!pending) break
      await wait(500)
    }
    nextChunk.current = 0
    openTrack({ src: url, autoPlay: false })
    onDone?.()
  }

  const close = () => {
    session.current += 1
    nextChunk.current = 0
    wanted.current = false
    slot.release()
    setPlaying(false)
    setTrack(null)
    setState('idle')
  }

  /** The player's own play and pause, and the voice bar resuming it. */
  const onPlayChange = (now: boolean) => {
    setPlaying(now)
    // Playing (the play button too) takes the voice; a pause gives it back.
    if (now) {
      wanted.current = true
      slot.claim()
      speech?.stop()
    } else slot.release()
  }

  return { state, track, playing, prepare, playNext, onPlayChange, close }
}

/**
 * Asks the route until the audio is ready (true), while it is being
 * generated or translated; false once it says anything else or after
 * `MAX_POLLS`. Stops early when `signal` aborts (the button unmounted).
 */
async function audioReady(url: string, signal: AbortSignal) {
  for (let poll = 0; poll < MAX_POLLS && !signal.aborted; poll++) {
    const response = await fetch(`${url}&check=1`, { cache: 'no-store', signal }).catch(() => null)
    const { status } = ((await response?.json().catch(() => null)) ?? {}) as { status?: string }
    if (status === 'ready') return true
    if (status !== 'pending' && status !== 'translating') return false
    await wait(POLL_MS)
  }
  return false
}
