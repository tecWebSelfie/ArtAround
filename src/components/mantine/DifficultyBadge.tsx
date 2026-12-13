/**
 * Shared UI: easy/medium/hard chip used by cards, search results and link rows.
 * `DIFFICULTY_LABEL_KEY` holds the English label keys (also read by `LinkRow`
 * and the Storybook stories).
 */

import { type Difficulty } from '@/payload-types'
import { Badge, type BadgeProps } from '@mantine/core'
import { Flame, Gauge, Leaf } from 'lucide-react'
import type { ReactNode } from 'react'

// Teal identity: tours are purple/orange, objects are plain, contents are teal.
export const DIFFICULTY_META = {
  easy: { icon: Leaf, color: 'green' },
  medium: { icon: Gauge, color: 'yellow' },
  hard: { icon: Flame, color: 'red.9' },
} as const satisfies Record<Difficulty, { icon: typeof Leaf; color: string }>

export const DIFFICULTY_LABEL_KEY = {
  easy: 'Easy',
  medium: 'Medium',
  hard: 'Hard',
} as const satisfies Record<Difficulty, string>

/**
 * The level's color for a bare stroke mark on a surface (a form field's
 * left section): the badge's own hue in a shade that stays a readable mark
 * on light and dark alike. Badge fills keep using `DIFFICULTY_META.color`
 * with automatic text contrast.
 */
export const DIFFICULTY_MARK_COLOR = {
  easy: 'var(--mantine-color-green-8)',
  medium: 'var(--mantine-color-yellow-8)',
  hard: 'var(--mantine-color-red-9)',
} as const satisfies Record<Difficulty, string>

export type DifficultyBadgeProps = Omit<BadgeProps, 'color' | 'leftSection' | 'children'> & {
  difficulty: Difficulty
  children?: ReactNode
  withLabel?: boolean
}

export function DifficultyBadge({
  difficulty,
  children,
  size = 'sm',
  variant = 'filled',
  autoContrast = true,
  withLabel = true,
  ...props
}: DifficultyBadgeProps) {
  const meta = DIFFICULTY_META[difficulty]
  const DifficultyIcon = meta.icon

  return (
    <Badge
      size={size}
      variant={variant}
      autoContrast={autoContrast}
      // A shaded color ("red.9") is meant for the filled chip; Mantine's light
      // and outline variants need the bare palette name or they render solid.
      color={variant === 'filled' ? meta.color : meta.color.split('.')[0]}
      leftSection={<DifficultyIcon size={14} />}
      {...props}
    >
      {children ?? (withLabel ? DIFFICULTY_LABEL_KEY[difficulty] : null)}
    </Badge>
  )
}
