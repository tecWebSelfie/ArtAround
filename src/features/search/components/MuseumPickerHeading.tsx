/**
 * Search: heading of `/search/objects?pick=museum`, the map editor's "Browse the
 * catalog" mode (see `features/museums/lib/museum-picker.ts`). Server component.
 */
import { LinkButton } from '@/components/mantine/LinkButton'
import { getT } from '@/i18n.server'
import { createObjectHref, type MuseumPicker } from '@/features/museums/lib/museum-picker'
import { Group, Stack, Text, Title } from '@mantine/core'
import { ArrowLeft, Sparkles } from 'lucide-react'
import type { Route } from 'next'

/** Heading of the objects search in museum-picker mode (`?pick=museum`). */
export async function MuseumPickerHeading({
  picker,
  museumName,
}: {
  picker: MuseumPicker
  museumName: string
}) {
  const { t } = await getT('search')
  return (
    <Stack gap="xs">
      <Title order={1} size="h2">
        {t('Add an object')}
      </Title>
      <Text c="dimmed" size="sm">
        {t('Pick an object from the catalog to place it on the map of {{museum}}', {
          museum: museumName,
        })}
      </Text>
      <Group gap="xs">
        <LinkButton
          href={picker.returnTo as Route}
          variant="default"
          leftSection={<ArrowLeft size={16} aria-hidden />}
        >
          {t('Back to the map')}
        </LinkButton>
        {/* Not in the catalog yet: create it (and its 3D model) in the editor. */}
        <LinkButton
          href={createObjectHref(picker) as Route}
          variant="light"
          leftSection={<Sparkles size={16} aria-hidden />}
        >
          {t('Create a new object')}
        </LinkButton>
      </Group>
    </Stack>
  )
}
