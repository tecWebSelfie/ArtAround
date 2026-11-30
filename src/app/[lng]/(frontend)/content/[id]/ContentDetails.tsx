import { DifficultyBadge } from '@/components/mantine/DifficultyBadge'
import { DurationBadge } from '@/components/mantine/DurationBadge'
import { LockedPriceBadge } from '@/components/mantine/LockedPriceBadge'
import { getT } from '@/i18n.server'
import { formatRating } from '@/lib/rating'
import { filterPopulated, isPopulated } from '@/lib/isPopulated'
import { PictureGrid } from '@/components/mantine/PictureGrid'
import { pictureSrc, usablePictures, type Picture } from '@/lib/picture'
import { PLACEHOLDER_IMAGE } from '@/lib/placeholder-image'
import { isLocked, isPaid } from '@/lib/price'
import { creditLine, LICENSE_NAME, LICENSE_URL } from '@/lib/content-rights'
import type {
  Content,
  ContentImage,
  Difficulty,
  Museum,
  MuseumCategory,
  Object,
  Tour,
  User,
} from '@/payload-types'
import {
  Anchor,
  Avatar,
  Badge,
  Card,
  Group,
  Image,
  List,
  ListItem,
  Stack,
  Text,
  ThemeIcon,
  Title,
} from '@mantine/core'
import {
  Baby,
  EyeOff,
  BookOpen,
  ChevronRight,
  Landmark,
  LockOpen,
  Route as RouteIcon,
  Star,
} from 'lucide-react'
import type { Route } from 'next'
import { ProgressLink } from '@/components/navigation/ProgressLink'
import type { ReactNode } from 'react'

/**
 * Everything around a content's text on its canonical page
 * (`/[lng]/content/[id]`): what kind of read it is (difficulty, audience,
 * rating, price, categories), its pictures and sources, the object it is
 * about and that object's museum, who wrote it, the tours that include it and
 * the other contents about the same object.
 *
 * Presentational only: `page.tsx` loads every relation as the visitor (so
 * access rules hold) in the visitor's language, and passes the reduced docs
 * here; each section hides itself when its data is missing. Async Server
 * Component (`getT`), so links are plain `next/link` elements rather than
 * Mantine `component={ProgressLink}` props, which can't cross the client boundary.
 */

export type ContentDetailsObject = Pick<
  Object,
  'id' | 'name' | 'description' | 'artist' | 'dating' | 'thumbnail'
>
export type ContentDetailsMuseum = Pick<Museum, 'id' | 'name' | 'shortDescription'>
export type ContentDetailsAuthor = Pick<User, 'id' | 'name' | 'avatar' | 'bio'>
export type ContentDetailsTour = Pick<Tour, 'id' | 'title' | 'thumbnail' | 'museum'> & {
  /**
   * A tour without its own thumbnail borrows its first stop's picture, as its
   * page's cover does (`src/lib/content-details.ts`).
   */
  stopPicture?: Picture | null
}
export type ContentDetailsRelated = Pick<
  Content,
  'id' | 'title' | 'difficulty' | 'durationSeconds' | 'images'
>

export type ContentDetailsProps = {
  /** The page's localized content (depth 0): badges, sources, credits, dates. */
  content: Pick<
    Content,
    | 'difficulty'
    | 'audience'
    | 'price'
    | 'body'
    | 'lfrs'
    | 'sources'
    | 'license'
    | 'visibility'
    | 'createdAt'
    | 'updatedAt'
  >
  object?: ContentDetailsObject | null
  museum?: ContentDetailsMuseum | null
  author?: ContentDetailsAuthor | null
  /** Who holds the rights: the museum named in `rightsMuseum`, else the author. */
  rightsHolder?: string | null
  categories?: Pick<MuseumCategory, 'id' | 'name'>[]
  images?: Pick<ContentImage, 'id' | 'url' | 'thumbnailURL' | 'alt' | 'sizes'>[]
  tours?: ContentDetailsTour[]
  /** Other contents about the same object, without this one. */
  related?: ContentDetailsRelated[]
}

/**
 * The content at a glance (difficulty, privacy, audience, rating, price or
 * unlocked, categories): rendered by the page right under the title and the
 * length, so the facts come before the text rather than after it. Icon +
 * label on every badge, never color alone.
 */
