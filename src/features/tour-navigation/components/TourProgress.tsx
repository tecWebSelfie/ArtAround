'use client'

/**
 * Progress bar of a tour: Start, the ordered stops, then Quiz or End. Rendered
 * by `NavigationHeader` (feature: Tour navigation, docs/tour-quiz.md).
 */

import { Tour } from '@/payload-types'
import { Scroller, Text, ThemeIcon, Tooltip, UnstyledButton } from '@mantine/core'
import { useParams, useRouter, useSearchParams } from 'next/navigation'
import {
  tourContentPath,
  tourNavigationPath,
  tourQuizPath,
  withNavigationPosition,
  withNavigationValue,
} from '@/features/tour-navigation/lib/tour-navigation'
import { formatDuration } from '@/lib/duration'
import { Check, Flag, ListChecks } from 'lucide-react'
import { useIsGroupGuest } from '@/features/group-tours/components/GroupProvider'
import { Fragment, useEffect, useRef, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import classes from './navigation-desktop.module.css'

type StopState = 'done' | 'current' | 'todo'

/**
 * A segment leads to the stop after it: full once that stop is done, half
 * while it is the one being walked to, empty beyond.
 */
const SEGMENT_FILL = { done: 'full', current: 'half', todo: 'none' } as const

/**
 * The tour as a measured timeline (live Impeccable session, 2026-12): the
 * stops named in order, joined by segments as long as the stop they lead to
 * takes to read, filled up to the visitor (the leg in progress half way), so
 * the bar and the stops are one row and "how much is left" reads at a
 * glance. The current stop is the only filled marker, larger and ringed, in
 * a tinted outlined pill with its name bold; done stops step back (a check,
 * dimmed), the ones ahead stay neutral.
 *
 * The ordered contents are the main quest; selecting one opens it without
 * moving the cursor. Two bookends frame them, always there so the row keeps
 * one shape for the whole visit:
 * - "Start", the tour's start entrance named under it (the author's, else the
 *   one nearest the first stop: `tourStartEntrance`); done from the moment the
 *   tour begins. Selecting it returns to the plain tour route (it clears a
 *   destination the visitor chose), never moving their position.
 * - "Quiz" when the tour has one: selectable at any time (the quiz intro warns
 *   about stops still ahead). Otherwise "End", which only marks the finish:
 *   it can't be selected, since nothing lies there to open, and it becomes the
 *   current step once every stop is done.
 * For group guests it is read-only progress: the host chooses the steps.
 * `contents` holds the visitable stops only: stops that can no longer be
 * visited were dropped before navigation (`visitableTour`), so the row
 * never shows a greyed or "skipped" stop. A long tour scrolls sideways, the
 * current stop kept in view.
 */
export function TourProgress({
  contents,
  step,
  entranceLabel,
  hasQuiz = false,
}: {
  contents: Tour['contents']
  step: number
  entranceLabel?: string
  hasQuiz?: boolean
}) {
  const activeStep = useRef<HTMLLIElement | null>(null)
  // Museum-owned tour URL: `id` is the museum, `tourId` the tour.
  const { lng, id: museumId, tourId } = useParams<{ lng: string; id: string; tourId: string }>()
  const search = useSearchParams()
  const router = useRouter()
  const { t } = useTranslation('tour-navigation')
  const guest = useIsGroupGuest()

  useEffect(() => {
    activeStep.current?.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' })
  }, [step])

  const openStart = () =>
    // "Start" means "back to the plain tour route": it clears the chosen
    // destination without ever writing a position.
    router.replace(
      withNavigationValue(
        tourNavigationPath(lng, museumId, tourId, step),
        search.toString(),
        'to',
        null,
      ),
      { scroll: false },
    )
  const openStop = (contentId: string) =>
    router.push(
      withNavigationPosition(
        tourContentPath(lng, { id: tourId, contents, museum: museumId }, step, contentId),
        search.toString(),
      ),
    )
  const openQuiz = () => router.push(tourQuizPath(lng, tourId, step, search.toString()))

  const stopState = (index: number): StopState =>
    index < step ? 'done' : index === step ? 'current' : 'todo'
  const complete = step >= contents.length
  // Its length: the stop's reading time (a short stop, a short segment),
  // between 1 and 5 shares of the row.
  const weight = (seconds: number | null | undefined) => 1 + Math.min((seconds ?? 0) / 120, 4)

  return (
    <Scroller
      controlSize={44}
      classNames={{ content: classes.progressTrack }}
      // Mantine labels its arrows "Scroll left"/"Scroll right" in English:
      // name the stops they reveal, in the visitor's language.
      startControlProps={{ 'aria-label': t('Earlier stops') }}
      endControlProps={{ 'aria-label': t('Later stops') }}
    >
      <ol
        aria-label={t('Tour progress')}
        className="m-0 flex min-w-full list-none items-center gap-2 p-0"
      >
        <TimelineItem
          state="done"
          marker={<Check size={14} strokeWidth={3} aria-hidden />}
          label={t('Start')}
          detail={entranceLabel}
          onSelect={guest ? undefined : openStart}
        />
        {contents.map((content, index) => {
          const id = typeof content === 'string' ? content : content.id
          const state = stopState(index)
          const seconds = typeof content === 'object' ? content.durationSeconds : null
          return (
            <Fragment key={id}>
              <Segment fill={SEGMENT_FILL[state]} weight={weight(seconds)} />
              <TimelineItem
                ref={state === 'current' ? activeStep : undefined}
                state={state}
                marker={
                  state === 'done' ? (
                    <Check size={14} strokeWidth={3} aria-hidden />
                  ) : (
                    <Text span size="xs" fw={700}>
                      {index + 1}
                    </Text>
                  )
                }
                label={typeof content === 'string' ? `${index + 1}` : content.title}
                // Only the stop's length: what the visitor weighs against
                // the time they have left. Difficulty is theirs to choose
                // (reading options), so it is left off this tight row.
                detail={seconds ? formatDuration(seconds, lng) : undefined}
                onSelect={guest ? undefined : () => openStop(id)}
              />
            </Fragment>
          )
        })}
        <Segment fill={complete ? 'full' : 'none'} weight={1} />
        {/* The quiz when the tour has one (selectable), else "End". */}
        <TimelineItem
          ref={complete ? activeStep : undefined}
          state={complete ? 'current' : 'todo'}
          marker={hasQuiz ? <ListChecks size={14} aria-hidden /> : <Flag size={14} aria-hidden />}
          label={hasQuiz ? t('Quiz') : t('End')}
          onSelect={hasQuiz && !guest ? openQuiz : undefined}
        />
      </ol>
    </Scroller>
  )
}

/** The leg between two stops: its length the reading time, its fill the progress. */
function Segment({ fill, weight }: { fill: 'full' | 'half' | 'none'; weight: number }) {
  return (
    <li
      aria-hidden
      // Filled up to the visitor: full behind, half on the leg they walk.
      className="h-1 min-w-6 rounded-[2px] bg-(--mantine-color-default-border) data-[fill=full]:bg-(--mantine-color-museum-filled) data-[fill=half]:bg-[linear-gradient(90deg,var(--mantine-color-museum-filled)_50%,var(--mantine-color-default-border)_50%)]"
      data-fill={fill}
      style={{ flex: `${weight} 1 0` }}
    />
  )
}

/**
 * One stop of the timeline: its marker, its name, a detail under it (the
 * reading time, the start entrance). A button when it can be opened, plain
 * text otherwise ("End", a guest's read-only row); the current one is
 * `aria-current="step"`.
 */
function TimelineItem({
  ref,
  state,
  marker,
  label,
  detail,
  onSelect,
}: {
  ref?: React.Ref<HTMLLIElement>
  state: StopState
  marker: ReactNode
  label: string
  detail?: string
  onSelect?: () => void
}) {
  const current = state === 'current'
  const body = (
    <>
      <ThemeIcon
        size={current ? 32 : 24}
        radius="xl"
        variant={current ? 'filled' : state === 'done' ? 'light' : 'default'}
        color={current ? 'museum.8' : state === 'done' ? 'museum' : 'gray'}
        autoContrast={current}
        // The current stop's marker is ringed in a tint of the museum colour.
        className={
          current
            ? 'shadow-[0_0_0_4px_color-mix(in_srgb,var(--mantine-color-museum-filled)_30%,transparent)]'
            : undefined
        }
      >
        {marker}
      </ThemeIcon>
      <span className="min-w-0">
        {/* The current stop keeps more of its name; the others yield first. */}
        <Text
          size={current ? 'sm' : 'xs'}
          fw={current ? 700 : 500}
          // A done stop steps back by color only: opacity took its text below AA.
          c={state === 'done' ? 'dimmed' : undefined}
          truncate
          maw={current ? '14rem' : '9rem'}
        >
          {label}
        </Text>
        {detail && (
          <Text size="xs" c="dimmed" truncate maw={current ? '14rem' : '9rem'}>
            {detail}
          </Text>
        )}
      </span>
    </>
  )
  // The current stop sits in a tinted, outlined pill. Done stops are
  // dimmed by the text's color above, never faded (contrast, AA).
  const itemClass = `flex min-h-11 min-w-0 items-center gap-2 rounded-full text-left ${
    current
      ? 'bg-(--mantine-color-museum-light) py-[3px] pr-3.5 pl-[3px] shadow-[inset_0_0_0_1px_var(--mantine-color-museum-outline)]'
      : ''
  }`
  return (
    <li
      ref={ref}
      aria-current={current ? 'step' : undefined}
      data-state={state}
      className="flex shrink-0"
    >
      {onSelect ? (
        <Tooltip label={label} openDelay={400} events={{ hover: true, focus: false, touch: false }}>
          <UnstyledButton onClick={onSelect} className={itemClass}>
            {body}
          </UnstyledButton>
        </Tooltip>
      ) : (
        <span className={itemClass}>{body}</span>
      )}
    </li>
  )
}
