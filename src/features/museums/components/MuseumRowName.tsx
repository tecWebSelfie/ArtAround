'use client'

/**
 * A museum's name in a list to pick from. Shared by the "Change museum" list
 * (`MuseumSwitch`) and the planner's museum field
 * (`features/plan-visit/components/MuseumField`); its picture is `ResultThumb`.
 */

import { Text } from '@mantine/core'

/**
 * Two lines, not one: museums can differ only at the end ("Museo Archeologico
 * Nazionale di …"). The whole name stays in the tooltip and for screen readers
 * (the clamp is only visual).
 */
export function MuseumRowName({ name }: { name: string }) {
  return (
    <Text component="span" fw={600} size="sm" lh={1.3} lineClamp={2} title={name}>
      {name}
    </Text>
  )
}
