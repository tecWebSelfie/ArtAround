'use client'

/**
 * Progress bar of a tour: Start, the ordered stops, then Quiz or End. Rendered
 * by `NavigationHeader` (feature: Tour navigation, docs/tour-quiz.md).
 */

import { Tour } from '@/payload-types'
import {
  Popover,
  ScrollArea,
  Scroller,
  Text,
  ThemeIcon,
  Timeline,
  TimelineItem as MantineTimelineItem,
  Tooltip,
  UnstyledButton,
  VisuallyHidden,
  useMatches,
} from '@mantine/core'
import { useDisclosure, useMounted } from '@mantine/hooks'
import { useParams, useRouter, useSearchParams } from 'next/navigation'
import {
  tourContentPath,
  tourNavigationPath,
  tourQuizPath,
  withNavigationPosition,
  withNavigationValue,
} from '@/features/tour-navigation/lib/tour-navigation'
import { formatDuration } from '@/lib/duration'
import { Check, ChevronDown, Flag, ListChecks } from 'lucide-react'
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
 * glance. The current stop is the only filled marker, a little larger, in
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
 *
 * Below md there is no width for a row of names: only the current stop shows,
 * over a bar with a segment per stop, and a tap drops down the whole list
 * (`StopsDropdown`).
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

  // The row (from md) or the drop-down (below): both are in the server's HTML,
  // CSS showing the right one, so nothing jumps on load; once mounted only
  // that one stays, and every stop's name is on the page once.
  const mounted = useMounted()
  const wide = useMatches({ base: false, md: true })
  // Also when the row appears (`wide`: a tablet turned sideways).
  useEffect(() => {
    activeStep.current?.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' })
  }, [step, wide])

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

  const complete = step >= contents.length
  const stops: ProgressStop[] = [
    {
      key: 'start',
      state: 'done',
      marker: <Check size={14} strokeWidth={3} aria-hidden />,
      label: t('Start'),
      detail: entranceLabel,
      onSelect: guest ? undefined : openStart,
    },
    ...contents.map((content, index): ProgressStop => {
      const id = typeof content === 'string' ? content : content.id
      const state = index < step ? 'done' : index === step ? 'current' : 'todo'
      const seconds = typeof content === 'object' ? content.durationSeconds : null
      return {
        key: id,
        state,
        marker:
          state === 'done' ? (
            <Check size={14} strokeWidth={3} aria-hidden />
          ) : (
            <Text span size="xs" fw={700}>
              {index + 1}
            </Text>
          ),
        label: typeof content === 'string' ? `${index + 1}` : content.title,
        // Only the stop's length: what the visitor weighs against the time
        // they have left. Difficulty is theirs to choose (reading options),
        // so it is left off this tight row.
        detail: seconds ? formatDuration(seconds, lng) : undefined,
        onSelect: guest ? undefined : () => openStop(id),
        leg: {
          fill: SEGMENT_FILL[state],
          // Its length: the stop's reading time (a short stop, a short
          // segment), between 1 and 5 shares of the row.
          weight: 1 + Math.min((seconds ?? 0) / 120, 4),
        },
      }
    }),
    // The quiz when the tour has one (selectable), else "End".
    {
      key: 'end',
      state: complete ? 'current' : 'todo',
      marker: hasQuiz ? <ListChecks size={14} aria-hidden /> : <Flag size={14} aria-hidden />,
      label: hasQuiz ? t('Quiz') : t('End'),
      onSelect: hasQuiz && !guest ? openQuiz : undefined,
      leg: { fill: complete ? 'full' : 'none', weight: 1 },
    },
  ]

  return (
    <>
      {(!mounted || !wide) && (
        <div className="from-md:hidden">
          <StopsDropdown stops={stops} />
        </div>
      )}
      {(!mounted || wide) && (
        <div className="hidden from-md:block">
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
              {stops.map(({ key, leg, ...stop }) => (
                <Fragment key={key}>
                  {leg && (
                    <li
                      aria-hidden
                      className={`min-w-6 ${SEGMENT_CLASS}`}
                      data-fill={leg.fill}
                      style={{ flex: `${leg.weight} 1 0` }}
                    />
                  )}
                  <TimelineItem ref={stop.state === 'current' ? activeStep : undefined} {...stop} />
                </Fragment>
              ))}
            </ol>
          </Scroller>
        </div>
      )}
    </>
  )
}

/** One stop (or bookend) of the tour, as the row and the drop-down both show it. */
type ProgressStop = {
  key: string
  state: StopState
  marker: ReactNode
  label: string
  /** The reading time, or the start entrance. */
  detail?: string
  /** Opens it; absent where nothing can be opened ("End", a group guest). */
  onSelect?: () => void
  /** The leg that leads to it: how much of it is walked, how long it is. */
  leg?: { fill: 'full' | 'half' | 'none'; weight: number }
}

/** A leg's bar, filled up to the visitor: full behind, half on the leg they walk. */
const SEGMENT_CLASS =
  'h-1 rounded-[2px] bg-(--mantine-color-default-border) data-[fill=full]:bg-(--mantine-color-museum-filled) data-[fill=half]:bg-[linear-gradient(90deg,var(--mantine-color-museum-filled)_50%,var(--mantine-color-default-border)_50%)]'

