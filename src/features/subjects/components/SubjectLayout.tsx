/**
 * Server-rendered page body of a subject (author, movement or event): details,
 * works and tours linked to it. Rendered by `subject/[id]/page.tsx`
 * (feature: Subjects, docs/subjects-and-wikidata.md).
 */
import { LinkButton } from '@/components/mantine/LinkButton'
import { LinkAnchor } from '@/components/mantine/LinkAnchor'
import { SeeAllLink } from '@/components/mantine/SeeAllLink'
import { BackButton } from '@/features/shell/components/BackButton'
import { ShareButton } from '@/features/qr/components/ShareButton'
import { getT } from '@/i18n.server'
import { PLACEHOLDER_IMAGE } from '@/lib/placeholder-image'
import { wikidataUrl } from '@/features/subjects/lib/wikidata'
import type { Subject } from '@/payload-types'
import {
  Anchor,
  Badge,
  Box,
  Container,
  Grid,
  GridCol,
  Group,
  Image,
  Stack,
  Text,
  ThemeIcon,
  Title,
} from '@mantine/core'
import { Amphora, BookOpen, ChevronRight, ExternalLink, FilePlus } from 'lucide-react'
import type { Route } from 'next'
import type { ReactNode } from 'react'
import { SubjectPicture } from './SubjectPicture'

/**
 * The subject page's layout (chosen among six variants, 2026-12-03).
 *
 * - Phones: the picture is the cover, full-bleed and ~60% of the screen,
 *   with Back and the language switcher as dark pills on it and the kind and
 *   name on a strong bottom scrim. The description goes under the cover, so a
 *   long one never hides the picture.
 * - Desktop (md): the object page's sticky 5/12 picture pane, as tall as the
 *   viewport allows, beside the name and description (in view on landing,
 *   which a name at the foot of a tall portrait wouldn't be), the contents
 *   and the works.
 *
 * Everywhere: the picture leads and the works are compact rows, never as big
 * as it. "Contents about it" also lists the contents about the subject's
 * works, and says so with an icon and a line when there are none. Writing
 * one is a quiet link for signed-in visitors only: someone just visiting
 * isn't pushed toward authoring.
 *
 * `page.tsx` loads the data; this file only lays it out.
 */

export type SubjectView = {
  lng: string
  id: string
  signedIn: boolean
  subject: Pick<Subject, 'name' | 'kind' | 'description' | 'wikidataId'>
  kindLabel: string
  /** Commons image through next/image, and its file page for the credit. */
  picture: { src: string; page: string } | null
  works: { id: string; name: string; dating?: string | null; src: string | null }[]
  /** The search scoped to this subject when the list holds only the first works. */
  seeAllHref: Route | null
  /**
   * Contents about the subject, then about its works (`about` names the
   * work); `src` is the row's thumbnail, null for the content icon.
   */
  readings: { id: string; title: string; about?: string; src: string | null }[]
}

export async function SubjectLayout({ view }: { view: SubjectView }) {
  return (
    // Bottom: `--page-end` (globals.css), the shared air under a page's last block.
    <Box component="main" className="pb-(--page-end)">
      <Box hiddenFrom="md">
        <PhoneCover view={view} />
      </Box>
      {/* Phones: `xl` between the cover and the description under it. */}
      <Container
        size="sm"
        className="pt-(--mantine-spacing-xl) from-md:max-w-[1140px] from-md:pt-(--mantine-spacing-md)"
      >
        <Stack gap="lg">
          <Box visibleFrom="md">
            <BackButton withLanguage href={`/${view.lng}/navigator` as Route} />
          </Box>
          <Grid gap={{ base: 'lg', md: 48 }} align="flex-start">
            <GridCol span={{ md: 5 }} visibleFrom="md" className="sticky top-(--site-pane-top)">
              <Box className="h-[min(var(--site-pane-height),640px)]">
                <SubjectPicture
                  src={view.picture?.src ?? null}
                  alt={view.picture ? view.subject.name : ''}
                  kind={view.subject.kind}
                  sizes="460px"
                />
              </Box>
              <Credit view={view} />
            </GridCol>
            <GridCol span={{ base: 12, md: 7 }}>
              <Stack gap="xl">
                {/* Phones: what the cover doesn't carry. */}
                <Stack gap="xs" hiddenFrom="md">
                  {view.subject.description && <Text>{view.subject.description}</Text>}
                  <Group justify="space-between" gap="xs">
                    <WikidataLink view={view} />
                    <Credit view={view} />
                  </Group>
                </Stack>
                <Box visibleFrom="md">
                  <Identity view={view} />
                </Box>
                <Readings view={view} />
                <WorksRows view={view} />
              </Stack>
            </GridCol>
          </Grid>
        </Stack>
      </Container>
    </Box>
  )
}

