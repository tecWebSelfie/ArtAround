/**
 * Objects: the body of an object's detail view (`ObjectDetailsContent`: cover,
 * creators, movements, related contents/tours/museum). Server component with no
 * database reads, so Storybook can render it; the data comes from the object page
 * (`object/[id]`) and the museum/navigation object modals, via `loadObjectRelated`.
 */
import { getT } from '@/i18n.server'
import { pictureFocus, pictureSrc } from '@/lib/picture'
import { isPopulated } from '@/lib/is-populated'
import type { ObjectRelated } from '@/features/objects/lib/object-related'
import type { Object } from '@/payload-types'
import type { WorkSubjects } from '@/features/subjects/lib/subjects'
import { Badge, Box, Card, Group, Stack, Text, Title, type MantineBreakpoint } from '@mantine/core'
import { Landmark } from 'lucide-react'
import type { Route } from 'next'
import { Fragment, type ReactNode } from 'react'
// Link wrappers: this server component can't pass `component={Link}` to Mantine.
import { LinkAnchor, LinkBadge } from '@/components/mantine/LinkAnchor'
import { DetailCover } from '@/components/mantine/DetailCover'
import { ContentLinkRow, LinkRow, TourLinkRow } from '@/components/mantine/LinkRow'

type SubjectRef = { id: string; name: string }
type SubjectHref = (id: string) => Route

/** Comma-separated creators, each a link to its subject page unless links are off. */
function CreatorLinks({
  creators,
  subjectLinks,
  subjectHref,
}: {
  creators: SubjectRef[]
  subjectLinks: boolean
  subjectHref: SubjectHref
}) {
  return creators.map((creator, index) => (
    <span key={creator.id}>
      {index > 0 && ', '}
      {subjectLinks ? (
        <LinkAnchor href={subjectHref(creator.id)} inherit>
          {creator.name}
        </LinkAnchor>
      ) : (
        creator.name
      )}
    </span>
  ))
}

/** The movements as badges, linked to their subject pages unless links are off. */
function MovementBadges({
  movements,
  subjectLinks,
  subjectHref,
}: {
  movements: SubjectRef[]
  subjectLinks: boolean
  subjectHref: SubjectHref
}) {
  return (
    <Group gap={6}>
      {movements.map((movement) =>
        subjectLinks ? (
          <LinkBadge
            key={movement.id}
            href={subjectHref(movement.id)}
            variant="light"
            color="gray"
            className="cursor-pointer"
          >
            {movement.name}
          </LinkBadge>
        ) : (
          <Badge key={movement.id} variant="light" color="gray">
            {movement.name}
          </Badge>
        ),
      )}
    </Group>
  )
}

