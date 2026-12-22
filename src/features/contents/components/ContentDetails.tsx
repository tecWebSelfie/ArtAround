import { DIFFICULTY_META } from '@/components/mantine/DifficultyBadge'
import { Fact } from '@/components/mantine/FactList'
import { LockedPriceBadge } from '@/features/checkout/components/LockedPriceBadge'
import { getT } from '@/i18n.server'
import { formatRating } from '@/features/contents/lib/rating'
import { isPopulated } from '@/lib/is-populated'
import { PictureGrid } from '@/components/mantine/PictureGrid'
import { usablePictures } from '@/lib/picture'
import { PLACEHOLDER_IMAGE } from '@/lib/placeholder-image'
import { isLocked, isPaid } from '@/features/checkout/lib/price'
import { creditLine, LICENSE_NAME, LICENSE_URL } from '@/features/contents/lib/content-rights'
import type {
  Content,
  ContentImage,
  Difficulty,
  Museum,
  MuseumCategory,
  Object,
  Subject,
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
  Title,
} from '@mantine/core'
import {
  Amphora,
  Baby,
  EyeOff,
  BookOpen,
  ChevronRight,
  Images,
  Landmark,
  Library,
  LockOpen,
  Palette,
  Route as RouteIcon,
  Star,
  Tag,
  UserRound,
  type LucideIcon,
} from 'lucide-react'
import type { Route } from 'next'
import { ProgressLink } from '@/components/mantine/ProgressLink'
import {
  ContentLinkRow,
  LinkRow,
  TourLinkRow,
  type LinkRowTour,
} from '@/components/mantine/LinkRow'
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

type ContentDetailsObject = Pick<
  Object,
  'id' | 'name' | 'description' | 'artist' | 'dating' | 'thumbnail'
>
type ContentDetailsMuseum = Pick<Museum, 'id' | 'name' | 'shortDescription'>
type ContentDetailsAuthor = Pick<User, 'id' | 'name' | 'avatar' | 'bio'>
export type ContentDetailsTour = LinkRowTour & Pick<Tour, 'museum'>
type ContentDetailsRelated = Pick<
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
  /** The artists, styles or events it is about, when it isn't about a work. */
  subjects?: Pick<Subject, 'id' | 'name' | 'description'>[]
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
 * The content at a glance (difficulty, audience, rating, categories, then
 * the states: private, price or unlocked): list items the page puts after the
 * length, in the `FactList` under the title (`ContentDetailsModalContent`),
 * so the facts come before the text. Facts are words with an icon; the
 * states stay badges, which now stand out among them.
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
  const DifficultyIcon = DIFFICULTY_META[content.difficulty].icon
  return (
    <>
      <Fact
        icon={<DifficultyIcon size={16} aria-hidden />}
        // The bare palette name ("red.9" → "red"): `Fact` picks the step.
        color={DIFFICULTY_META[content.difficulty].color.split('.')[0]}
      >
        {difficultyLabel[content.difficulty]}
      </Fact>
      {content.audience === 'children' && (
        <Fact icon={<Baby size={16} aria-hidden />} color="pink">
          {t('For children')}
        </Fact>
      )}
      {ratingsCount > 0 && ratingsAverage != null && (
        <Fact
          icon={<Star size={16} fill="currentColor" aria-hidden />}
          color="yellow"
          spoken={t('Rated {{rating}} out of 5', {
            rating: formatRating(ratingsAverage, lng),
          })}
        >
          {`${formatRating(ratingsAverage, lng)} (${ratingsCount})`}
        </Fact>
      )}
      {categories.map((category) => (
        <Fact key={category.id} icon={<Tag size={16} aria-hidden />}>
          {category.name}
        </Fact>
      ))}
      {/* Private: only its author and group-visit guests can read it. */}
      {content.visibility === 'private' && (
        <li>
          <Badge size="lg" variant="light" color="gray" leftSection={<EyeOff size={14} />}>
            {t('Private')}
          </Badge>
        </li>
      )}
      {/* A paid content shows its price while locked; once readable (bought,
          or the visitor is its author or museum staff) it says so instead.
          Locked implies paid (`src/features/checkout/lib/price.ts`). */}
      {isPaid(content) && (
        <li>
          {isLocked(content) ? (
            <LockedPriceBadge price={content.price ?? 0} size="lg" />
          ) : (
            <Badge size="lg" variant="light" color="teal" leftSection={<LockOpen size={14} />}>
              {t('Unlocked')}
            </Badge>
          )}
        </li>
      )}
    </>
  )
}

