/**
 * Search: result cards of `/search/contents`, with the tour-picker actions
 * ("Add to tour") when opened from the tour editor. Server component.
 */
import { getT } from '@/i18n.server'
import { filterPopulated } from '@/lib/is-populated'
import { pictureSrc } from '@/lib/picture'
import type { TourPicker } from '@/features/tours/lib/tour-picker'
import type { Content, ContentImage } from '@/payload-types'
import { Badge, Group, Text } from '@mantine/core'
import { Check, Clock } from 'lucide-react'
import type { Route } from 'next'

import { DIFFICULTY_LABEL_KEY, DifficultyBadge } from '@/components/mantine/DifficultyBadge'
import { LockedPriceBadge } from '@/features/checkout/components/LockedPriceBadge'
import { SearchResultCard, SearchResultsGrid } from './SearchResultCard'
import { StopToggle } from './StopSelection'
import { formatDuration } from '@/lib/duration'

/**
 * Contents search results. With a `picker` (the tour editor's "add a stop"
 * round trip, `src/features/tours/lib/tour-picker.ts`) every card also carries its tour
 * action: an "Add to tour" toggle (`StopSelection.tsx`), or a static "In the
 * tour" for stops the draft already has. `lockedPrices` flags paid contents the
 * visitor can't read, so the author sees the cost before adding one.
 */
export const ContentsSearchResults = async ({
  contents,
  lng,
  picker,
  lockedPrices,
  objectNames,
}: {
  /** Links each card to its page (`/{lng}/content/{id}`); omitted, cards are static. */
  lng?: string
  contents: readonly (string | Content | null | undefined)[] | null | undefined
  picker?: TourPicker | null
  /** Content id → price (cents) for contents locked to this visitor. */
  lockedPrices?: ReadonlyMap<string, number>
  /** Content id → the work it is about, shown on the picker's cards. */
  objectNames?: ReadonlyMap<string, string>
}) => {
  const { t, lng: language } = await getT('search')

  return (
    <SearchResultsGrid
      items={filterPopulated<Content>(contents)}
      getKey={(content) => content.id}
      emptyLabel={t('No contents found')}
      renderItem={(content) => {
        const thumbnail = filterPopulated<ContentImage>(content.images)[0] ?? null
        const lockedPrice = lockedPrices?.get(content.id)
        const inTour = picker?.have.includes(content.id)
        return (
          <SearchResultCard
            variant="content"
            imageUrl={pictureSrc(thumbnail, 'card')}
            imageAlt={thumbnail?.alt ?? content.title}
            title={content.title}
            href={lng ? (`/${lng}/content/${content.id}` as Route) : undefined}
          >
            {objectNames?.has(content.id) && (
              <Text size="xs" c="dimmed" lineClamp={1}>
                {objectNames.get(content.id)}
              </Text>
            )}
            <Group gap="xs">
              <DifficultyBadge difficulty={content.difficulty}>
                {t(DIFFICULTY_LABEL_KEY[content.difficulty])}
              </DifficultyBadge>
              {content.durationSeconds ? (
                <Group gap={4}>
                  <Clock size={14} aria-hidden />
                  <Text size="xs" c="dimmed">
                    {formatDuration(content.durationSeconds, language)}
                  </Text>
                </Group>
              ) : null}
              {lockedPrice != null && <LockedPriceBadge price={lockedPrice} size="sm" />}
            </Group>
            {picker &&
              (inTour ? (
                <Badge
                  mt="xs"
                  variant="light"
                  color="teal"
                  size="lg"
                  leftSection={<Check size={14} aria-hidden />}
                >
                  {t('In the tour')}
                </Badge>
              ) : (
                <StopToggle returnTo={picker.returnTo} id={content.id} title={content.title} />
              ))}
          </SearchResultCard>
        )
      }}
    />
  )
}
