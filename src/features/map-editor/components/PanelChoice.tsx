'use client'

import { Text } from '@mantine/core'
import { SegmentedControl } from '@pascal-app/editor'
import { useId } from 'react'

/**
 * A labelled either/or choice in the museum inspector panels (`DoorPanel`,
 * `WallPanel`, `StairPanel`): Pascal's segmented control, which has no label of its own.
 */
export function PanelChoice<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: T
  options: { label: string; value: T }[]
  onChange: (value: T) => void
}) {
  const labelId = useId()
  return (
    <div role="group" aria-labelledby={labelId} className="flex flex-col gap-1">
      {/* Same weight as the label of a Mantine `xs` input beside it. */}
      <Text id={labelId} size="xs" fw={500}>
        {label}
      </Text>
      <SegmentedControl value={value} options={options} onChange={onChange} />
    </div>
  )
}
