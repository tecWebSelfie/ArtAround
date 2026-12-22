'use client'

/**
 * Rail of service shortcuts (toilets, food, nearest exit, wheelchair route) on
 * the map. Rendered by `NavigationControls` (feature: Tour navigation).
 */

import { ActionIcon, Button, Divider, Paper, Popover, Tooltip, useMatches } from '@mantine/core'
import { MapPin, type LucideIcon } from 'lucide-react'
import { useState, type CSSProperties } from 'react'
import { useTranslation } from 'react-i18next'
import { DockButton } from './DockButton'
import { NAVIGATION_ACTION_CLASS } from '../lib/navigation-touch'

export type NavigationServiceAction = {
  id: string
  label: string
  Icon: LucideIcon
  color: string
  active: boolean
  onSelect: () => void
  /**
   * A mode, not a place: the wheelchair route changes how every route is
   * found instead of leading somewhere, so it stands apart in the column.
   */
  toggle?: boolean
}

/**
 * The map's service shortcuts (toilets, food, the nearest exit, the
 * wheelchair route…), always in sight and one tap each: a visitor looking for
 * the toilets shouldn't have to guess they hide behind a menu.
 *
 * A column at the bottom left of the map, one rounded group: each service a
 * disc in its marker color with a white icon (`SERVICE_META`), the same sign
 * as its marker on the map, so the column doubles as the map's legend (live
 * Impeccable session, 2026-12: separate icons read at once, a "Services"
 * menu didn't). 40px discs in 44px targets; the name is the accessible name
 * and, from md (a pointer that can hover), the tooltip.
 *
 * - Under the pointer or the keyboard a disc grows a little and a ring in its
 *   own color appears (`SERVICE_DISC`); the
 *   same ring stays while it is where the route leads (`aria-pressed`), and
 *   tapping it again returns to the tour route.
 * - The wheelchair route is a mode, not a place: it sits apart under a
 *   divider, ringed while on, like a switch.
 *
 * `aria-pressed` says the same to assistive technology. On a map too short
 * for the column (`NavigationControls`' container query) the overlay hides it
 * and `NavigationServicesMenu` opens the same actions from one button.
 */
/**
 * A service's disc in its marker colour (`--service`, set on the button).
 * Under the pointer (hover-capable devices only: Tailwind's `hover:`), the
 * keyboard or `aria-pressed` it grows a little and rings itself in its own
 * colour, the body colour first so the ring stands off the disc.
 */
// Full class names only (Tailwind finds them by scanning the source).
const SERVICE_DISC = [
  'grid size-10 place-items-center rounded-full bg-(--service) text-(--mantine-color-white)',
  '[transition:scale_160ms_var(--ease-settle),box-shadow_160ms_ease-out] motion-reduce:transition-none',
  'group-aria-pressed/service:scale-110 group-aria-pressed/service:shadow-[0_0_0_3px_var(--mantine-color-body),0_0_0_5px_var(--service)]',
  'group-focus-visible/service:scale-110 group-focus-visible/service:shadow-[0_0_0_3px_var(--mantine-color-body),0_0_0_5px_var(--service)]',
  'group-hover/service:scale-110 group-hover/service:shadow-[0_0_0_3px_var(--mantine-color-body),0_0_0_5px_var(--service)]',
].join(' ')

export function NavigationServices({ actions }: { actions: NavigationServiceAction[] }) {
  const { t } = useTranslation('tour-navigation')
  const hover = useMatches({ base: false, md: true })
  if (!actions.length) return null
  const places = actions.filter((action) => !action.toggle)
  const modes = actions.filter((action) => action.toggle)
  const button = ({ id, label, Icon, color, active, onSelect }: NavigationServiceAction) => (
    <Tooltip
      key={id}
      label={label}
      position="right"
      disabled={!hover}
      events={{ hover: true, focus: true, touch: false }}
    >
      <ActionIcon
        // Mantine clips an icon button to its box, which hid the active ring
        // drawn just outside the disc.
        styles={{ root: { overflow: 'visible' } }}
        size={44}
        radius="xl"
        variant="transparent"
        aria-label={label}
        aria-pressed={active}
        onClick={onSelect}
        className="group/service"
        style={{ '--service': `var(--mantine-color-${color}-filled)` } as CSSProperties}
      >
        <span className={SERVICE_DISC}>
          <Icon size={20} strokeWidth={2.25} aria-hidden />
        </span>
      </ActionIcon>
    </Tooltip>
  )
  return (
    <Paper
      role="group"
      aria-label={t('Services')}
      radius="xl"
      shadow="md"
      withBorder
      p={6}
      className="pointer-events-auto flex flex-col gap-1"
    >
      {places.map(button)}
      {modes.length > 0 && places.length > 0 && (
        <Divider aria-hidden className="mx-1.5 my-0.5 border-(--mantine-color-default-border)" />
      )}
      {modes.map(button)}
    </Paper>
  )
}

/**
 * The column's stand-in on a map too short for it (a small phone with
 * "Where are you?" open, a phone held sideways, very large text): one
 * Services tool in the dock opening the same actions, so they stay reachable
 * without covering the header or the bottom bar. `NavigationControls` shows it only there.
 */
export function NavigationServicesMenu({ actions }: { actions: NavigationServiceAction[] }) {
  const [opened, setOpened] = useState(false)
  const { t } = useTranslation('tour-navigation')
  if (!actions.length) return null
  return (
    <Popover
      opened={opened}
      onChange={setOpened}
      trapFocus
      // Beside the tool, not above it: a short map has width to spare but
      // no height, and above the dock the list would run under the header.
      position="right-end"
      withArrow
      shadow="md"
      width={280}
    >
      <Popover.Target>
        <DockButton
          label={t('Services')}
          icon={<MapPin size={18} aria-hidden />}
          aria-expanded={opened}
          onClick={() => setOpened((value) => !value)}
        />
      </Popover.Target>
      <Popover.Dropdown className="max-w-[calc(100vw-2rem)]">
        {/* svh, not dvh: the cap stays put if the browser collapses its URL
            bar mid-scroll (svh equals dvh at load). */}
        <div
          className="flex max-h-[50svh] flex-col gap-2 overflow-y-auto"
          role="group"
          aria-label={t('Services')}
        >
          {actions.map(({ id, label, Icon, color, active, onSelect }) => (
            <Button
              key={id}
              variant={active ? 'light' : 'default'}
              color={color}
              className={NAVIGATION_ACTION_CLASS}
              aria-pressed={active}
              leftSection={<Icon size={20} aria-hidden />}
              onClick={() => {
                onSelect()
                setOpened(false)
              }}
            >
              {label}
            </Button>
          ))}
        </div>
      </Popover.Dropdown>
    </Popover>
  )
}
