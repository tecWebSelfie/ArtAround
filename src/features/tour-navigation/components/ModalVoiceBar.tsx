'use client'

import { Audio } from '@gfazioli/mantine-audio'
import { ActionIcon, Button, Loader, Text, TextInput, useMantineTheme } from '@mantine/core'
import { ArrowUp, AudioLines, Headphones, Mic, MicOff, RotateCcw, Speech } from 'lucide-react'
import { useParams } from 'next/navigation'
import { useEffect, useEffectEvent, useRef, useState, type ReactNode, type Ref } from 'react'
import { useTranslation } from 'react-i18next'
import { type AudioGuide, useAudioGuide } from '@/features/assistant/hooks/use-audio-guide'
import { useVoiceSlot } from '@/features/assistant/lib/voice-slot'
import {
  type AdaptableContent,
  useContentVersion,
} from '@/features/content-expansion/hooks/use-content-version'
import { useAsk } from '@/features/content-expansion/lib/ask-context'
import { registerReader } from '@/features/content-expansion/lib/read-aloud'
import { MAX_QUESTION_LENGTH } from '@/features/content-expansion/lib/expansion-request'
import { contentAudioUrl, useContentAudio } from '@/features/contents/hooks/use-content-audio'

/**
 * The voice bar at the foot of the map's modals (DESIGN.md → Voice bar;
 * docs/tour-navigation.md → Voice bar): one component for the two things a
 * visitor in front of a work does with the text.
 *
 *   at rest    [ 🎧 Listen to the text ][ 🗣 Ask a question ]
 *   listening  [ ▶ ───●──── 0:12 / 1:30  ↺10          ][ 🗣 ]
 *   asking     (suggested questions)
 *              [ 🎧 ][ Write a question            ≋ Talk ]
 *   talking    [ 🎧 ][ Listening…             🎙 Finish ]
 *
 * The half in use opens and the other folds to its icon, because only one
 * voice speaks at a time (`voice-slot.ts`). It goes back to rest on its own:
 * when the reading ends, when the conversation is ended, and when an empty
 * question is left behind (a press elsewhere, Escape).
 *
 * With the voice assistant on, "Tell me more" is read as soon as it opens, and
 * the listening half opens for it: a voice nobody pressed play for needs its
 * pause in sight. It never cuts a conversation with the guide.
 *
 * "Talk" has a name and its own sign on purpose: a bare microphone beside a
 * text field reads as dictation, and this opens a conversation. Once it is
 * open the microphone can only mean its own switch, so mute is an icon that
 * shows the state (struck through only while off): in a full room the visitor
 * mutes to hear the answer without the people around interrupting it.
 */

/** The open half; listening belongs to one recording, so another version starts at rest. */
type Open = { half: 'listen'; url: string } | { half: 'ask' } | null

/** For a content or a tour stop: its text can be heard and talked about. */
export function ContentVoiceBar({ content }: { content: AdaptableContent }) {
  const lng = useParams<{ lng?: string }>()?.lng ?? 'en'
  const { version } = useContentVersion(content)
  const guide = useAudioGuide(content.id, lng)
  return (
    <VoiceBar audioUrl={contentAudioUrl(content.id, lng, version ?? undefined)} guide={guide} />
  )
}

/**
 * The bar itself. A work has no text of its own to read aloud, nor a guide
 * (which knows contents): without `audioUrl` and `guide` only written
 * questions are offered.
 */
