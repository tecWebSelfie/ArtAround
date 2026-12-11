/**
 * Shared UI (server components): the rows linking a tour, content or museum
 * on object, content and museum-page modals (`ObjectDetailsModal`,
 * `ContentDetails`, `object-related.ts`), so related documents look the same
 * everywhere.
 */

import { getT } from '@/i18n.server'
import { filterPopulated, isPopulated } from '@/lib/is-populated'
import { pictureFocus, pictureSrc, type Picture } from '@/lib/picture'
import type { Content, ContentImage, Tour } from '@/payload-types'
import { Group, Image, Stack, Text, ThemeIcon } from '@mantine/core'
import { BookOpen, ChevronRight, Route as RouteIcon } from 'lucide-react'
import type { Route } from 'next'
import type { ReactNode } from 'react'
import { ProgressLink } from '@/components/mantine/ProgressLink'
import { DifficultyBadge } from './DifficultyBadge'
import { DurationBadge } from './DurationBadge'

/**
 * The related-document rows of the detail pages: one link per tour, content
 * or museum, with a 56px picture (or the identity-colored icon when it has
 * none), its title and details. The content page ("In these tours", "More
 * about this object"), the object page and its museum-page modal ("Contents
 * about it", "Tours that stop here", the museum) list through them, so a
 * tour or a content looks the same wherever it is offered. Same shape as the
 * tour page's stop rows.
 *
 * Server components: the links are plain `ProgressLink` elements, not
 * Mantine `component={…}` props, which can't cross the client boundary.
 */
export function LinkRow({
  href,
  image,
  imageFocus,
  fallbackIcon,
  fallbackColor,
  title,
  subtitle,
  children,
}: {
  href: Route
  image?: string | null
  /** Where the square crop centres the picture (`pictureFocus`). */
  imageFocus?: string
  fallbackIcon: ReactNode
  fallbackColor: string
  title: string
  subtitle?: ReactNode
  children?: ReactNode
}) {
  return (
    <ProgressLink
      href={href}
      className="-mx-2 block rounded-md px-2 py-1 text-inherit no-underline transition-colors hover:bg-(--mantine-color-default-hover)"
    >
      <Group gap="sm" wrap="nowrap">
        {image ? (
          <Image
            src={image}
            alt=""
            w={56}
            h={56}
            radius="md"
            fit="cover"
            className="shrink-0"
            // The picture's focal point is data: inline.
            style={{ objectPosition: imageFocus }}
          />
        ) : (
          <ThemeIcon
            size={56}
            radius="md"
            variant="light"
            color={fallbackColor}
            className="shrink-0"
          >
            {fallbackIcon}
          </ThemeIcon>
        )}
        <Stack gap={6} miw={0} className="flex-1">
          <Text fw={600} size="sm" lineClamp={2}>
            {title}
          </Text>
          {subtitle && (
            <Text size="xs" c="dimmed" lineClamp={1}>
              {subtitle}
            </Text>
          )}
          {children}
        </Stack>
        <ChevronRight size={18} className="shrink-0 text-(--mantine-color-dimmed)" aria-hidden />
      </Group>
    </ProgressLink>
  )
}

/** What a tour row needs; `stopPicture` comes from `withStopPictures`. */
export type LinkRowTour = Pick<Tour, 'id' | 'title' | 'thumbnail'> & {
  /** A tour without its own thumbnail borrows a stop's picture, as its page's cover does. */
  stopPicture?: Picture | null
}

/**
 * A tour: its thumbnail, else a stop's picture, else the grape route icon.
 * `subtitle` says what matters where it is listed (its museum on a content
 * page, its stops on a work's).
 */
export function TourLinkRow({
  lng,
  tour,
  subtitle,
}: {
  lng: string
  tour: LinkRowTour
  subtitle?: ReactNode
}) {
  const cover = isPopulated(tour.thumbnail) && tour.thumbnail.url ? tour.thumbnail : null
  return (
    <LinkRow
      href={`/${lng}/tour/${tour.id}` as Route}
      image={pictureSrc(cover ?? tour.stopPicture, 'card')}
      imageFocus={pictureFocus(cover ?? tour.stopPicture)}
      fallbackIcon={<RouteIcon size={22} aria-hidden />}
      fallbackColor="grape"
      title={tour.title}
      subtitle={subtitle}
    />
  )
}

export type LinkRowContent = Pick<
  Content,
  'id' | 'title' | 'difficulty' | 'durationSeconds' | 'images'
>

/**
 * A content: its first picture, else `fallbackPicture` (the work it is about:
 * contents listed together usually show the same piece), else the teal book
 * icon; under the title, its difficulty and reading time.
 */
export async function ContentLinkRow({
  lng,
  content,
  fallbackPicture,
}: {
  lng: string
  content: LinkRowContent
  fallbackPicture?: Picture | null
}) {
  const { t } = await getT('content-page')
  // Literal keys so i18next-cli keeps them (DIFFICULTY_LABEL_KEY is dynamic).
  const difficultyLabel = { easy: t('Easy'), medium: t('Medium'), hard: t('Hard') }
  const image =
    filterPopulated<ContentImage>(content.images).find((picture) => picture.url) ?? fallbackPicture
  return (
    <LinkRow
      href={`/${lng}/content/${content.id}` as Route}
      image={pictureSrc(image, 'card')}
      imageFocus={pictureFocus(image)}
      fallbackIcon={<BookOpen size={22} aria-hidden />}
      fallbackColor="teal"
      title={content.title}
    >
      <Group gap={6}>
        <DifficultyBadge difficulty={content.difficulty} size="xs" variant="light">
          {difficultyLabel[content.difficulty]}
        </DifficultyBadge>
        {content.durationSeconds ? (
          <DurationBadge
            seconds={content.durationSeconds}
            lng={lng}
            size="xs"
            variant="light"
            color="gray"
          />
        ) : null}
      </Group>
    </LinkRow>
  )
}
