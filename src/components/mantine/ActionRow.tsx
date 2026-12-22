/**
 * Shared UI: the rows of an `ActionsPanel`, each a tool with its icon, its
 * name and what it is for, in named groups. Hook-free, so server
 * (`MuseumActions`) and client (`ManageDocument`) components both render it.
 */

import { ProgressLink } from '@/components/mantine/ProgressLink'
import { Group, Stack, Text, ThemeIcon, Title, UnstyledButton } from '@mantine/core'
import { ChevronRight, Download } from 'lucide-react'
import type { Route } from 'next'
import type { ReactNode } from 'react'

export function ActionGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Stack component="section" gap={4}>
      {/* h3: under the panel's title, an h2. */}
      <Title order={3} size="h6">
        {title}
      </Title>
      {children}
    </Stack>
  )
}

type ActionTarget =
  /** Another page. */
  | { href: Route; download?: never; onClick?: never }
  /** A file. */
  | { download: string; href?: never; onClick?: never }
  /** Something in this page (client components only). */
  | { onClick: () => void; href?: never; download?: never }

/**
 * One tool. The trailing mark says what a tap does: open a page (chevron) or
 * download a file; a row that acts in place has none.
 */
export function ActionRow({
  icon,
  color = 'gray',
  title,
  hint,
  danger = false,
  ...target
}: {
  icon: ReactNode
  color?: string
  title: string
  hint: string
  /** Destructive: name and icon in red. */
  danger?: boolean
} & ActionTarget) {
  const className =
    '-mx-2 block rounded-md px-2 py-2 text-inherit no-underline transition-colors hover:bg-(--mantine-color-default-hover)'
  const trailing = { size: 18, className: 'shrink-0 text-(--mantine-color-dimmed)' }
  const row = (
    <Group gap="sm" wrap="nowrap">
      <ThemeIcon
        size={40}
        radius="md"
        variant="light"
        color={danger ? 'red' : color}
        className="shrink-0"
      >
        {icon}
      </ThemeIcon>
      <Stack gap={2} miw={0} className="flex-1">
        <Text
          fw={600}
          size="sm"
          c={
            danger
              ? 'light-dark(var(--mantine-color-red-8), var(--mantine-color-red-4))'
              : undefined
          }
        >
          {title}
        </Text>
        <Text size="xs" c="dimmed">
          {hint}
        </Text>
      </Stack>
      {target.href && <ChevronRight {...trailing} aria-hidden />}
      {target.download && <Download {...trailing} aria-hidden />}
    </Group>
  )
  if (target.onClick)
    return (
      // Negative margins on both sides: a button doesn't stretch by itself.
      <UnstyledButton
        onClick={target.onClick}
        className={`${className} w-[calc(100%+var(--mantine-spacing-md))]`}
      >
        {row}
      </UnstyledButton>
    )
  return target.download ? (
    <a href={target.download} download className={className}>
      {row}
    </a>
  ) : (
    <ProgressLink href={target.href as Route} className={className}>
      {row}
    </ProgressLink>
  )
}
