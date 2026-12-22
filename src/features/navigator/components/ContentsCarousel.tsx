/**
 * Server component: swipeable row of a creator's contents (`CoverCard` slides).
 * Used by `UserPage` (profile); the objects counterpart is `ObjectsCarousel`.
 */

import type { Route } from 'next'
import { getT } from '@/i18n.server'
import { filterPopulated } from '@/lib/is-populated'
import { stopImage } from '@/features/tours/lib/tour-summary'
import type { Content } from '@/payload-types'
import type { CarouselProps } from '@mantine/carousel'
import { Carousel } from '@/components/mantine/LocalizedCarousel'
import { Group, Stack, Text, Title } from '@mantine/core'
import { Clock } from 'lucide-react'

import { CoverCard } from '@/features/marketplace/components/CoverCard'
import { SeeAllLink } from '@/components/mantine/SeeAllLink'
import { DIFFICULTY_LABEL_KEY, DifficultyBadge } from '@/components/mantine/DifficultyBadge'
import { formatDuration } from '@/lib/duration'

/**
 * A creator's contents as a swipeable row of square cards, the sibling of
 * `ObjectsCarousel`: each `CoverCard` is one link to the content page, titled
 * over a bottom scrim with its difficulty and reading time. The 2px teal outline is
 * the content identity (DESIGN.md → Colors). `seeAllHref` adds the "See all"
 * pill to the contents search, narrowed to the row's author.
 */
export const ContentsCarousel = async ({
  contents,
  total,
  seeAllHref,
  ...props
}: CarouselProps & {
  /** The whole list as a scoped search (`scopedSearchHref`); no pill without it. */
  seeAllHref?: Route
  contents: (string | Content)[] | null | undefined
  /** How many there are in all, when `contents` is only the first page of them. */
  total?: number
}) => {
  const { t } = await getT('contents-carousel')
  const validContents = filterPopulated<Content>(contents)

  if (validContents.length === 0) {
    return (
      <Text size="sm" c="dimmed">
        {t('No contents available')}
      </Text>
    )
  }

  return (
    <Stack>
      {/* h2: the carousel is a section of its page, right under the h1. */}
      <Group justify="space-between" align="center" gap="xs" wrap="nowrap">
        <Title order={2} size="h5">
          {t('Contents')}{' '}
          <Text span c="dimmed" fw={400} inherit className="tabular-nums">
            {Math.max(total ?? 0, validContents.length)}
          </Text>
        </Title>
        {seeAllHref && <SeeAllLink href={seeAllHref} />}
      </Group>
      <Carousel
        // The carousel's region, named like its section (Mantine leaves it unnamed).
        aria-label={t('Contents')}
        {...props}
        emblaOptions={{
          align: 'start',
        }}
        slideSize={{ base: '60%', sm: '33.3333%', md: '25%' }}
        slideGap="sm"
        withControls={false}
      >
        {validContents.map((content) => (
          <ContentsCarouselCard content={content} key={content.id} />
        ))}
      </Carousel>
    </Stack>
  )
}

const ContentsCarouselCard = async ({ content }: { content: Content }) => {
  const { t, lng } = await getT('contents-carousel-card')
  // The content's own picture, else the object it talks about (as tour stops).
  const image = stopImage(content)

  return (
    <CoverCard
      href={`/${lng}/content/${content.id}` as Route}
      imageUrl={image?.url}
      imageFocus={image?.focus}
      title={content.title}
      outline="var(--mantine-color-teal-6)"
    >
      <Group gap="xs">
        <DifficultyBadge difficulty={content.difficulty} size="xs">
          {t(DIFFICULTY_LABEL_KEY[content.difficulty])}
        </DifficultyBadge>
        {content.durationSeconds ? (
          <Group gap={4}>
            <Clock size={12} className="text-white" aria-hidden />
            <Text size="xs" c="gray.3">
              {formatDuration(content.durationSeconds, lng)}
            </Text>
          </Group>
        ) : null}
      </Group>
    </CoverCard>
  )
}