export async function ContentDetails({
  content,
  object,
  museum,
  subjects = [],
  author,
  rightsHolder,
  images = [],
  tours = [],
  related = [],
}: ContentDetailsProps) {
  const { t, lng } = await getT('content-page')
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
        <Section title={t('Pictures')} icon={Images}>
          {/* Tapping a picture opens them all full screen (PictureLightbox). */}
          <PictureGrid pictures={pictures} />
        </Section>
      )}

      {sources.length > 0 && (
        <Section title={t('Sources')} icon={Library}>
          <SourcesList sources={sources} />
        </Section>
      )}

      {object && (
        <Section title={t('About the object')} icon={Amphora}>
          <ObjectCard object={object} museum={museum} image={objectImage} />
        </Section>
      )}

      {subjects.length > 0 && (
        <Section title={t('What is it about?')} icon={Palette}>
          <Stack gap="xs">
            {subjects.map((subject) => (
              <LinkRow
                key={subject.id}
                href={`/${lng}/subject/${subject.id}` as Route}
                fallbackIcon={<Palette size={22} aria-hidden />}
                fallbackColor="gray"
                title={subject.name}
                subtitle={subject.description}
              />
            ))}
          </Stack>
        </Section>
      )}

      {author && (
        <Section title={t('Written by')} icon={UserRound}>
          <AuthorLink author={author} lng={lng} />
        </Section>
      )}

      {tours.length > 0 && (
        <Section title={t('In these tours')} icon={RouteIcon}>
          <Stack gap="xs">
            {tours.map((tour) => (
              <TourLinkRow
                key={tour.id}
                lng={lng}
                tour={tour}
                subtitle={isPopulated(tour.museum) ? tour.museum.name : null}
              />
            ))}
          </Stack>
        </Section>
      )}

      {related.length > 0 && (
        <Section title={t('More about this object')} icon={BookOpen}>
          <Stack gap="xs">
            {/* Without a picture of its own, a sibling shows the object's:
                they all talk about the same piece. */}
            {related.map((item) => (
              <ContentLinkRow
                key={item.id}
                lng={lng}
                content={item}
                fallbackPicture={objectImage}
              />
            ))}
          </Stack>
        </Section>
      )}

      {/* Credits: rights holder, licence (linked to its deed) and when the
          text last changed. Built from the author or museum and the licence
          field (src/features/contents/lib/content-rights.ts), never typed by hand. */}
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
                  // Underlined: in the dimmed credit line its color alone
                  // (1.2:1 against the text) didn't tell it apart (WCAG 1.4.1).
                  underline="always"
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

/**
 * One block below the text. The heading leads with its kind's icon (the same
 * ones the global search uses: `Route` for tours, `BookOpen` for contents,
 * `UserRound` for people, `Amphora` for works), dimmed like the museum info
 * blocks, so a visitor scrolling past can tell the sections apart by shape.
 */
function Section({
  title,
  icon: Icon,
  children,
}: {
  title: string
  icon: LucideIcon
  children: ReactNode
}) {
  return (
    <Stack gap="sm" component="section">
      <Group gap="xs" wrap="nowrap">
        <Icon size={20} aria-hidden className="shrink-0 text-(--mantine-color-dimmed)" />
        <Title order={2} size="h4">
          {title}
        </Title>
      </Group>
      {children}
    </Stack>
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
