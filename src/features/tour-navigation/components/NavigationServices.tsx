'use client'

/**
 * Rail of service shortcuts (toilets, food, nearest exit, wheelchair route) on
 * the map. Rendered by `NavigationControls` (feature: Tour navigation).
 */

import { ActionIcon, Button, Divider, Popover, Tooltip, useMatches } from '@mantine/core'
import { MapPin, type LucideIcon } from 'lucide-react'
import { useState } from 'react'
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
 * A column of round icon buttons at the bottom left of the map, each icon in
 * its service's marker color (`SERVICE_META`, as on the map, so the column
 * doubles as the map's legend): the shape of the first iteration, which the
 * maintainer preferred to a row of labelled pills under the header, now at
 * full 44px targets. The name is the button's accessible name and, from md
 * (a pointer that can hover), its tooltip.
 *
 * - A destination (a service, the nearest exit) is white with its colored
 *   icon at rest and filled in its color while it is where the route leads;
 *   tapping it again returns to the tour route.
 * - The wheelchair route is a mode, not a place: it sits apart under a
 *   divider, filled while on, like a switch.
 *
 * `aria-pressed` says the same to assistive technology. On a map too short
 * for the column (`NavigationControls`' container query) the overlay hides it
 * and `NavigationServicesMenu` opens the same actions from one button.
 */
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
        size={44}
        radius="xl"
        variant={active ? 'filled' : 'white'}
        color={color}
        autoContrast
        aria-label={label}
        aria-pressed={active}
        onClick={onSelect}
        className="shadow-(--mantine-shadow-md)"
      >
        <Icon
          size={22}
          strokeWidth={2.25}
          aria-hidden
          // At rest the icon carries the marker color on the white button;
          // filled, it takes the button's contrasting color.
          color={active ? undefined : `var(--mantine-color-${color}-filled)`}
        />
      </ActionIcon>
    </Tooltip>
  )
  return (
    <div
      role="group"
      aria-label={t('Services')}
      className="pointer-events-auto flex flex-col gap-2"
    >
      {places.map(button)}
      {modes.length > 0 && places.length > 0 && (
        <Divider aria-hidden className="mx-2.5 border-(--mantine-color-default-border)" />
      )}
      {modes.map(button)}
    </div>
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
