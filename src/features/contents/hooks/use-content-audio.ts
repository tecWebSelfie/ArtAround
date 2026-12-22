'use client'

import { useParams } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import type { ExpansionRequest } from '@/features/content-expansion/lib/expansion'
import { useSharedSpeech } from '@/features/assistant/lib/speech-context'
import { chunksBefore, expansionChunks } from '@/features/content-expansion/lib/read-aloud'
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
 * With the assistant on, the voice bar also reads a "Tell me more" step the
 * moment it opens (`readFrom`), without the stored audio before it, and goes
 * back to `idle` when the steps are over.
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
  // Picks the native voice of the page's language for the "Tell me more" chunks.
  const language = useParams<{ lng?: string }>()?.lng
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
  // What is going on now, for `readFrom` and `stopReading`: an expansion can
  // close and another open in one commit, before `playing` is rendered.
  const live = useRef({ playing: false, waiting: false, inSteps: false, only: false })
  const play = (now: boolean) => {
    live.current.playing = now
    setPlaying(now)
  }
  const slot = useVoiceSlot(() => {
    wanted.current = false
    play(false)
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
    Object.assign(live.current, { waiting: true, inSteps: false, only: false })
    // The press takes the voice now (muting the guide), so the last voice
    // asked for wins even if the audio takes a while.
    wanted.current = true
    slot.claim()
    const ready = await audioReady(url, signal)
    if (signal.aborted) return
    live.current.waiting = false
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
    play(next.autoPlay && wanted.current)
  }

  /**
   * The track after the one that just ended: the next "Tell me more" chunk,
   * waiting for a step still being written, or, once all are read, the
   * stored audio again, rewound and paused (nothing, if only the steps were read).
   */
  const playNext = async () => {
    const signal = unmounted.current?.signal
    const current = session.current
    const stale = () => !signal || signal.aborted || session.current !== current
    Object.assign(live.current, { waiting: true, inSteps: true })
    for (;;) {
      const { chunks, pending } = expansionChunks()
      if (stale()) return
      const index = nextChunk.current
      if (index < chunks.length) {
        nextChunk.current = index + 1
        // A chunk that can't be spoken is skipped rather than ending the reading.
        const blob = await spokenChunk({ text: chunks[index], language }, signal)
        if (stale()) return
        if (!blob) continue
        live.current.waiting = false
        // The assistant's own reply gives way to the text it opened.
        if (wanted.current) speech?.stop()
        setState('open')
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
    // The stored audio may not exist yet: only a press on "Listen" asks for it.
    if (live.current.only) close()
    else {
      Object.assign(live.current, { waiting: false, inSteps: false })
      nextChunk.current = 0
      openTrack({ src: url, autoPlay: false })
    }
    onDone?.()
  }

  const close = () => {
    session.current += 1
    nextChunk.current = 0
    wanted.current = false
    Object.assign(live.current, { waiting: false, inSteps: false, only: false })
    slot.release()
    play(false)
    setTrack(null)
    setState('idle')
  }

  /**
   * Reads the "Tell me more" steps from this one on, on its own (the
   * assistant is on). False when a reading is under way: it gets to the new
   * step by itself, in page order.
   */
  const readFrom = (id: symbol) => {
    if (live.current.playing || live.current.waiting) return false
    session.current += 1
    live.current.only = true
    nextChunk.current = chunksBefore(id)
    wanted.current = true
    slot.claim()
    setTrack(null)
    setState('preparing')
    void playNext()
    return true
  }

  /** The steps left the screen: stops if it was reading them, or about to. */
  const stopReading = () => {
    if (!live.current.inSteps) return
    close()
    onDone?.()
  }

  /** The player's own play and pause, and the voice bar resuming it. */
  const onPlayChange = (now: boolean) => {
    play(now)
    // Playing (the play button too) takes the voice; a pause gives it back.
    if (now) {
      wanted.current = true
      slot.claim()
      speech?.stop()
    } else slot.release()
  }

  return { state, track, playing, prepare, playNext, onPlayChange, close, readFrom, stopReading }
}

/** One "Tell me more" chunk as audio; null when it can't be spoken. */
async function spokenChunk(chunk: { text?: string; language?: string }, signal?: AbortSignal) {
  const response = await fetch('/api/speech', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(chunk),
    signal,
  }).catch(() => null)
  return response?.ok ? response.blob().catch(() => null) : null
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