/**
 * The phone's progress: the current stop across the card, over a bar with one
 * segment per stop (how far along at a glance), and, on a tap, every stop in
 * a list that drops from it, open at the current one. The list is the same
 * vertical timeline as "Directions to …" (DirectionsBar).
 */
function StopsDropdown({ stops }: { stops: ProgressStop[] }) {
  const { t } = useTranslation('tour-navigation')
  const [opened, { toggle, close }] = useDisclosure(false)
  const active = stops.findIndex(({ state }) => state === 'current')
  const current = stops[active]
  if (!current) return null
  return (
    <Popover
      opened={opened}
      onDismiss={close}
      width="target"
      position="bottom"
      offset={8}
      radius="lg"
      shadow="md"
      trapFocus
      returnFocus
    >
      <Popover.Target>
        <UnstyledButton
          onClick={toggle}
          className="flex w-full flex-col gap-2 rounded-(--mantine-radius-lg)"
        >
          <span className="flex min-h-11 w-full min-w-0 items-center gap-2 rounded-full bg-(--mantine-color-museum-light) py-1 pr-3 pl-2 shadow-[inset_0_0_0_1px_var(--mantine-color-museum-outline)]">
            <StopMarker state="current">{current.marker}</StopMarker>
            <span className="min-w-0 flex-1">
              <Text size="sm" fw={700} truncate>
                {current.label}
              </Text>
              {current.detail && (
                <Text size="xs" c="dimmed" truncate>
                  {current.detail}
                </Text>
              )}
            </span>
            <VisuallyHidden>{t('All the stops')}</VisuallyHidden>
            <ChevronDown
              size={18}
              aria-hidden
              className={`shrink-0 transition-transform motion-reduce:transition-none ${opened ? 'rotate-180' : ''}`}
            />
          </span>
          <span aria-hidden className="flex w-full gap-0.5 px-2">
            {stops.map(
              ({ key, leg }) =>
                leg && (
                  <span
                    key={key}
                    className={`min-w-0 ${SEGMENT_CLASS}`}
                    data-fill={leg.fill}
                    style={{ flex: `${leg.weight} 1 0` }}
                  />
                ),
            )}
          </span>
        </UnstyledButton>
      </Popover.Target>
      <Popover.Dropdown p={0} aria-label={t('All the stops')}>
        {/* Leaves the dock in sight; a long tour scrolls inside. */}
        <ScrollArea.Autosize mah="min(55dvh, 28rem)" type="auto">
          <div className="px-(--mantine-spacing-md) py-(--mantine-spacing-sm)">
            <Timeline active={active} bulletSize={24} lineWidth={2} color="museum">
              {stops.map((stop) => (
                <DropdownStop key={stop.key} stop={stop} onClose={close} />
              ))}
            </Timeline>
          </div>
        </ScrollArea.Autosize>
      </Popover.Dropdown>
    </Popover>
  )
}

/** One stop of the drop-down: its whole row opens it and closes the list. */
function DropdownStop({
  stop: { state, marker, label, detail, onSelect },
  onClose,
  ...timeline
}: {
  stop: ProgressStop
  onClose: () => void
}) {
  const current = state === 'current'
  // The list opens where the visitor is.
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (current) ref.current?.scrollIntoView({ block: 'center' })
  }, [current])
  const body = (
    <>
      <Text size="sm" fw={current ? 700 : 500} c={state === 'done' ? 'dimmed' : undefined} lh={1.3}>
        {label}
      </Text>
      {detail && (
        <Text size="xs" c="dimmed">
          {detail}
        </Text>
      )}
    </>
  )
  // 44px rows around the timeline's own spacing (The Navigation Reach Rule).
  const row = 'block min-h-11 w-full'
  return (
    <MantineTimelineItem
      // The timeline hands each item its place in the list (active, line).
      {...timeline}
      ref={ref}
      bullet={marker}
      mt={0}
      aria-current={current ? 'step' : undefined}
      data-state={state}
    >
      {onSelect ? (
        <UnstyledButton
          className={row}
          onClick={() => {
            onClose()
            onSelect()
          }}
        >
          {body}
        </UnstyledButton>
      ) : (
        <div className={row}>{body}</div>
      )}
    </MantineTimelineItem>
  )
}

/** A stop's round marker: filled for the current one, a light check once done. */
function StopMarker({ state, children }: { state: StopState; children: ReactNode }) {
  const current = state === 'current'
  return (
    <ThemeIcon
      size={current ? 28 : 24}
      radius="xl"
      variant={current ? 'filled' : state === 'done' ? 'light' : 'default'}
      color={current ? 'museum.8' : state === 'done' ? 'museum' : 'gray'}
      autoContrast={current}
      className="shrink-0"
    >
      {children}
    </ThemeIcon>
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
} & Omit<ProgressStop, 'key' | 'leg'>) {
  const current = state === 'current'
  const body = (
    <>
      <StopMarker state={state}>{marker}</StopMarker>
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
  // The current stop sits in a tinted, outlined pill, its marker as far from
  // the pill's side as from its top (28px in 44px). Done stops are
  // dimmed by the text's color above, never faded (contrast, AA).
  const itemClass = `flex min-h-11 min-w-0 items-center gap-2 rounded-full text-left ${
    current
      ? 'bg-(--mantine-color-museum-light) py-1 pr-4 pl-2 shadow-[inset_0_0_0_1px_var(--mantine-color-museum-outline)]'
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
