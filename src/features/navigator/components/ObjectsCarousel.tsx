/**
 * Server component: swipeable row of a museum's objects (`CoverCard` slides).
 * Used by `MuseumPage`; the contents counterpart is `ContentsCarousel`.
 */

import type { Route } from 'next'
import { getT } from '@/i18n.server'
import { filterPopulated, isPopulated } from '@/lib/is-populated'
import { pictureFocus, pictureSrc } from '@/lib/picture'
import { Museum, type Object as PayloadObject } from '@/payload-types'
import type { CarouselProps } from '@mantine/carousel'
import { Carousel } from '@/components/mantine/LocalizedCarousel'
import { Group, Stack, Text, Title } from '@mantine/core'

import { CoverCard } from '@/features/marketplace/components/CoverCard'
import { SeeAllLink } from '@/components/mantine/SeeAllLink'

/**
 * The museum's objects as a swipeable row of square cards. Each card is one
 * link to the object page, titled over a bottom scrim with the object's own
 * facts (artist, dating) so the row reads as a collection, not just photos.
 */
export const ObjectsCarousel = async ({
  objects,
  seeAllHref,
  ...props
}: CarouselProps & {
  /** The whole list as a scoped search (`scopedSearchHref`); no pill without it. */
  seeAllHref?: Route
  objects: Museum['objects']
}) => {
  const { t } = await getT('objects-carousel')
  const validObjects = filterPopulated<PayloadObject>(objects)

  if (validObjects.length === 0) {
    return (
      <Text size="sm" c="dimmed">
        {t('No objects available')}
      </Text>
    )
  }

  return (
    <Stack>
      {/* h2: the carousel is a section of its page, right under the h1. */}
      <Group justify="space-between" align="center" gap="xs" wrap="nowrap">
        <Title order={2} size="h5">
          {t('Objects')}{' '}
          <Text span c="dimmed" fw={400} inherit className="tabular-nums">
            {validObjects.length}
          </Text>
        </Title>
        {seeAllHref && <SeeAllLink href={seeAllHref} />}
      </Group>
      <Carousel
        // The carousel's region, named like its section (Mantine leaves it unnamed).
        aria-label={t('Objects')}
        {...props}
        emblaOptions={{
          align: 'start',
        }}
        // Three cards a row from md, not four: the row sits in half of the
        // museum page, where a quarter (~130px) cut titles like "Saint
        // William of Aquitaine Receiving the Habit" after two words.
        slideSize={{ base: '60%', sm: '33.3333%' }}
        slideGap="sm"
        withControls={false}
      >
        {validObjects.map((object) => (
          <CarouselCard object={object} key={object.id} />
        ))}
      </Carousel>
    </Stack>
  )
}

const CarouselCard = async ({ object }: { object: PayloadObject }) => {
  const { lng } = await getT('objects-carousel')
  const thumbnail = isPopulated(object.thumbnail) ? object.thumbnail : null
  const facts = [object.artist, object.dating].filter(Boolean).join(' · ')

  return (
    <CoverCard
      href={`/${lng}/object/${object.id}` as Route}
      // The card-size copy: the row loads every work of the museum at once.
      imageUrl={pictureSrc(thumbnail, 'card')}
      imageFocus={pictureFocus(thumbnail)}
      title={object.name}
    >
      {facts && (
        <Text size="xs" c="gray.3" lineClamp={1}>
          {facts}
        </Text>
      )}
    </CoverCard>
  )
}