export async function ContentGlance({
  content,
  categories = [],
}: Pick<ContentDetailsProps, 'content' | 'categories'>) {
  const { t, lng } = await getT('content-page')
  // Literal keys so i18next-cli keeps them (DIFFICULTY_LABEL_KEY is dynamic).
  const difficultyLabel: Record<Difficulty, string> = {
    easy: t('Easy'),
    medium: t('Medium'),
    hard: t('Hard'),
  }
  const ratingsCount = content.lfrs?.ratingsCount ?? 0
  const ratingsAverage = content.lfrs?.ratingsAverage
  return (
    <Group gap="xs">
      <DifficultyBadge difficulty={content.difficulty} size="lg" variant="light">
        {difficultyLabel[content.difficulty]}
      </DifficultyBadge>
      {/* Private: only its author and group-visit guests can read it. */}
      {content.visibility === 'private' && (
        <Badge size="lg" variant="light" color="gray" leftSection={<EyeOff size={14} />}>
          {t('Private')}
        </Badge>
      )}
      {content.audience === 'children' && (
        <Badge size="lg" variant="light" color="pink" leftSection={<Baby size={14} />}>
          {t('For children')}
        </Badge>
      )}
      {ratingsCount > 0 && ratingsAverage != null && (
        <Badge
          size="lg"
          variant="light"
          color="yellow"
          leftSection={<Star size={14} fill="currentColor" />}
          aria-label={t('Rated {{rating}} out of 5', {
            rating: formatRating(ratingsAverage, lng),
          })}
          className="tabular-nums"
        >
          {`${formatRating(ratingsAverage, lng)} (${ratingsCount})`}
        </Badge>
      )}
      {/* A paid content shows its price while locked; once readable (bought,
          or the visitor is its author or museum staff) it says so instead. */}
      {/* Locked implies paid (`src/lib/price.ts`). */}
      {isPaid(content) &&
        (isLocked(content) ? (
          <LockedPriceBadge price={content.price ?? 0} size="lg" />
        ) : (
          <Badge size="lg" variant="light" color="teal" leftSection={<LockOpen size={14} />}>
            {t('Unlocked')}
          </Badge>
        ))}
      {/* `default`: a bordered neutral chip with body-colored text (the gray
          outline variant drew its label at 3.3:1). */}
      {categories.map((category) => (
        <Badge key={category.id} size="lg" variant="default">
          {category.name}
        </Badge>
      ))}
    </Group>
  )
}