export function VoiceBar({ audioUrl, guide }: { audioUrl?: string; guide?: AudioGuide }) {
  const { t } = useTranslation('tour-navigation')
  const [open, setOpen] = useState<Open>(null)
  const [question, setQuestion] = useState('')
  const bar = useRef<HTMLDivElement>(null)
  // Set when the bar folds under the visitor's focus: the knob that returns takes it.
  const refocus = useRef(false)
  // Opening the question silences the recording; the guide claims for itself when it talks.
  const quiet = useVoiceSlot(() => undefined)

  let half = open?.half ?? null
  if (open?.half === 'listen' && open.url !== audioUrl) half = null
  // Muted or not: a conversation lasts until "Finish".
  const talking = guide?.phase === 'connecting' || guide?.phase === 'live'
  const foldable = half === 'ask' && !talking && !question.trim()

  const fold = () => {
    refocus.current = bar.current?.contains(document.activeElement) ?? false
    setOpen(null)
  }

  // An empty question left behind: a press anywhere else folds the bar. On
  // `click`, not on press down, so the content never moves under the finger.
  useEffect(() => {
    if (!foldable) return
    const onClick = (event: MouseEvent) => {
      // The path, not `contains`: the pressed knob may already be unmounted.
      if (bar.current && !event.composedPath().includes(bar.current)) setOpen(null)
    }
    document.addEventListener('click', onClick)
    return () => document.removeEventListener('click', onClick)
  }, [foldable])

  return (
    <div ref={bar}>
      {half === 'ask' && <AskHints guide={guide} />}
      {/* Aligned at the foot: the player is taller while it names the part it reads. */}
      <div className="flex items-end gap-2">
        {audioUrl && (
          <Half folded={half === 'ask'}>
            <ListenHalf
              key={audioUrl}
              url={audioUrl}
              open={half === 'listen'}
              folded={half === 'ask'}
              talking={talking}
              onOpen={() => setOpen({ half: 'listen', url: audioUrl })}
              onDone={() => setOpen((now) => (now?.half === 'listen' ? null : now))}
            />
          </Half>
        )}
        <Half folded={half === 'listen'}>
          {half === 'ask' ? (
            <AskField
              guide={guide}
              talking={talking}
              question={question}
              onQuestion={setQuestion}
              onFold={foldable ? fold : undefined}
              onEnd={() => {
                guide?.end()
                fold()
              }}
            />
          ) : (
            <Knob
              label={t('Ask a question')}
              icon={<Speech size={20} aria-hidden />}
              folded={half === 'listen'}
              ref={(node) => {
                if (!node || !refocus.current) return
                refocus.current = false
                node.focus()
              }}
              onClick={() => {
                quiet.claim()
                setOpen({ half: 'ask' })
              }}
            />
          )}
        </Half>
      </div>
    </div>
  )
}

/** One side of the bar: it grows to the space it needs, or folds to a 48px circle. */
function Half({ folded, children }: { folded: boolean; children: ReactNode }) {
  return (
    <div
      className={`min-w-12 shrink basis-0 transition-[flex-grow] duration-300 ease-settle motion-reduce:transition-none ${folded ? 'grow-0' : 'grow'}`}
    >
      {children}
    </div>
  )
}

/** A half at rest: icon and name, or the icon alone (still named) once folded. */
function Knob({
  label,
  icon,
  folded,
  loading,
  disabled,
  onClick,
  ref,
}: {
  label: string
  icon: ReactNode
  folded: boolean
  loading?: boolean
  disabled?: boolean
  onClick: () => void
  ref?: Ref<HTMLButtonElement>
}) {
  if (folded) {
    return (
      <ActionIcon
        ref={ref}
        variant="light"
        radius="xl"
        size={48}
        aria-label={label}
        title={label}
        loading={loading}
        disabled={disabled}
        onClick={onClick}
      >
        {icon}
      </ActionIcon>
    )
  }
  return (
    <Button
      ref={ref}
      variant="light"
      radius="xl"
      fullWidth
      h={48}
      px={6}
      leftSection={icon}
      loading={loading}
      disabled={disabled}
      onClick={onClick}
      // A longer language wraps onto a second line instead of being cut.
      classNames={{
        section: 'me-1.5',
        label: 'whitespace-normal text-start leading-tight',
      }}
    >
      {label}
    </Button>
  )
}

