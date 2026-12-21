'use client'

/**
 * The directions strip under the map header: one strip for every route state
 * (see DESIGN.md, The One Strip Rule). `useStepSentence` is shared with voice
 * guidance so spoken and written steps never differ. Rendered by `TourNavigation`
 * and `use-tour-navigation`.
 */

import type { DirectionStep } from '@/features/tour-navigation/lib/tour-directions'
import {
  ActionIcon,
  Box,
  Group,
  Modal,
  Text,
  Timeline,
  TimelineItem,
  UnstyledButton,
} from '@mantine/core'
import { useDisclosure } from '@mantine/hooks'
import {
  ChevronLeft,
  ChevronRight,
  Footprints,
  MapPinCheck,
  MapPinOff,
  Navigation,
  type LucideIcon,
} from 'lucide-react'
import { useCallback, type ComponentProps } from 'react'
import { useTranslation } from 'react-i18next'
import { PositionPrompt } from './PositionPrompt'
import { useFloorLabel } from '../hooks/use-floor-label'

/**
 * Localized sentence for one direction step. The UI shows it, and voice
 * guidance speaks exactly the same words, so they can never disagree.
 * Room and door names come from the museum map as staff named them.
 */
export function useStepSentence() {
  const { t } = useTranslation('tour-navigation')
  const floorLabel = useFloorLabel()
  return useCallback(
    (step: DirectionStep, destination: string) => {
      switch (step.kind) {
        case 'start':
          return step.room ? t('Start in {{room}}', { room: step.room }) : t('Start walking')
        case 'enter': {
          if (!step.door) {
            return bySide(step.turn, {
              left: t('Turn left into {{room}}', { room: step.room }),
              right: t('Turn right into {{room}}', { room: step.room }),
              ahead: t('Continue into {{room}}', { room: step.room }),
            })
          }
          const values = { door: step.door, room: step.room }
          return bySide(step.turn, {
            left: t('Turn left through {{door}} into {{room}}', values),
            right: t('Turn right through {{door}} into {{room}}', values),
            ahead: t('Go straight through {{door}} into {{room}}', values),
          })
        }
        case 'floor': {
          const floor = floorLabel(step.to)
          if (step.via === 'lift') return t('Take the lift to {{floor}}', { floor })
          return step.direction === 'up'
            ? t('Take the stairs up to {{floor}}', { floor })
            : t('Take the stairs down to {{floor}}', { floor })
        }
        case 'arrive':
          return bySide(step.side, {
            left: t('{{destination}} is on your left', { destination }),
            right: t('{{destination}} is on your right', { destination }),
            ahead: t('{{destination}} is ahead', { destination }),
          })
      }
    },
    [t, floorLabel],
  )
}

/** The sentence for a turn or a side: left, right, or anything else (ahead). */
function bySide(
  side: string | undefined,
  sentences: { left: string; right: string; ahead: string },
) {
  if (side === 'left') return sentences.left
  if (side === 'right') return sentences.right
  return sentences.ahead
}

/** Keep the assistant mounted while route status changes; only its layout moves. */
function DirectionsLayout({
  children,
  trailingControl,
  active = false,
  tall = false,
  dense = false,
}: {
  children: React.ReactNode
  trailingControl?: React.ReactNode
  active?: boolean
  /** In the dock: one 44px control high, like the groups beside it. */
  dense?: boolean
  /** Several rows (the opened "Where are you?"): the assistant sits by the first. */
  tall?: boolean
}) {
  return (
    <div className="@container">
      <div
        className={
          active
            ? `grid ${dense ? 'min-h-11' : 'min-h-12'} grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-1 @min-[22rem]:grid-cols-[auto_minmax(0,1fr)_auto_auto]`
            : `flex gap-2 ${tall ? 'items-start' : 'items-center'}`
        }
      >
        <div className={active ? 'contents' : 'min-w-0 flex-1'}>{children}</div>
        <div
          className={
            active
              ? 'col-start-3 row-start-2 justify-self-end @min-[22rem]:col-start-4 @min-[22rem]:row-start-1'
              : 'ml-auto shrink-0'
          }
        >
          {trailingControl}
        </div>
      </div>
    </div>
  )
}

/** What the strip shows instead of steps. */
export type DirectionsStatus =
  | 'complete'
  | 'no-position'
  | 'here'
  | 'unavailable'
  // Only stairs lead there: the visitor learns it is about the wheelchair
  // route, which they can switch off, not that the place can't be reached.
  | 'no-step-free-route'
  | 'no-destination'
  | 'loading'