/**
 * Back as a dark translucent pill over a picture. Its fixed background
 * replaces Mantine's subtle hover, so the pill darkens on hover itself, as
 * the language switcher beside it does.
 */
const ON_PICTURE_CONTROLS =
  '[&_.mantine-Button-root]:rounded-full [&_.mantine-Button-root]:bg-black/50 [&_.mantine-Button-root]:text-white [&_.mantine-Button-root]:backdrop-blur-sm [&_.mantine-Button-root]:transition-colors [&_.mantine-Button-root:hover]:bg-black/75'

/**
 * The phone cover. Without a picture the kind's icon fills it and the text
 * keeps the body colors (no scrim, nothing to darken).
 */
async function PhoneCover({ view }: { view: SubjectView }) {
  const onImage = !!view.picture
  return (
    <Box className="relative h-[62svh] max-h-[560px] min-h-[320px]">
      <SubjectPicture
        src={view.picture?.src ?? null}
        alt={view.picture ? view.subject.name : ''}
        kind={view.subject.kind}
        // Hidden from `md` (62em) but still rendered: there the browser
        // takes the smallest candidate instead of a screen-wide picture.
        sizes="(min-width: 62em) 1px, 100vw"
        radius={0}
        // Above the fold on phones: the page's largest element.
        priority
      />
      {onImage && (
        // Strong at the foot, where the name sits: white text stays above
        // 4.5:1 on a white statue or a bright sky.
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-3/5 bg-linear-to-t from-black/90 via-black/55 to-transparent" />
      )}
      <Box
        className={`absolute inset-x-0 top-0 p-(--mantine-spacing-xs) ${onImage ? ON_PICTURE_CONTROLS : ''}`}
      >
        <BackButton withLanguage href={`/${view.lng}/navigator` as Route} />
      </Box>
      <Stack
        gap={6}
        className={`absolute inset-x-0 bottom-0 p-(--mantine-spacing-md) pb-(--mantine-spacing-lg) ${onImage ? 'text-white [text-shadow:0_1px_8px_rgb(0_0_0/0.45)]' : ''}`}
      >
        <Badge
          variant={onImage ? 'white' : 'light'}
          color={onImage ? 'dark' : 'gray'}
          w="fit-content"
        >
          {view.kindLabel}
        </Badge>
        {/* The tour page's title row: Share at the trailing edge (a
            subject belongs to no museum, so there is nothing to print). */}
        <Group justify="space-between" align="flex-end" wrap="nowrap" gap="sm">
          <Title order={1} lineClamp={3} className="text-balance">
            {view.subject.name}
          </Title>
          <ShareButton kind="subject" id={view.id} title={view.subject.name} />
        </Group>
      </Stack>
    </Box>
  )
}

/** Desktop identity, at the top of the right pane. */
async function Identity({ view }: { view: SubjectView }) {
  return (
    <Stack gap="xs">
      <Badge variant="light" color="gray">
        {view.kindLabel}
      </Badge>
      <Group justify="space-between" align="flex-start" wrap="nowrap" gap="sm">
        <Title order={1} className="text-balance">
          {view.subject.name}
        </Title>
        <ShareButton kind="subject" id={view.id} title={view.subject.name} />
      </Group>
      {view.subject.description && <Text className="max-w-[60ch]">{view.subject.description}</Text>}
      <WikidataLink view={view} />
    </Stack>
  )
}

async function WikidataLink({ view }: { view: SubjectView }) {
  const { t } = await getT('object-details')
  if (!view.subject.wikidataId) return null
  return (
    <Anchor
      href={wikidataUrl(view.subject.wikidataId)}
      target="_blank"
      size="sm"
      className="inline-flex w-fit items-center gap-1"
    >
      <ExternalLink size={14} aria-hidden /> {t('On Wikidata')} ({view.subject.wikidataId})
    </Anchor>
  )
}

/** The Commons credit: the file page names its author and licence. */
async function Credit({ view }: { view: SubjectView }) {
  const { t } = await getT('object-details')
  if (!view.picture) return null
  return (
    <Anchor
      href={view.picture.page}
      target="_blank"
      rel="noopener noreferrer"
      size="xs"
      c="dimmed"
      display="inline-block"
      mt={4}
    >
      {t('Picture: Wikimedia Commons')}
    </Anchor>
  )
}

function SectionTitle({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <Group gap="xs" wrap="nowrap">
      {icon}
      <Title order={2} size="h4">
        {children}
      </Title>
    </Group>
  )
}

