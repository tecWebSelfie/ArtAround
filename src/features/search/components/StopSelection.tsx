'use client'

/**
 * Search: choosing several stops at once in the tour picker mode of
 * `/search/contents`. `StopToggle` is each card's checkbox, `StopSelectionBar`
 * the bar that brings the chosen ones back to the tour editor, in the order
 * they were ticked. Both share the selection of `stopSelection`.
 */

import { Button, Chip, Group, Paper } from '@mantine/core'
import { Plus } from 'lucide-react'
import type { Route } from 'next'
import { useTranslation } from 'react-i18next'
import { LinkButton } from '@/components/mantine/LinkButton'
import { stopSelection } from '@/features/tours/lib/stop-selection'
import { backToTourHref } from '@/features/tours/lib/tour-picker'

export function StopToggle({
  returnTo,
  id,
  title,
}: {
  /** The tour editor being served: the selection's key. */
  returnTo: string
  id: string
  title: string
}) {
  const { t } = useTranslation('search')
  const selected = stopSelection.useValue(returnTo) ?? []
  const picked = selected.includes(id)
  return (
    <Chip
      mt="xs"
      color="teal"
      variant="light"
      size="md"
      checked={picked}
      aria-label={`${t('Add to tour')}: ${title}`}
      onChange={(checked) =>
        stopSelection.save(
          returnTo,
          checked ? [...selected, id] : selected.filter((other) => other !== id),
        )
      }
    >
      {t('Add to tour')}
    </Chip>
  )
}

export function StopSelectionBar({ returnTo, have }: { returnTo: string; have: string[] }) {
  const { t } = useTranslation('search')
  // A stop the draft got some other way meanwhile is not added twice.
  const selected = (stopSelection.useValue(returnTo) ?? []).filter((id) => !have.includes(id))
  if (selected.length === 0) return null
  return (
    <Paper
      withBorder
      shadow="md"
      radius="md"
      p="sm"
      className="sticky bottom-[max(var(--mantine-spacing-sm),env(safe-area-inset-bottom))] z-10"
    >
      <Group justify="space-between" gap="xs">
        <Button
          variant="subtle"
          color="gray"
          size="compact-sm"
          onClick={() => stopSelection.save(returnTo, null)}
        >
          {t('Clear selection')}
        </Button>
        <LinkButton
          href={backToTourHref(returnTo, selected) as Route}
          color="teal"
          autoContrast
          // Alone on its row when the two don't fit side by side (phones).
          className="grow from-sm:grow-0"
          leftSection={<Plus size={16} aria-hidden />}
        >
          {t('Add {{count}} stops', { count: selected.length })}
        </LinkButton>
      </Group>
    </Paper>
  )
}