/**
 * The navbar's directions space (most of its width, beside the assistant
 * button). It shows one step at a time; arrows move between steps, GPS progress
 * moves them automatically, and tapping the step opens every step at once.
 * Tour status messages (completed, no route) are states of this same space
 * rather than extra rows. Without a confirmed position or a destination there
 * are no directions to give, so the whole strip becomes the call to choose them.
 */
export function DirectionsBar({
  steps,
  current,
  onCurrentChange,
  destination,
  status,
  onSearch,
  action,
  trailingControl,
  positionPrompt,
  dense = false,
}: {
  steps: DirectionStep[]
  current: number
  onCurrentChange: (index: number) => void
  /** Name of the destination, used in the arrival sentence and modal title. */
  destination: string
  status: DirectionsStatus | null
  /** Runs when the visitor taps the `no-position` / `no-destination` call to action (opens search). */
  onSearch?: () => void
  /** Button shown beside a status message, e.g. "Take the quiz" once the tour is complete. */
  action?: React.ReactNode
  /** Assistant shares the arrow row when enlarged text needs the full width. */
  trailingControl?: React.ReactNode
  /**
   * The opened "Where are you?" (`PositionPrompt`) for the `no-position`
   * state, with its open state kept by the page. Without it (a group guest,
   * whose position is the host's) that state stays the one-line call.
   */
  positionPrompt?: Omit<ComponentProps<typeof PositionPrompt>, 'onSearch' | 'onHide'> & {
    opened: boolean
    onOpenedChange: (opened: boolean) => void
  }
  /** In the dock: the steps one 44px control high, like the groups beside them. */
  dense?: boolean
}) {
  const { t } = useTranslation('tour-navigation')
  const sentence = useStepSentence()
  const [opened, { open, close }] = useDisclosure(false)
  const step = steps[current]

  if (status === 'no-position') {
    return (
      <AskForPosition
        prompt={positionPrompt}
        onSearch={onSearch}
        trailingControl={trailingControl}
      />
    )
  }

  if (status === 'no-destination') {
    return <AskForEnds position={false} onSearch={onSearch} trailingControl={trailingControl} />
  }

  if (status || !step) {
    // Any other status (or none, without a step) asks for a destination.
    const shown: Partial<Record<DirectionsStatus, [string, LucideIcon]>> = {
      complete: [t('Tour completed'), MapPinCheck],
      here: [t('You are at {{destination}}', { destination }), MapPinCheck],
      unavailable: [t('No route available between these objects'), MapPinOff],
      'no-step-free-route': [t('No step-free route to this destination'), MapPinOff],
      loading: [t('Finding your route'), Navigation],
    }
    const [message, Icon] = (status && shown[status]) ?? [
      t('Choose where to go from search'),
      Navigation,
    ]
    return (
      <DirectionsLayout trailingControl={trailingControl}>
        <Group
          gap="xs"
          wrap="nowrap"
          role="status"
          aria-live="polite"
          className={`${dense ? 'min-h-11' : 'min-h-12'} px-1`}
        >
          <Icon size={20} aria-hidden />
          <Text fw={600} size="sm">
            {message}
          </Text>
          {action && <Box ml="auto">{action}</Box>}
        </Group>
      </DirectionsLayout>
    )
  }

  const metres = 'metres' in step ? step.metres : null
  return (
    <>
      {/* Container width follows text scaling and the assistant's footprint.
          On narrow strips, read the sentence above the arrows instead of
          squeezing it between two minimum-size touch targets. */}
      <DirectionsLayout active dense={dense} trailingControl={trailingControl}>
        <ActionIcon
          // Disabled at the first/last step: faded, without Mantine's gray tile.
          className="row-start-2 data-disabled:bg-transparent data-disabled:opacity-40 @min-[22rem]:row-start-1"
          // Directions remain tappable while walking, including compact footers.
          size={44}
          variant="subtle"
          color="gray"
          aria-label={t('Previous step')}
          disabled={current === 0}
          onClick={() => onCurrentChange(current - 1)}
        >
          <ChevronLeft size={18} />
        </ActionIcon>
        <UnstyledButton
          onClick={open}
          aria-label={t('Show all directions')}
          aria-describedby="current-direction"
          className="col-span-3 row-start-1 min-h-11 min-w-0 rounded-md px-1 py-0.5 @min-[22rem]:col-span-1 @min-[22rem]:col-start-2"
        >
          <Text size="xs" c="dimmed">
            {t('Step {{current}} of {{total}}', { current: current + 1, total: steps.length })}
            {metres ? ` · ${t('about {{metres}} m', { metres })}` : ''}
          </Text>
          <Text
            id="current-direction"
            size="sm"
            fw={600}
            className="wrap-anywhere @min-[22rem]:line-clamp-2"
            aria-live="polite"
          >
            {sentence(step, destination)}
          </Text>
        </UnstyledButton>
        <ActionIcon
          size={44}
          variant="subtle"
          color="gray"
          className="col-start-2 row-start-2 justify-self-end data-disabled:bg-transparent data-disabled:opacity-40 @min-[22rem]:col-start-3 @min-[22rem]:row-start-1"
          aria-label={t('Next step')}
          disabled={current === steps.length - 1}
          onClick={() => onCurrentChange(current + 1)}
        >
          <ChevronRight size={18} />
        </ActionIcon>
      </DirectionsLayout>

      <Modal
        opened={opened}
        onClose={close}
        title={t('Directions to {{destination}}', { destination })}
      >
        <Timeline active={current} bulletSize={22} lineWidth={2}>
          {steps.map((item, index) => (
            <TimelineItem
              key={`${item.kind}-${index}`}
              bullet={item.kind === 'arrive' ? <MapPinCheck size={12} /> : <Footprints size={12} />}
              title={
                <UnstyledButton
                  onClick={() => {
                    onCurrentChange(index)
                    close()
                  }}
                  aria-current={index === current ? 'step' : undefined}
                >
                  <Text size="sm" fw={index === current ? 700 : 500}>
                    {sentence(item, destination)}
                  </Text>
                </UnstyledButton>
              }
            >
              {/* Walks say how far; floor steps and the arrival have no length. */}
              {'metres' in item && (
                <Box>
                  <Text size="xs" c="dimmed">
                    {t('about {{metres}} m', { metres: item.metres })}
                  </Text>
                </Box>
              )}
            </TimelineItem>
          ))}
        </Timeline>
      </Modal>
    </>
  )
}