const ROW =
  '-mx-2 block rounded-md px-2 py-1 text-inherit no-underline transition-colors hover:bg-(--mantine-color-default-hover)'
const SECTION_ICON = 'shrink-0 text-(--mantine-color-dimmed)'

/**
 * The contents about the subject, then about its works. Empty: an icon, a
 * heading and a line saying where they will appear. Writing one is a quiet
 * link, for signed-in visitors only.
 */
async function Readings({ view }: { view: SubjectView }) {
  const { t } = await getT('object-details')
  return (
    <Stack gap="sm" component="section">
      <SectionTitle icon={<BookOpen size={20} aria-hidden className={SECTION_ICON} />}>
        {t('Contents about it')}
      </SectionTitle>
      {view.readings.length > 0 ? (
        <Stack gap={4}>
          {view.readings.map((reading) => (
            <LinkAnchor
              key={reading.id}
              href={`/${view.lng}/content/${reading.id}` as Route}
              underline="never"
              c="inherit"
              className={ROW}
            >
              <Group gap="sm" wrap="nowrap">
                {/* The content's picture, else its work's photo (page.tsx);
                    the content-teal icon only when neither exists. */}
                {reading.src ? (
                  <Image
                    src={reading.src}
                    alt=""
                    w={48}
                    h={48}
                    radius="md"
                    fit="cover"
                    className="shrink-0"
                  />
                ) : (
                  <ThemeIcon
                    size={48}
                    radius="md"
                    variant="light"
                    color="teal"
                    className="shrink-0"
                  >
                    <BookOpen size={20} aria-hidden />
                  </ThemeIcon>
                )}
                <Stack gap={2} miw={0} className="flex-1">
                  <Text fw={600} size="sm" lineClamp={2}>
                    {reading.title}
                  </Text>
                  {reading.about && (
                    <Text size="xs" c="dimmed" lineClamp={1}>
                      {t('About {{work}}', { work: reading.about })}
                    </Text>
                  )}
                </Stack>
                <ChevronRight size={18} aria-hidden className={SECTION_ICON} />
              </Group>
            </LinkAnchor>
          ))}
        </Stack>
      ) : (
        <Group gap="md" wrap="nowrap" align="flex-start" py="xs">
          <ThemeIcon size={48} radius="xl" variant="light" color="teal" className="shrink-0">
            <BookOpen size={22} aria-hidden />
          </ThemeIcon>
          <Stack gap={2}>
            <Text fw={600}>{t('No contents yet')}</Text>
            <Text size="sm" c="dimmed">
              {t('Contents about {{name}} and its works will appear here.', {
                name: view.subject.name,
              })}
            </Text>
          </Stack>
        </Group>
      )}
      {view.signedIn && (
        <LinkButton
          href={`/${view.lng}/content/new?subject=${view.id}` as Route}
          variant="subtle"
          size="compact-sm"
          leftSection={<FilePlus size={14} aria-hidden />}
          w="fit-content"
        >
          {t('Write a content about it')}
        </LinkButton>
      )}
    </Stack>
  )
}

/** Compact rows (48px thumbnail, name, date): a list, never as big as the picture. */
async function WorksRows({ view }: { view: SubjectView }) {
  const { t } = await getT('object-details')
  if (view.works.length === 0) return null
  return (
    <Stack gap="sm" component="section">
      <Group justify="space-between" align="center" gap="xs" wrap="nowrap">
        <SectionTitle icon={<Amphora size={20} aria-hidden className={SECTION_ICON} />}>
          {t('Works in the collection')}
        </SectionTitle>
        {view.seeAllHref && <SeeAllLink href={view.seeAllHref} />}
      </Group>
      <Stack gap={4}>
        {view.works.map((work) => (
          <LinkAnchor
            key={work.id}
            href={`/${view.lng}/object/${work.id}` as Route}
            underline="never"
            c="inherit"
            className={ROW}
          >
            <Group gap="sm" wrap="nowrap">
              <Image
                src={work.src ?? PLACEHOLDER_IMAGE}
                alt=""
                w={48}
                h={48}
                radius="md"
                fit="cover"
                className="shrink-0"
              />
              <Stack gap={2} miw={0} className="flex-1">
                <Text fw={600} size="sm" lineClamp={1}>
                  {work.name}
                </Text>
                {work.dating && (
                  <Text size="xs" c="dimmed">
                    {work.dating}
                  </Text>
                )}
              </Stack>
              <ChevronRight size={18} aria-hidden className={SECTION_ICON} />
            </Group>
          </LinkAnchor>
        ))}
      </Stack>
    </Stack>
  )
}
