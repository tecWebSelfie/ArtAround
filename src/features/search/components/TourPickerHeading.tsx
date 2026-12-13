/**
 * Search: heading of `/search/contents?pick=tour`, the tour editor's "add a
 * stop" mode (see `features/tours/lib/tour-picker.ts`). Server component.
 */
import { LinkButton } from '@/components/mantine/LinkButton'
import { getT } from '@/i18n.server'
import { backToTourHref, newStopHref, type TourPicker } from '@/features/tours/lib/tour-picker'
import { Group, Stack, Text, Title } from '@mantine/core'
import { ArrowLeft, PenLine } from 'lucide-react'
import type { Route } from 'next'

/** Heading of the contents search in tour-picker mode (`?pick=tour`). */
export async function TourPickerHeading({
  lng,
  picker,
  museumName,
}: {
  lng: string
  picker: TourPicker
  museumName: string
}) {
  const { t } = await getT('search')
  return (
    <Stack gap="xs">
      <Title order={1} size="h2">
        {t('Add a stop')}
      </Title>
      <Text c="dimmed" size="sm">
        {t('Contents about the objects on show at {{museum}}', { museum: museumName })}
      </Text>
      <Group gap="xs">
        <LinkButton
          href={backToTourHref(picker.returnTo) as Route}
          variant="default"
          leftSection={<ArrowLeft size={16} aria-hidden />}
        >
          {t('Back to the tour')}
        </LinkButton>
        {/* A stop that doesn't exist yet: write it, then it joins the tour. */}
        <LinkButton
          href={newStopHref(lng, picker) as Route}
          variant="light"
          color="teal"
          autoContrast
          leftSection={<PenLine size={16} aria-hidden />}
        >
          {t('Write a new content')}
        </LinkButton>
      </Group>
    </Stack>
  )
}