/** "Listen to the text", then its player on one row. */
function ListenHalf({
  url,
  open,
  folded,
  talking,
  onOpen,
  onDone,
}: {
  url: string
  open: boolean
  folded: boolean
  /** The guide has the visitor's ear: nothing starts reading on its own. */
  talking: boolean
  onOpen: () => void
  onDone: () => void
}) {
  const { t } = useTranslation('tour-navigation')
  const { primaryColor } = useMantineTheme()
  const audio = useContentAudio(url, onDone)
  const { state, track } = audio
  const read = useEffectEvent((id: symbol) => {
    if (!talking && audio.readFrom(id)) onOpen()
  })
  const stop = useEffectEvent(() => audio.stopReading())
  useEffect(() => registerReader({ read: (id) => read(id), stop: () => stop() }), [])
  const label = {
    idle: t('Listen to the text'),
    open: t('Listen to the text'),
    preparing: t('Preparing the audio'),
    unavailable: t('Audio not available'),
  }[state]
  const player = open && track

  return (
    <>
      {!player && (
        <Knob
          label={label}
          icon={<Headphones size={20} aria-hidden />}
          folded={folded}
          loading={state === 'preparing'}
          disabled={state === 'unavailable'}
          onClick={() => {
            onOpen()
            // Folded while paused: it goes on from where it was.
            if (track) audio.onPlayChange(true)
            else void audio.prepare()
          }}
        />
      )}
      {track && (
        // Kept mounted while the question is open, so the place isn't lost.
        <Audio
          // A new track is a new `<audio>` element, started on mount when `playing`.
          key={track.src}
          src={track.src}
          playing={audio.playing}
          onPlayChange={audio.onPlayChange}
          onEnded={() => void audio.playNext()}
          // No waveform or spectrum: skips decoding the file a second time.
          disableWebAudio
          variant="minimal"
          color={primaryColor}
          size="lg"
          p={0}
          display={player ? undefined : 'none'}
          role="group"
          aria-label={t('Audio guide')}
        >
          {/* On its own row: beside the times it was cut on a phone. */}
          {track.part ? (
            <Text size="xs" c="dimmed" px={4}>
              {t('Tell me more: part {{index}} of {{total}}', track.part)}
            </Text>
          ) : null}
          <Audio.Controls>
            <Audio.PlayButton variant="light" playLabel={t('Play')} pauseLabel={t('Pause')} />
            {/* The times under the timeline: on a phone it stays long enough to drag. */}
            <div className="flex min-w-0 flex-1 flex-col">
              <Audio.Timeline sliderProps={{ thumbLabel: t('Position in the audio') }} />
              <Audio.TimeDisplay
                format="current/duration"
                ff="text"
                fz="xs"
                c="dimmed"
                px={4}
                ta="start"
                className="tabular-nums"
              />
            </div>
            <Audio.SkipButton
              seconds={-10}
              label={t('Back 10 seconds')}
              icon={<RotateCcw size={20} aria-hidden />}
            />
          </Audio.Controls>
        </Audio>
      )}
    </>
  )
}

/**
 * Above the open question: ideas for what to ask, or, once a conversation is
 * on, its last exchange in writing, for whoever can't hear the guide.
 */
function AskHints({ guide }: { guide?: AudioGuide }) {
  const { t } = useTranslation('tour-navigation')
  const asking = useAsk()
  if (guide?.phase === 'error') {
    return (
      <Text size="sm" c="dimmed" role="status" pb="xs">
        {t("The guide isn't available right now. Try again in a minute.")}
      </Text>
    )
  }
  if (guide?.phase === 'live' && (guide.heard || guide.reply)) {
    return (
      <div role="status" className="max-h-[30svh] overflow-y-auto pb-(--mantine-spacing-xs)">
        {guide.heard ? (
          <Text size="sm" c="dimmed" fw={700}>
            “{guide.heard}”
          </Text>
        ) : null}
        {guide.reply ? <Text className="max-w-[68ch]">{guide.reply}</Text> : null}
      </div>
    )
  }
  if (!asking) return null
  const suggestions = [
    t('What should I look at?'),
    t('Who made it, and why?'),
    t('What does it mean?'),
  ].filter((suggestion) => !asking.turns.some((turn) => turn.question === suggestion))
  if (!suggestions.length) return null
  return (
    // One row that scrolls sideways, to the modal's edges.
    <div
      role="group"
      aria-label={t('Questions you can ask')}
      className="-mx-2.5 flex gap-2 overflow-x-auto px-2.5 pt-0.5 pb-2.5 [scrollbar-width:none]"
    >
      {suggestions.map((suggestion) => (
        <Button
          key={suggestion}
          size="compact-sm"
          h={32}
          radius="xl"
          variant="light"
          className="shrink-0"
          disabled={asking.busy}
          onClick={() => asking.ask(suggestion)}
        >
          {suggestion}
        </Button>
      ))}
    </div>
  )
}

