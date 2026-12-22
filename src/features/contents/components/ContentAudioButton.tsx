'use client'

import { Audio } from '@gfazioli/mantine-audio'
import { ActionIcon, Button, Text, useMantineTheme } from '@mantine/core'
import { RotateCcw, Volume2, X } from 'lucide-react'
import { useParams } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { ExpansionRequest } from '@/features/content-expansion/lib/expansion'
import { useSharedSpeech } from '@/features/assistant/lib/speech-context'
import { expansionChunks } from '@/features/content-expansion/lib/read-aloud'
import { useVoiceSlot } from '@/features/assistant/lib/voice-slot'

/**
 * "Listen": plays the displayed base text or selected version in the page's language
 * (`/api/content-audio/[id]`, `src/features/contents/lib/content-audio.ts`). The first press
 * may have to wait while the audio is generated (or the translation it reads
 * is written): the button shows it is preparing and asks the server again
 * every few seconds.
 *
 * Once the audio is ready the button gives way to the audio-guide bar
 * (`@gfazioli/mantine-audio`): back 10 seconds, play/pause, a draggable
 * timeline with the times, and close. So a visitor who missed a sentence can
 * go back and hear it again.
 *
 * After the stored audio, the same bar goes on reading the "Tell me more" texts
 * the visitor has opened so far (`src/features/content-expansion/lib/read-aloud.ts`):
 * each chunk is fetched from `/api/speech` and played as the bar's next track,
 * so the visitor can rewind and pause it like the content's own audio. Starting
 * the bar silences the tour's shared speech player, so no two voices overlap.
 *
 * One voice at a time with the conversational guide too (`voice-slot.ts`,
 * docs/tour-navigation.md → Audio guide): the bar claims the slot whenever it
 * plays, so pressing Listen or play mutes the guide, and unmuting the guide
 * pauses the bar where it is (it stays open, ready to resume).
 *
 * Rendered only next to a readable body: a locked paid content has no audio
 * either (the route refuses it too).
 */

type State = 'idle' | 'preparing' | 'open' | 'unavailable'

/** What the bar plays: the stored audio or one "Tell me more" chunk (`part`, 1-based). */
type Track = { src: string; autoPlay: boolean; part?: { index: number; total: number } }

/** How often, and for how long, to ask whether the audio is ready. */
const POLL_MS = 3_000
const MAX_POLLS = 40

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

export function ContentAudioButton({
  contentId,
  version,
  size = 'compact-sm',
}: {
  contentId: string
  /** `sm` on the content page, as tall as "Manage" beside it. */
  size?: 'compact-sm' | 'sm'
  version?: Extract<ExpansionRequest, { kind: 'version' }>
}) {
  // Storybook and tests may render it outside a `[lng]` route.
  const lng = useParams<{ lng?: string }>()?.lng
  const query = new URLSearchParams({ locale: lng ?? 'en' })
  if (version) query.set('version', JSON.stringify(version))
  const url = `/api/content-audio/${contentId}?${query}`
  // A new language/reader/version owns a fresh player: stale preparation cannot resume.
  return <AudioControl key={url} url={url} size={size} />
}

function AudioControl({ url, size }: { url: string; size: 'compact-sm' | 'sm' }) {
  const { t } = useTranslation('tour-navigation')
  const [state, setState] = useState<State>('idle')
  const [track, setTrack] = useState<Track | null>(null)
  const speech = useSharedSpeech()
  // The player defaults to blue: follow the theme's primary (the museum's, in museum mode).
  const { primaryColor } = useMantineTheme()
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
      return
    }
    speech?.stop()
    nextChunk.current = 0
    openTrack({ src: url, autoPlay: true })
    setState('open')
  }

  /**
   * The track after the one that just ended: the next "Tell me more" chunk,
   * waiting for a step still being written, or, once all are read, the
   * stored audio again, rewound and paused.
   */
  /** Shows `next` in the bar, playing it if asked and the voice is still ours. */
  const openTrack = (next: Track) => {
    setTrack(next)
    setPlaying(next.autoPlay && wanted.current)
  }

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

  if (state === 'open' && track) {
    return (
      <Audio
        // A new track is a new `<audio>` element, started on mount when `playing`.
        key={track.src}
        src={track.src}
        playing={playing}
        onPlayChange={(now) => {
          setPlaying(now)
          // Playing (the play button too) takes the voice; a pause gives it back.
          if (now) {
            wanted.current = true
            slot.claim()
            speech?.stop()
          } else slot.release()
        }}
        onEnded={() => void playNext()}
        // No waveform or spectrum: skips decoding the file a second time.
        disableWebAudio
        variant="bordered"
        color={primaryColor}
        size="lg"
        radius="lg"
        w="100%"
        role="group"
        aria-label={t('Audio guide')}
      >
        {track.part ? (
          <Text size="xs" c="dimmed">
            {t('Tell me more: part {{index}} of {{total}}', track.part)}
          </Text>
        ) : null}
        {/* Timeline on its own row: a phone-wide bar keeps it long enough to drag. */}
        <Audio.Timeline sliderProps={{ thumbLabel: t('Position in the audio') }} />
        <Audio.Controls>
          <Audio.SkipButton
            seconds={-10}
            label={t('Back 10 seconds')}
            icon={<RotateCcw size={20} aria-hidden />}
          />
          <Audio.PlayButton playLabel={t('Play')} pauseLabel={t('Pause')} />
          <Audio.TimeDisplay
            format="current/duration"
            ff="text"
            className="flex-1 tabular-nums"
            ta="start"
          />
          <ActionIcon
            variant="subtle"
            color="gray"
            radius="xl"
            size="xl"
            aria-label={t('Close the player')}
            onClick={close}
          >
            <X size={20} aria-hidden />
          </ActionIcon>
        </Audio.Controls>
      </Audio>
    )
  }

  const label = {
    preparing: t('Preparing the audio'),
    unavailable: t('Audio not available'),
    idle: t('Listen'),
    open: t('Listen'),
  }[state]

  return (
    <Button
      size={size}
      radius="xl"
      variant="light"
      leftSection={<Volume2 size={size === 'sm' ? 18 : 14} aria-hidden />}
      loading={state === 'preparing'}
      disabled={state === 'unavailable'}
      onClick={() => void prepare()}
    >
      {label}
    </Button>
  )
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