export async function ContentDetails({
  content,
  object,
  museum,
  author,
  rightsHolder,
  images = [],
  tours = [],
  related = [],
}: ContentDetailsProps) {
  const { t, lng } = await getT('content-page')
  // Literal keys so i18next-cli keeps them (DIFFICULTY_LABEL_KEY is dynamic).
  const difficultyLabel: Record<Difficulty, string> = {
    easy: t('Easy'),
    medium: t('Medium'),
    hard: t('Hard'),
  }
  const pictures = usablePictures(images)
  const credit = creditLine({
    holder: rightsHolder,
    createdAt: content.createdAt,
    license: content.license,
  })
  const objectImage = isPopulated(object?.thumbnail) ? object.thumbnail : null
  const sources = content.sources ?? []

  return (
    <Stack gap="xl">
      {pictures.length > 0 && (
        <Section title={t('Pictures')}>
          {/* Tapping a picture opens them all full screen (PictureLightbox). */}
          <PictureGrid pictures={pictures} />
        </Section>
      )}

      {sources.length > 0 && (
        <Section title={t('Sources')}>
          <SourcesList sources={sources} />
        </Section>
      )}

      {object && (
        <Section title={t('About the object')}>
          <ObjectCard object={object} museum={museum} image={objectImage} />
        </Section>
      )}

      {author && (
        <Section title={t('Written by')}>
          <AuthorLink author={author} lng={lng} />
        </Section>
      )}

      {tours.length > 0 && (
        <Section title={t('In these tours')}>
          <Stack gap="xs">
            {tours.map((tour) => {
              // Its own thumbnail, else a stop's picture; the icon only without either.
              const cover = isPopulated(tour.thumbnail) ? tour.thumbnail : null
              const tourMuseum = isPopulated(tour.museum) ? tour.museum.name : null
              return (
                <LinkRow
                  key={tour.id}
                  href={`/${lng}/tour/${tour.id}` as Route}
                  image={pictureSrc(cover?.url ? cover : tour.stopPicture, 'card')}
                  fallbackIcon={<RouteIcon size={22} aria-hidden />}
                  fallbackColor="grape"
                  title={tour.title}
                  subtitle={tourMuseum}
                />
              )
            })}
          </Stack>
        </Section>
      )}

      {related.length > 0 && (
        <Section title={t('More about this object')}>
          <Stack gap="xs">
            {related.map((item) => {
              // Its own picture, else the object's: they all show the same piece.
              const image =
                filterPopulated<ContentImage>(item.images).find((i) => i.url) ?? objectImage
              return (
                <LinkRow
                  key={item.id}
                  href={`/${lng}/content/${item.id}` as Route}
                  image={pictureSrc(image, 'card')}
                  fallbackIcon={<BookOpen size={22} aria-hidden />}
                  fallbackColor="teal"
                  title={item.title}
                >
                  <Group gap={6}>
                    <DifficultyBadge difficulty={item.difficulty} size="xs" variant="light">
                      {difficultyLabel[item.difficulty]}
                    </DifficultyBadge>
                    {item.durationSeconds ? (
                      <DurationBadge
                        seconds={item.durationSeconds}
                        lng={lng}
                        size="xs"
                        variant="light"
                        color="gray"
                      />
                    ) : null}
                  </Group>
                </LinkRow>
              )
            })}
          </Stack>
        </Section>
      )}

      {/* Credits: rights holder, licence (linked to its deed) and when the
          text last changed. Built from the author or museum and the licence
          field (src/lib/content-rights.ts), never typed by hand. */}
      <Stack gap={2}>
        {(credit.copyright || credit.license) && (
          <Text size="xs" c="dimmed">
            {credit.copyright}
            {credit.copyright && credit.license && ' · '}
            {credit.license &&
              (LICENSE_URL[credit.license] ? (
                <Anchor
                  href={LICENSE_URL[credit.license]}
                  target="_blank"
                  rel="license noopener"
                  inherit
                >
                  {LICENSE_NAME[credit.license]}
                </Anchor>
              ) : (
                t('All rights reserved')
              ))}
          </Text>
        )}
        <Text size="xs" c="dimmed">
          {t('Last updated {{date}}', {
            date: new Intl.DateTimeFormat(lng, { dateStyle: 'long' }).format(
              new Date(content.updatedAt),
            ),
          })}
        </Text>
      </Stack>
    </Stack>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Stack gap="sm" component="section">
      <Title order={2} size="h4">
        {title}
      </Title>
      {children}
    </Stack>
  )
}

/**
 * One related document as a single link (tour or content): a 56px picture,
 * or the identity-colored icon when it has none, its title and details.
 * Same shape as the tour page's stop rows.
 */