// Server Component: renders the modal body. Wrap it in the `ObjectModal` shell
// from `./Modal` (client) to get open/close behaviour — never import this file
// from a Client Component: it pulls in `next-i18next/server`, which imports
// `next/root-params` and is invalid in client bundles.
export async function ObjectDetailsContent({
  object,
  related,
  hideContents = false,
  lightbox = false,
  coverHiddenFrom,
  subjects,
  headingOrder = 2,
  subjectLinks = true,
  titleActions,
}: {
  object: Object
  /**
   * The work's author and movement in the visitor's language
   * (`subjectsOfWork`), loaded by the page: this component stays free of
   * database reads so stories can render it.
   */
  subjects?: WorkSubjects
  /**
   * The contents, tours and museum around the work (`loadObjectRelated`),
   * listed as the same rows as on the content page. Each section shows only
   * when it has rows; the museum page's modal leaves the museum out (it is
   * the page beneath).
   */
  related?: Partial<ObjectRelated>
  /** Over the museum map: no contents list (the map's own actions open them). */
  hideContents?: boolean
  /** Only the object page: in modals no full-screen viewer stacks over the modal. */
  lightbox?: boolean
  /**
   * Hides the inline cover from this breakpoint up. The object page sets
   * `md`: on desktop it shows the cover in its own sticky pane beside these
   * details. Modals leave it unset (cover always inline).
   */
  coverHiddenFrom?: MantineBreakpoint
  /**
   * The work's name is the page's `h1` on the object page; in a dialog it
   * comes under the dialog's own title, so `h2`.
   */
  headingOrder?: 1 | 2
  /**
   * Author and movement as links to their subject pages. Off over the
   * museum map: a link there would leave the visit for another page.
   */
  subjectLinks?: boolean
  /** The page's Share and "Manage" buttons, at the title row's trailing edge. */
  titleActions?: ReactNode
}) {
  const { t, lng } = await getT('object-details')
  const thumbnail = isPopulated(object.thumbnail) ? object.thumbnail : null
  const { contents = [], tours = [], museum = null } = related ?? {}
  const sectionOrder = headingOrder === 1 ? 2 : 3
  // Author and movement as links to their subject pages (Wikidata import),
  // else the free-text artist the object was created with.
  const { creators = [], movements = [] } = subjects ?? {}
  const subjectHref = (id: string) => `/${lng}/subject/${id}` as Route
  // The museum's own record of the work, when it keeps one: the facts a label
  // in the room would carry. Rows without a value are left out.
  const facts = [
    { label: t('Inventory number'), value: object.inventoryNumber },
    { label: t('Provenance'), value: object.provenance },
    { label: t('Credit line'), value: object.creditLine },
    { label: t('Rights'), value: object.rights },
  ].filter((fact): fact is { label: string; value: string } => Boolean(fact.value?.trim()))

  return (
    <Stack gap="sm">
      {/* Photo and, when the object has one, its 3D model; the lightbox only on the object page. */}
      <Box hiddenFrom={coverHiddenFrom}>
        <DetailCover
          pictures={[thumbnail]}
          model={isPopulated(object.model) ? object.model : null}
          title={object.name}
          lightbox={lightbox}
          // The work whole, never cropped.
          fit="contain"
        />
      </Box>
      {/* The title row of the museum and tour pages. */}
      <Group justify="space-between" align="flex-start" wrap="nowrap" gap="sm">
        <Title order={headingOrder} size={headingOrder === 1 ? 'h2' : 'h3'} textWrap="balance">
          {object.name}
        </Title>
        {titleActions && (
          <Group gap="xs" wrap="nowrap" className="shrink-0">
            {titleActions}
          </Group>
        )}
      </Group>
      {(creators.length > 0 || object.artist || object.dating) && (
        <Text size="sm" c="dimmed">
          {creators.length ? (
            <CreatorLinks
              creators={creators}
              subjectLinks={subjectLinks}
              subjectHref={subjectHref}
            />
          ) : (
            object.artist
          )}
          {(creators.length > 0 || object.artist) && object.dating && ' · '}
          {object.dating}
        </Text>
      )}
      {movements.length > 0 && (
        <MovementBadges
          movements={movements}
          subjectLinks={subjectLinks}
          subjectHref={subjectHref}
        />
      )}
      {object.description && (
        // Typed in a multi-line field: its line breaks are kept.
        <Text size={headingOrder === 1 ? 'md' : 'sm'} maw="68ch" className="whitespace-pre-line">
          {object.description}
        </Text>
      )}
      {facts.length > 0 && (
        // A definition list: label beside value from a phone up, so the
        // record scans like a museum label, on a bordered card like one.
        <Card withBorder radius="md" padding="sm">
          <Box
            component="dl"
            m={0}
            className="grid grid-cols-[auto_1fr] gap-x-(--mantine-spacing-md) gap-y-(--mantine-spacing-xs) text-sm"
          >
            {facts.map(({ label, value }) => (
              <Fragment key={label}>
                <Text component="dt" size="sm" c="dimmed">
                  {label}
                </Text>
                <Text component="dd" size="sm" m={0}>
                  {value}
                </Text>
              </Fragment>
            ))}
          </Box>
        </Card>
      )}
      {museum && (
        <Section title={t('Where to see it')} order={sectionOrder}>
          <LinkRow
            href={`/${lng}/museum/${museum.id}` as Route}
            image={pictureSrc(museum.picture, 'card')}
            imageFocus={pictureFocus(museum.picture)}
            fallbackIcon={<Landmark size={22} aria-hidden />}
            fallbackColor="museum"
            title={museum.name}
            subtitle={museum.city}
          />
        </Section>
      )}
      {!hideContents && contents.length > 0 && (
        // Each content is a way in: its page, with its difficulty and length.
        <Section title={t('Contents about it')} order={sectionOrder}>
          {contents.map((content) => (
            <ContentLinkRow
              key={content.id}
              lng={lng}
              content={content}
              // Without a picture of its own, a content shows the work's.
              fallbackPicture={thumbnail}
            />
          ))}
        </Section>
      )}
      {tours.length > 0 && (
        <Section title={t('Tours that stop here')} order={sectionOrder}>
          {tours.map((tour) => (
            <TourLinkRow
              key={tour.id}
              lng={lng}
              tour={tour}
              subtitle={t('{{count}} stops', { count: tour.stops })}
            />
          ))}
        </Section>
      )}
    </Stack>
  )
}

/** A titled list of rows, spaced apart from the work's own text above. */
function Section({ title, order, children }: { title: string; order: 2 | 3; children: ReactNode }) {
  return (
    <Stack gap="xs" mt="md" component="section">
      <Title order={order} size="h5">
        {title}
      </Title>
      <Stack gap="xs">{children}</Stack>
    </Stack>
  )
}