/**
 * The `no-position` state: "Where are you?" opened (`PositionPrompt`), or,
 * folded or without a prompt (a group guest), the one-line call; folded, that
 * line opens the prompt again, which offers search too.
 */
function AskForPosition({
  prompt,
  onSearch,
  trailingControl,
}: {
  prompt: ComponentProps<typeof DirectionsBar>['positionPrompt']
  onSearch?: () => void
  trailingControl?: React.ReactNode
}) {
  if (prompt?.opened) {
    const { opened: _opened, onOpenedChange, ...answers } = prompt
    return (
      <DirectionsLayout trailingControl={trailingControl} tall>
        <PositionPrompt {...answers} onSearch={onSearch} onHide={() => onOpenedChange(false)} />
      </DirectionsLayout>
    )
  }
  return (
    <AskForEnds
      position
      onSearch={prompt ? () => prompt.onOpenedChange(true) : onSearch}
      trailingControl={trailingControl}
    />
  )
}

/**
 * Directions need a start and an end, asked for in that order: first the
 * position, then (if the tour doesn't give one) where to go. In the primary
 * color (orange means "paid" in this app) and tappable, unlike the plain
 * status messages, so each reads as the one thing to do before guidance can
 * start. Both are chosen from search; the copy says so in the visitor's
 * terms (the work in front of them), not the map's.
 */
function AskForEnds({
  position,
  onSearch,
  trailingControl,
}: {
  position: boolean
  onSearch?: () => void
  trailingControl?: React.ReactNode
}) {
  const { t } = useTranslation('tour-navigation')
  const Icon = position ? MapPinOff : Navigation
  return (
    <DirectionsLayout trailingControl={trailingControl}>
      <UnstyledButton
        onClick={onSearch}
        className="flex min-h-12 w-full items-center gap-2 rounded-md px-1 text-(--mantine-color-museum-light-color)"
      >
        <Icon size={20} aria-hidden className="shrink-0" />
        <Text size="sm" fw={600} lineClamp={2}>
          {position ? t('Where are you starting from?') : t('Choose where to go from search')}
        </Text>
        <ChevronRight size={18} aria-hidden className="ml-auto shrink-0" />
      </UnstyledButton>
    </DirectionsLayout>
  )
}
