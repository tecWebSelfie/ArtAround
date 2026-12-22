/**
 * Marketplace tab: server component for the "no result" state, rendered by
 * `(tabs)/marketplace/page.tsx` in place of the grid.
 */

import { getT } from '@/i18n.server'
import { Button, Paper, Stack, Text, ThemeIcon, Title } from '@mantine/core'
import { SearchX } from 'lucide-react'

/** No result: follows the same heading and active filter chips as a result list. */
export async function MarketplaceEmptyState({
  basePath,
  hasFilters,
  onlyMuseum,
}: {
  basePath: string
  hasFilters: boolean
  /** Museum mode: the name of the only museum listed, which no filter clears. */
  onlyMuseum?: string
}) {
  const { t } = await getT('marketplace')
  const { t: ts } = await getT('search')
  return (
    <Paper withBorder radius="lg" p="xl">
      <Stack align="center" gap="xs">
        <ThemeIcon size={48} radius="xl" variant="light" color="gray">
          <SearchX size={24} aria-hidden />
        </ThemeIcon>
        <Title order={2} size="h4">
          {t('noResults')}
        </Title>
        <Text c="dimmed" ta="center">
          {t('noResultsHint')}
        </Text>
        {onlyMuseum && (
          <Text c="dimmed" ta="center">
            {ts(
              'Only this museum is searched: {{museum}}. To search elsewhere, change museum at the top.',
              { museum: onlyMuseum, interpolation: { escapeValue: false } },
            )}
          </Text>
        )}
        {hasFilters && (
          <Button component="a" href={basePath} variant="light" mt="xs">
            {t('clearFilters')}
          </Button>
        )}
      </Stack>
    </Paper>
  )
}
