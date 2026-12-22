'use client'

/**
 * The floor switch: which floor the map shows, on a museum with more than one
 * (feature: Tour navigation, docs/tour-navigation.md → Floors). Rendered by
 * `NavigationControls` top right over the map; its state is `useShownFloor`,
 * shared by the 3D map and the 2D plan.
 */

import { Menu, Paper, Text, UnstyledButton } from '@mantine/core'
import { ChevronDown, Layers, PersonStanding } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { Floor } from '@/features/museums/lib/museum-rooms'
import { useFloorLabel } from '../hooks/use-floor-label'

/** The museum colour on the floating surfaces, readable in both schemes. */
const MUSEUM_TEXT = 'text-[light-dark(var(--mantine-color-museum-8),var(--mantine-color-museum-4))]'

/**
 * One compact button that says what it is and where the map is: a stack of
 * floors, a "Floors" caption, and the floor shown by number and name
 * ("0 · Ground floor"), so the elevation and the map's own name read
 * together. It opens the list of floors, top floor first, each with its
 * number in a ring (filled on the floor shown) and the visitor's own floor
 * marked "You are here", so looking at another floor never hides where they
 * are. Choosing a floor only shows it: being on it is confirmed in the
 * directions ("I'm on floor N").
 */
export function FloorSwitch({
  floors,
  shownId,
  visitorId,
  onChange,
}: {
  floors: readonly Floor[]
  shownId: string | null
  visitorId: string | null
  onChange: (id: string) => void
}) {
  const { t } = useTranslation('tour-navigation')
  const floorLabel = useFloorLabel()
  if (floors.length < 2 || !shownId) return null
  // Top floor first, as floors stack.
  const ordered = [...floors].reverse()
  const shown = ordered.find((floor) => floor.id === shownId)
  const name = shown ? floorLabel(shown) : ''
  const here = shown?.id === visitorId
  return (
    <Paper radius="xl" shadow="md" p={4} withBorder className="pointer-events-auto shrink-0">
      {/* No initial-focus placeholder: Mantine's is a role="presentation"
        child of role="menu", which ARIA forbids (axe aria-required-children);
        the keyboard still opens the list on its first floor. */}
      <Menu
        position="bottom-end"
        radius="lg"
        shadow="md"
        withInitialFocusPlaceholder={false}
        // On a phone held sideways three floors fill the room under the
        // button: the list takes the room there is and scrolls.
        middlewares={{ size: { padding: 8 } }}
      >
        <Menu.Target>
          <UnstyledButton
            // The figure is drawn only: the name says "your floor" aloud.
            aria-label={`${t('Floors')}: ${here ? t('{{floor}}, your floor', { floor: name }) : name}`}
            className="flex min-h-9 items-center gap-2 rounded-full px-2.5 py-0.5"
          >
            <Layers size={16} aria-hidden className={`shrink-0 ${MUSEUM_TEXT}`} />
            <span className="flex min-w-0 flex-col">
              <Text span size="xs" fw={700} lh={1.1} tt="uppercase" c="dimmed" lts="0.06em">
                {t('Floors')}
              </Text>
              <Text span size="sm" fw={700} lh={1.15} truncate className="max-w-34">
                {shown?.ordinal} · {name}
              </Text>
            </span>
            {here && <PersonStanding size={14} aria-hidden className={`shrink-0 ${MUSEUM_TEXT}`} />}
            <ChevronDown size={14} aria-hidden className="shrink-0 opacity-60" />
          </UnstyledButton>
        </Menu.Target>
        <Menu.Dropdown className="overflow-y-auto">
          <Menu.Label>{t('Floors')}</Menu.Label>
          <Menu.RadioGroup value={shownId} onChange={onChange}>
            {ordered.map((floor) => (
              <Menu.RadioItem
                key={floor.id}
                value={floor.id}
                closeMenuOnClick
                // The filled ring marks the floor shown, so no radio dot (and
                // no empty column for it on the other floors).
                classNames={{ itemIndicator: 'hidden' }}
                className="group"
                rightSection={
                  floor.id === visitorId ? (
                    <span className={`inline-flex items-center gap-1 ${MUSEUM_TEXT}`}>
                      <PersonStanding size={14} aria-hidden />
                      <Text span size="xs">
                        {t('You are here')}
                      </Text>
                    </span>
                  ) : null
                }
              >
                <span className="inline-flex items-center gap-2.5 group-data-checked:font-bold">
                  {/* Outlined, not tinted: the number keeps the text colour's
                    contrast on the dropdown. */}
                  <span
                    aria-hidden
                    className="inline-flex size-6 items-center justify-center rounded-full border border-(--mantine-color-dimmed) text-xs leading-none font-bold tabular-nums group-data-checked:border-(--mantine-color-museum-filled) group-data-checked:bg-(--mantine-color-museum-filled) group-data-checked:text-white"
                  >
                    {floor.ordinal}
                  </span>
                  {floorLabel(floor)}
                </span>
              </Menu.RadioItem>
            ))}
          </Menu.RadioGroup>
        </Menu.Dropdown>
      </Menu>
    </Paper>
  )
}