/** The open question: write it, or talk with the guide. */
function AskField({
  guide,
  talking,
  question,
  onQuestion,
  onFold,
  onEnd,
}: {
  guide?: AudioGuide
  talking: boolean
  question: string
  onQuestion: (question: string) => void
  /** Folds the bar; missing while there is something to lose. */
  onFold?: () => void
  onEnd: () => void
}) {
  const { t } = useTranslation('tour-navigation')
  const asking = useAsk()
  const input = useRef<HTMLInputElement>(null)
  const talk = useRef<HTMLButtonElement>(null)
  // The pressed knob is gone: focus moves in. With a touch screen it goes to
  // "Talk", since focusing the field would raise the keyboard over the text.
  useEffect(() => {
    const touch = !window.matchMedia('(hover: hover)').matches
    const next = touch && talk.current ? talk.current : input.current
    next?.focus({ preventScroll: true })
  }, [])

  let status = guide?.micOn ? t('Listening…') : t('Microphone off')
  if (guide?.phase === 'connecting' || guide?.agentState === 'thinking') status = t('One moment…')
  else if (guide?.agentState === 'speaking') status = t('The guide is answering…')
  const written = question.trim().length > 0

  return (
    <form
      className="flex h-12 items-center gap-1 rounded-full border border-(--mantine-color-default-border) ps-4 pe-px focus-within:border-(--mantine-primary-color-filled)"
      onSubmit={(event) => {
        event.preventDefault()
        if (question.trim().length < 2 || asking?.busy) return
        asking?.ask(question)
        onQuestion('')
      }}
    >
      {talking ? (
        <Text size="sm" fw={600} lh={1.2} lineClamp={2} role="status" className="min-w-0 flex-1">
          {status}
        </Text>
      ) : (
        <TextInput
          ref={input}
          variant="unstyled"
          size="md"
          className="min-w-0 flex-1"
          aria-label={t('Write a question')}
          placeholder={t('Write a question')}
          value={question}
          maxLength={MAX_QUESTION_LENGTH}
          enterKeyHint="send"
          onChange={(event) => onQuestion(event.currentTarget.value)}
          // Escape folds an empty question before it closes the whole modal.
          data-mantine-stop-propagation={onFold ? 'true' : undefined}
          onKeyDown={(event) => {
            if (event.key === 'Escape') onFold?.()
          }}
        />
      )}
      {guide?.phase === 'live' && (
        <ActionIcon
          variant={guide.micOn ? 'subtle' : 'light'}
          color="gray"
          radius="xl"
          size={44}
          aria-label={guide.micOn ? t('Mute') : t('Unmute')}
          title={guide.micOn ? t('Mute') : t('Unmute')}
          onClick={guide.toggleMic}
        >
          {guide.micOn ? <Mic size={20} aria-hidden /> : <MicOff size={20} aria-hidden />}
        </ActionIcon>
      )}
      {(written || !guide) && !talking ? (
        <ActionIcon
          type="submit"
          variant="filled"
          color="museum.8"
          autoContrast
          radius="xl"
          size={44}
          aria-label={t('Ask')}
          title={t('Ask')}
          disabled={question.trim().length < 2 || asking?.busy}
        >
          {asking?.busy ? <Loader size={16} /> : <ArrowUp size={20} aria-hidden />}
        </ActionIcon>
      ) : (
        // One button for both ends of the conversation, so focus stays on it.
        <Button
          ref={talk}
          variant={talking ? 'filled' : 'light'}
          radius="xl"
          h={44}
          px="md"
          className="shrink-0"
          aria-label={talking ? undefined : t('Talk to the guide')}
          leftSection={talking ? undefined : <AudioLines size={18} aria-hidden />}
          onClick={talking ? onEnd : guide?.toggleMic}
        >
          {talking ? t('Finish') : t('Talk')}
        </Button>
      )}
    </form>
  )
}