function LinkRow({
  href,
  image,
  fallbackIcon,
  fallbackColor,
  title,
  subtitle,
  children,
}: {
  href: Route
  image?: string | null
  fallbackIcon: ReactNode
  fallbackColor: string
  title: string
  subtitle?: string | null
  children?: ReactNode
}) {
  return (
    <ProgressLink
      href={href}
      className="-mx-2 block rounded-md px-2 py-1 text-inherit no-underline transition-colors hover:bg-(--mantine-color-default-hover)"
    >
      <Group gap="sm" wrap="nowrap">
        {image ? (
          <Image src={image} alt="" w={56} h={56} radius="md" fit="cover" className="shrink-0" />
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

/**
 * The work the content is about. Two rows: its identity (picture, name,
 * artist and date) side by side, then its description across the full card
 * width with the way out to the museum and the object's page beneath it, so
 * the card holds everything about the object, CTA included.
 */
async function ObjectCard({
  object,
  museum,
  image,
}: {
  object: NonNullable<ContentDetailsProps['object']>
  museum: ContentDetailsProps['museum']
  /** The object's populated thumbnail (the page computes it once). */
  image: Extract<NonNullable<ContentDetailsProps['object']>['thumbnail'], object> | null
}) {
  const { t, lng } = await getT('content-page')
  const objectImage = image
  const objectHref = `/${lng}/object/${object.id}` as Route
  return (
    <Card withBorder radius="md" padding="sm">
      <Stack gap="sm">
        <Group align="center" gap="md" wrap="nowrap">
          <ProgressLink
            href={objectHref}
            className="shrink-0 rounded-md outline-offset-2 focus-visible:outline-2"
            tabIndex={-1}
            aria-hidden
          >
            <Image
              src={objectImage?.thumbnailURL ?? objectImage?.url ?? PLACEHOLDER_IMAGE}
              alt=""
              w={{ base: 72, sm: 96 }}
              h={{ base: 72, sm: 96 }}
              radius="md"
              fit="cover"
            />
          </ProgressLink>
          <Stack gap={6} miw={0} className="flex-1">
            <ProgressLink href={objectHref} className="text-inherit no-underline hover:underline">
              <Title order={3} size="h4" lineClamp={2}>
                {object.name}
              </Title>
            </ProgressLink>
            {(object.artist || object.dating) && (
              <Text size="sm" c="dimmed">
                {[object.artist, object.dating].filter(Boolean).join(' · ')}
              </Text>
            )}
          </Stack>
        </Group>
        {object.description && (
          <Text size="sm" lineClamp={3}>
            {object.description}
          </Text>
        )}
        <Group gap="xs">
          {museum && (
            <ProgressLink
              href={`/${lng}/museum/${museum.id}` as Route}
              // Primary .8 on light, .4 on dark (.8 was 1.8:1 there).
              className="inline-flex w-fit items-center gap-1 text-sm text-[light-dark(var(--mantine-primary-color-8),var(--mantine-primary-color-4))] hover:underline"
            >
              <Landmark size={14} aria-hidden />
              {museum.name}
            </ProgressLink>
          )}
          {/* `ms-auto` keeps the CTA at the right edge, with or without a museum. */}
          <ProgressLink
            href={objectHref}
            className="ms-auto inline-flex w-fit items-center gap-1 text-sm font-semibold text-(--mantine-color-anchor) hover:underline"
          >
            {t('View the object')}
            <ChevronRight size={14} aria-hidden />
          </ProgressLink>
        </Group>
      </Stack>
    </Card>
  )
}

/** The author's profile link: avatar, name and the start of their bio. */
function AuthorLink({
  author,
  lng,
}: {
  author: NonNullable<ContentDetailsProps['author']>
  lng: string
}) {
  const authorAvatar = isPopulated(author.avatar) ? author.avatar : null
  return (
    <ProgressLink
      href={`/${lng}/user/${author.id}` as Route}
      className="-mx-2 block rounded-md px-2 py-1 text-inherit no-underline transition-colors hover:bg-(--mantine-color-default-hover)"
    >
      <Group gap="sm" wrap="nowrap">
        <Avatar
          src={authorAvatar?.thumbnailURL ?? authorAvatar?.url}
          name={author.name.fullName}
          alt={author.name.fullName}
          color="initials"
          size="md"
        />
        <Stack gap={0} miw={0}>
          <Text fw={600} size="sm">
            {author.name.fullName}
          </Text>
          {author.bio && (
            <Text size="xs" c="dimmed" lineClamp={2}>
              {author.bio}
            </Text>
          )}
        </Stack>
      </Group>
    </ProgressLink>
  )
}

/**
 * The content's sources, numbered (an explicit marker: Tailwind's preflight
 * strips `ol` numbering), each linked when it has a URL.
 */
function SourcesList({
  sources,
}: {
  sources: NonNullable<ContentDetailsProps['content']['sources']>
}) {
  return (
    <List type="ordered" listStyleType="decimal" size="sm" spacing={4}>
      {sources.map((source, index) => (
        // `ListItem`, not `List.Item`: server component (see SearchResultCard).
        <ListItem key={source.id ?? index}>
          {source.url ? (
            <a
              href={source.url}
              target="_blank"
              rel="noopener noreferrer"
              className="text-(--mantine-color-anchor) underline-offset-2 hover:underline"
            >
              {source.label}
            </a>
          ) : (
            source.label
          )}
        </ListItem>
      ))}
    </List>
  )
}
