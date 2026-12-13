'use client'

/**
 * Shared UI: Mantine Tabs with an animated `FloatingIndicator`, driven by a
 * `tabs` array. Used by the museum page (`features/museums`) and the profile
 * page (`features/profile`). Client component.
 */

import {
  Box,
  Center,
  FloatingIndicator,
  Group,
  Tabs as MantineTabs,
  TabsList,
  TabsPanel,
  TabsTab,
  type TabsProps as MantineTabsProps,
} from '@mantine/core'
import { useMemo, useState } from 'react'

type ArtAroundTabDef = {
  value: string
  icon?: React.ReactNode
  panel?: React.ReactNode
  disabled?: boolean
}

export type ArtaroundTabsProps = Omit<
  MantineTabsProps,
  'value' | 'defaultValue' | 'onChange' | 'children'
> & {
  tabs: ArtAroundTabDef[]
  value?: string | null
  defaultValue?: string | null
  onChange?: (value: string | null) => void
}

function toTabLabel(value: string): string {
  if (!value) return value
  return value.charAt(0).toUpperCase() + value.slice(1)
}

export function ArtaroundTabs({
  tabs,
  value: controlledValue,
  defaultValue,
  onChange,
  variant = 'none',
  ...rest
}: ArtaroundTabsProps) {
  const [rootRef, setRootRef] = useState<HTMLDivElement | null>(null)
  const [uncontrolledValue, setUncontrolledValue] = useState<string | null>(
    defaultValue ?? tabs[0]?.value ?? null,
  )
  const [controlsRefs, setControlsRefs] = useState<Record<string, HTMLButtonElement | null>>({})

  const isControlled = controlledValue !== undefined
  const rawActive = isControlled ? controlledValue : uncontrolledValue
  const values = tabs.map((t) => t.value)
  const active = values.includes(rawActive ?? '') ? rawActive : (values[0] ?? null)

  const handleChange = (next: string | null) => {
    if (!isControlled) setUncontrolledValue(next)
    onChange?.(next)
  }

  // Stable ref callbacks: a new closure every render makes React detach
  // (call with null) + re-attach on each render, which setState-loops.
  // One cached callback per tab value keeps ref identity stable across
  // renders. Keyed by joined values (not the array identity) so inline
  // `tabs` literals don't recreate callbacks every parent render.
  const valuesKey = values.join('\n')
  const refCallbacks = useMemo(() => {
    const map = new Map<string, (node: HTMLButtonElement | null) => void>()
    for (const tabValue of valuesKey.split('\n')) {
      if (!tabValue) continue
      map.set(tabValue, (node: HTMLButtonElement | null) => {
        setControlsRefs((prev) => {
          if (prev[tabValue] === node) return prev
          return { ...prev, [tabValue]: node }
        })
      })
    }
    return map
  }, [valuesKey])

  const panels = tabs.filter((t) => t.panel !== undefined)

  return (
    <MantineTabs variant={variant} value={active} onChange={handleChange} {...rest}>
      {/* A full-width hairline (the site header's default border) under the
          tabs: the bar reads as the head of the section below it, which it
          controls. Drawn as an inset shadow so the moving indicator, painted
          over the list's background, covers it under the active tab. */}
      <TabsList
        ref={setRootRef}
        grow
        justify="center"
        pos="relative"
        className="shadow-[inset_0_-1px_0_var(--mantine-color-default-border)]"
      >
        <FloatingIndicator
          // The moving underline takes the primary, scheme-aware: the filled
          // step is a background color and nearly invisible on the dark bar,
          // so dark takes the .4 step.
          className="border-b-2 border-b-[light-dark(var(--mantine-primary-color-filled),var(--mantine-primary-color-4))]"
          parent={rootRef}
          target={active ? (controlsRefs[active] ?? null) : null}
        />

        {tabs.map((tab) => (
          <TabsTab
            key={tab.value}
            value={tab.value}
            ref={refCallbacks.get(tab.value)}
            disabled={tab.disabled}
          >
            <Center>
              <Group>
                {tab.icon} {toTabLabel(tab.value)}{' '}
              </Group>
            </Center>
          </TabsTab>
        ))}
      </TabsList>

      {panels.map((tab) => (
        <TabsPanel key={tab.value} value={tab.value}>
          {/* More room above than at the sides: the first panel item (a tour
              card, a list) starts a section of its own under the tab bar's
              hairline, not against it. */}
          <Box px="sm" pt="xl" pb="sm">
            {tab.panel}
          </Box>
        </TabsPanel>
      ))}
    </MantineTabs>
  )
}
