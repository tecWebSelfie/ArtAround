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
 * Below md the footer is the bar: the walk spans the first row, the voice
 * and find share the second (held sideways they all share one row, since the
 * map needs the height); from md the groups float as cards over the map,
 * centred in the map the docked panel leaves free.
 */
export function NavigationDock({
  voice,
  walk,
  find,
  asking,
}: {
  voice: ReactNode
  walk: ReactNode
  find: ReactNode
  /** The landing's question is open: only the question. */
  asking: boolean
}) {
  return (
    <div
      className={`flex flex-wrap items-center justify-center gap-(--mantine-spacing-xs) from-md:flex-nowrap ${classes.dock}`}
      style={DOCK_VARS}
    >
      <div
        className={`order-first flex min-w-0 basis-full flex-wrap items-center gap-(--mantine-spacing-xs) from-md:order-none from-md:basis-auto from-md:flex-nowrap phone-landscape:order-none phone-landscape:grow phone-landscape:basis-0 phone-landscape:flex-nowrap ${classes.card} ${classes.walk} ${
          asking ? classes.asking : ''
        }`}
      >
        {walk}
      </div>
      {!asking && (
        <>
          {/* No card, so it opts back into the pointer itself: from md the
              footer lets clicks through to the map (`.footer`). */}
          <div className="pointer-events-auto flex shrink-0 from-md:order-first phone-landscape:order-first">
            {voice}
          </div>
          {find && <div className={`flex shrink-0 ${classes.card} ${classes.group}`}>{find}</div>}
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
      h={44}
      radius="xl"
      color="museum.8"
      autoContrast
      className="shrink-0"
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
 * that floor. On a phone it floats over the map above the dock, from md it
 * sits in the walk card in the lead's stead (the parent places it): the
 * walk's one filled action while the step shows, lifted by a shadow only
 * while it floats. Its icon is the floor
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
      h={44}
      radius="xl"
      color="museum.8"
      autoContrast
      className="pointer-events-auto shrink-0 shadow-(--mantine-shadow-md) from-md:shadow-none"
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
