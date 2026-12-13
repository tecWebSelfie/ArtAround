'use client'

/**
 * Rail of service shortcuts (toilets, food, nearest exit, wheelchair route) on
 * the map's top row. Rendered by `NavigationControls` (feature: Tour navigation).
 */

import { Button, Popover } from '@mantine/core'
import { MapPin, type LucideIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { DockButton } from './DockButton'
import { NAVIGATION_ACTION_CLASS, NAVIGATION_HIT_AREA } from '../lib/navigation-touch'

export type NavigationServiceAction = {
  id: string
  label: string
  Icon: LucideIcon
  color: string
  active: boolean
  onSelect: () => void
}

/**
 * The map's service shortcuts (toilets, food, the nearest exit, the
 * wheelchair route…), always in sight on the overlay and one tap each: a
 * visitor looking for the toilets shouldn't have to guess they hide behind a
 * menu.
 *
 * They once sat in a popover because a wrapping block of buttons ate the
 * phone's map height. Here they are a rail of compact pills (36px to the eye,
 * 44px targets through `NAVIGATION_HIT_AREA`) on the line the 3D/2D switch
 * already takes at the top of the map (`NavigationControls`), so they cost
 * the map almost no height:
 *
 * - below `md` the rail stays one line and scrolls sideways, running to the
 *   screen's edge so a cut pill shows there is more (the category-chip row
 *   of map apps); labels never wrap, so larger text only makes it taller;
 * - from `md` (a mouse can't swipe a rail) the pills wrap instead, within the
 *   width the overlay leaves them;
 * - on a map squeezed to a strip, with no room for a row above the bottom
 *   bar, the overlay hides the rail and shows `NavigationServicesMenu` in
 *   the dock instead (a container query in `NavigationControls`).
 *
 * Each pill shows its service's marker color (`SERVICE_META`, as on the map),
 * filled while it is the destination; `aria-pressed` says the same to
 * assistive technology, and tapping it again returns to the tour route.
 */
export function NavigationServices({ actions }: { actions: NavigationServiceAction[] }) {
  const { t } = useTranslation('tour-navigation')
  if (!actions.length) return null
  return (
    <div
      role="group"
      aria-label={t('Services')}
      // `touch-pan-x`: a sideways swipe scrolls the rail and a vertical one
      // starting on a pill does nothing (the map is everywhere around it).
      // The padding keeps the 44px hit areas and the shadows inside the
      // scrolling box, which would clip them; the negative end margin lets the
      // rail run past the overlay's padding to the screen's edge.
      className="pointer-events-auto -my-1 -me-2 flex min-w-0 touch-pan-x gap-2 overflow-x-auto p-1 pe-2 [scrollbar-width:none] from-md:me-0 from-md:flex-wrap from-md:overflow-visible from-md:pe-1"
    >
      {actions.map(({ id, label, Icon, color, active, onSelect }) => (
        <Button
          key={id}
          variant={active ? 'filled' : 'default'}
          color={color}
          autoContrast
          radius="xl"
          size="compact-sm"
          aria-pressed={active}
          leftSection={
            <Icon
              size={16}
              aria-hidden
              // At rest the icon carries the marker color on the white pill;
              // filled, it takes the pill's contrasting text color.
              color={active ? undefined : `var(--mantine-color-${color}-filled)`}
            />
          }
          className={`${NAVIGATION_HIT_AREA} h-auto min-h-9 shrink-0 shadow-(--mantine-shadow-md) [&_.mantine-Button-label]:whitespace-nowrap`}
          onClick={onSelect}
        >
          {label}
        </Button>
      ))}
    </div>
  )
}

/**
 * The rail's stand-in on a map squeezed to a strip (a phone held sideways
 * with "Where are you?" open, very large text): one Services tool in the
 * dock opening the same actions, so they stay reachable without covering
 * the header or the bottom bar. `NavigationControls` shows it only there.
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
      // Beside the tool, not above it: a squeezed map has width to spare but
      // no height, and above the dock the list would run under the header.
      position="left-end"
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
