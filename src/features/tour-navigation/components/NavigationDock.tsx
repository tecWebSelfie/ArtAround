'use client'

import { ActionIcon, Button, Group, Kbd, Tooltip } from '@mantine/core'
import {
  ArrowDown,
  ArrowUp,
  BookOpenText,
  Layers,
  MapPinCheck,
  Route,
  ScanQrCode,
  Search,
} from 'lucide-react'
import type { CSSProperties, ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { NavigationCommand } from '../lib/navigation-commands'
import classes from './navigation-desktop.module.css'

/**
 * The navigation dock, at the bottom of the map: what the visitor follows
 * while walking, in rounded groups of one height (live Impeccable session,
 * 2026-12; DESIGN.md → Navigation dock):
 *
 *   ( 🎙 )  [ ‹ step › · Open stop N ]  [ QR · 🔍 ]
 *   voice      the walk                   find
 *
 * - the voice: the assistant's microphone as a circle exactly as tall as the
 *   groups, continuing their rounded ends;
 * - the walk: the current direction (with ‹ › to read ahead, useful when the
 *   app can't know the visitor moved on, e.g. after a QR start) and the way
 *   forward, "Open stop N" (a book: it opens something to read), the
 *   screen's one filled control, only once the visitor has a position;
 * - find: "I'm by a work" (scan its QR) only where the device can scan
 *   (`useCanScanQr`), search always (any work, any place), and back to the
 *   tour route when the visitor chose somewhere else.
 *
 * Every group has one inset on all sides, so a pill near a group's end sits
 * as far from its edge as from its top and bottom; the groups' height
 * follows from it (44px controls, the Navigation Reach Rule's targets).
 *
 * While the question is open ("Where are you starting from?", `walk` holds
 * it) the dock is only the question: no voice, no find group, no way
 * forward, so the landing asks one thing. Folded, the dock is whole again.
 *
 * The groups float as cards over the map at every width, centred in the map
 * the docked panel leaves free. In one row from md and on a phone held
 * sideways (`dock-row`, globals.css); on a phone held upright in two, the
 * directions above and, in thumb's reach, the same order as the one row:
 *
 *   [ ‹ step › ]
 *   ( 🎙 ) ( Open stop N ) [ QR · 🔍 ]
 */
export function NavigationDock({
  voice,
  directions,
  lead,
  find,
  asking,
}: {
  voice: ReactNode
  /** The walk's current step, or the landing's question. */
  directions: ReactNode
  /** The way forward (`DockLead`) or the floor step's answer (`DockFloorConfirm`). */
  lead: ReactNode
  find: ReactNode
  /** The landing's question is open: only the question. */
  asking: boolean
}) {
  return (
    <div
      // On two rows the voice and find keep the ends, whether or not the way
      // forward is between them; a tablet's dock stays a phone's width.
      className="mx-auto flex max-w-[36rem] min-w-0 flex-wrap items-center justify-between gap-(--mantine-spacing-xs) dock-row:max-w-none dock-row:flex-nowrap dock-row:justify-center"
      style={DOCK_VARS}
    >
      {/* The walk. On two rows it is no box (`contents`): the directions are a
          card across the first and the way forward joins the second. */}
      <div
        className={`contents dock-row:order-2 dock-row:flex dock-row:min-w-0 dock-row:items-center dock-row:gap-(--mantine-spacing-xs) ${classes.walk} ${
          asking ? classes.asking : ''
        }`}
      >
        <div className={`min-w-0 basis-full dock-row:flex-[1_1_14rem] ${classes.step}`}>
          {directions}
        </div>
        {lead && (
          // A size container on two rows: on the narrowest phones the action
          // gives up its icon before its words (DOCK_ACTION_CLASS).
          <div className="pointer-events-auto @container order-2 flex min-w-0 flex-[1_1_7rem] dock-row:flex-none dock-row:[container-type:normal]">
            {lead}
          </div>
        )}
      </div>
      {!asking && (
        <>
          {/* No card, so it opts back into the pointer itself: the footer
              lets clicks through to the map (`.footer`). */}
          <div className="pointer-events-auto order-1 flex shrink-0">{voice}</div>
          {find && (
            <div className={`order-3 flex shrink-0 items-center ${classes.card}`}>{find}</div>
          )}
        </>
      )}
    </div>
  )
}

/** One inset for every group, and the height every group (and the voice) shares. */
const DOCK_VARS = {
  '--dock-inset': '7px',
  '--dock-cluster':
    'calc(44px + 2 * var(--dock-inset) + 2 * calc(0.0625rem * var(--mantine-scale)))',
} as CSSProperties

/** The voice's diameter: the groups' height. */
export const DOCK_VOICE_SIZE = 'var(--dock-cluster)'

/**
 * The walk's one filled action. In the dock's one row it sits inside the walk
 * card, 44px high; on two rows it stands on its own between the voice and
 * find, as tall as they are, lifted by their shadow. A long label (another
 * language, a floor's name) wraps instead of pushing find away.
 */
const DOCK_ACTION_CLASS =
  'h-auto min-h-[var(--dock-cluster,2.75rem)] w-full px-4 shadow-(--mantine-shadow-md) dock-row:min-h-11 dock-row:w-auto dock-row:shrink-0 dock-row:shadow-none [&_.mantine-Button-section]:@max-[9rem]:hidden [&_.mantine-Button-label]:whitespace-normal [&_.mantine-Button-label]:leading-tight [&_.mantine-Button-label]:text-wrap'

/**
 * The way forward, the screen's one filled control: "Open stop N" while
 * heading to the tour's next stop, "I'm here" at a destination the visitor
 * chose (it confirms the position there).
 */
export function DockLead({
  lead,
  stopNumber,
  onRun,
}: {
  lead: NavigationCommand
  /** The next stop's number in the tour (1-based), named on the button. */
  stopNumber: number | null
  onRun: (command: NavigationCommand) => void
}) {
  const { t } = useTranslation('tour-navigation')
  const arrived = lead.id === 'arrived'
  return (
    <Button
      size="md"
      radius="xl"
      color="museum.8"
      autoContrast
      className={DOCK_ACTION_CLASS}
      leftSection={
        arrived ? <MapPinCheck size={18} aria-hidden /> : <BookOpenText size={18} aria-hidden />
      }
      onClick={() => onRun(lead)}
    >
      {!arrived && stopNumber ? t('Open stop {{number}}', { number: stopNumber }) : lead.label}
    </Button>
  )
}

/**
 * The floor step's answer: "I'm on floor N", once the visitor has taken the
 * stair or lift the current step names. GPS can't tell floors apart, so only
 * this tap moves them there (`confirmFloor`); the map then follows them to
 * that floor. It takes the lead's place in the dock at every width: the
 * walk's one filled action while the step shows. Its icon is the floor
 * switch's stack with a badge saying which way: one icon wide, so the button
 * stays as short as its label.
 */
export function DockFloorConfirm({
  floor,
  direction,
  onConfirm,
}: {
  /** The floor's name, as the step says it. */
  floor: string
  direction: 'up' | 'down'
  onConfirm: () => void
}) {
  const { t } = useTranslation('tour-navigation')
  const Arrow = direction === 'up' ? ArrowUp : ArrowDown
  return (
    <Button
      size="md"
      radius="xl"
      color="museum.8"
      autoContrast
      className={DOCK_ACTION_CLASS}
      leftSection={
        <span aria-hidden className="relative inline-flex">
          <Layers size={20} />
          {/* The badge hangs off the stack's corner; both are sized in the
            same units, so it stays put at every size. */}
          <span className="absolute -right-1.5 -bottom-1.5 inline-flex size-3.5 items-center justify-center rounded-full bg-white text-(--mantine-color-museum-8)">
            <Arrow size={10} strokeWidth={3} />
          </span>
        </span>
      }
      onClick={onConfirm}
    >
      {t("I'm on {{floor}}", { floor })}
    </Button>
  )
}

/**
 * The find group: "I'm by a work" where the device can scan, search, and
 * back to the tour route. On a desktop it is often the lone search circle,
 * mirroring the voice's on the other side.
 */
export function DockFind({
  scan,
  resume,
  onRun,
  onSearch,
}: {
  scan: NavigationCommand | null | undefined
  resume: NavigationCommand | null | undefined
  onRun: (command: NavigationCommand) => void
  onSearch: () => void
}) {
  const { t } = useTranslation('tour-navigation')
  const tip = { events: { hover: true, focus: true, touch: false } } as const
  return (
    <Group gap={2} wrap="nowrap">
      {resume && (
        <Tooltip label={resume.label} {...tip}>
          <ActionIcon
            size={44}
            radius="xl"
            variant="subtle"
            color="gray"
            aria-label={resume.label}
            onClick={() => onRun(resume)}
          >
            <Route size={20} aria-hidden />
          </ActionIcon>
        </Tooltip>
      )}
      {scan && (
        <Tooltip label={t('Scan the QR code of a work to update your position')} {...tip}>
          <Button
            size="md"
            h={44}
            radius="xl"
            variant="subtle"
            color="gray"
            leftSection={<ScanQrCode size={20} aria-hidden />}
            onClick={() => onRun(scan)}
            className="below-md:w-[44px] below-md:px-0 [&_.mantine-Button-section]:below-md:m-0"
          >
            <span className="below-md:sr-only">{t("I'm by a work")}</span>
          </Button>
        </Tooltip>
      )}
      <Tooltip
        label={
          <Group gap={6} wrap="nowrap">
            {t('Search a work or a place')}
            <Kbd size="xs">/</Kbd>
          </Group>
        }
        {...tip}
      >
        <ActionIcon
          size={44}
          radius="xl"
          variant="subtle"
          color="gray"
          aria-label={t('Search')}
          aria-keyshortcuts="/ Control+K Meta+K"
          onClick={onSearch}
        >
          <Search size={20} aria-hidden />
        </ActionIcon>
      </Tooltip>
    </Group>
  )
}
