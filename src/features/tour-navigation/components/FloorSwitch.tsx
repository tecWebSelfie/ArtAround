'use client'

/**
 * The floor switch: which floor the map shows, on a museum with more than one
 * (feature: Tour navigation, docs/tour-navigation.md → Floors). Rendered by
 * `NavigationControls` among the map's tools; its state is `useShownFloor`,
 * shared by the 3D map and the 2D plan.
 */

import { SegmentedControl, Tooltip, useMatches, VisuallyHidden } from '@mantine/core'
import { PersonStanding } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { Floor } from '@/features/museums/lib/museum-rooms'
import { useFloorLabel } from '../hooks/use-floor-label'

/**
 * A lift panel on the map: the floors stacked top to bottom, each a short
 * number (the ordinal, as lift buttons read), the visitor's own floor marked
 * with a figure in the museum colour, so looking at another floor never hides
 * where they are. The full name ("Ground floor", the map's own name) is the
 * accessible name and the tooltip. Choosing a floor only shows it: being on
 * it is confirmed in the directions ("I'm on floor N").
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
  // Name tooltips from md, as the other map tools (`FramingTool`): a pointer
  // can hover; on touch the accessible name stays.
  const tooltip = useMatches({ base: false, md: true })
  const floorLabel = useFloorLabel()
  if (floors.length < 2 || !shownId) return null
  return (
    <SegmentedControl
      aria-label={t('Floor shown')}
      orientation="vertical"
      value={shownId}
      onChange={onChange}
      radius="xl"
      size="xs"
      className="pointer-events-auto shrink-0 shadow-(--mantine-shadow-md)"
      // Top floor first, as floors stack.
      data={[...floors].reverse().map((floor) => {
        const name = floorLabel(floor)
        const here = floor.id === visitorId
        return {
          value: floor.id,
          label: (
            <Tooltip label={name} position="right" disabled={!tooltip}>
              <span className="inline-flex min-w-6 items-center justify-center gap-0.5">
                <span aria-hidden>{floor.ordinal}</span>
                {here && (
                  <PersonStanding
                    size={12}
                    aria-hidden
                    className="text-[light-dark(var(--mantine-color-museum-8),var(--mantine-color-museum-4))]"
                  />
                )}
                <VisuallyHidden>
                  {here ? t('{{floor}}, your floor', { floor: name }) : name}
                </VisuallyHidden>
              </span>
            </Tooltip>
          ),
        }
      })}
    />
  )
}
