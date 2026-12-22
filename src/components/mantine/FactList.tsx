/**
 * Shared UI: what something is, at a glance, under its title (a museum's
 * services, a tour's figures, a content's difficulty and length, a planned
 * visit's time and stops). Plain words led by a colored icon: a filled pill
 * reads as a button beside the real ones, and nothing happens on a tap.
 *
 * The rule (DESIGN.md → Chips / Badges): text with an icon describes, a
 * `Badge` flags something (a state, a price, a role). A flag among the facts
 * goes in the same list as `<li><Badge/></li>`.
 *
 * Hook-free: server and client components both render it.
 */

import { Group, Text } from '@mantine/core'
import type { ReactNode } from 'react'

export function FactList({ label, children }: { label?: string; children: ReactNode }) {
  return (
    // A real list, so assistive technology says how many facts there are.
    <Group
      component="ul"
      aria-label={label}
      className="m-0 list-none gap-x-(--mantine-spacing-md) gap-y-(--mantine-spacing-xs) p-0"
    >
      {children}
    </Group>
  )
}

export function Fact({
  icon,
  color,
  spoken,
  children,
}: {
  /** A 16px lucide icon, `aria-hidden`: the words carry the meaning. */
  icon: ReactNode
  /** Mantine color name of what the fact means (a marker, a difficulty); dimmed without one. */
  color?: string
  /** Read out instead of the visible text, where that is terse ("4.4 (12)"). */
  spoken?: string
  children: ReactNode
}) {
  return (
    <Group component="li" gap={6} wrap="nowrap">
      <span
        className="flex shrink-0"
        // The color is data: inline, in a step that reads on each scheme.
        style={{
          color: color
            ? `light-dark(var(--mantine-color-${color}-8), var(--mantine-color-${color}-4))`
            : 'var(--mantine-color-dimmed)',
        }}
      >
        {icon}
      </span>
      <Text size="sm" className="tabular-nums" aria-hidden={spoken ? true : undefined}>
        {children}
      </Text>
      {spoken && <span className="sr-only">{spoken}</span>}
    </Group>
  )
}
