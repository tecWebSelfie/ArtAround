/**
 * Server component of the museum page (`museum/[id]/(details)/page.tsx`): hero,
 * tabs with the museum's tours and objects (contents tab) and its info. The
 * `MuseumEditing` flags come from `can()` in the route, so permissions are
 * decided there, not here.
 */

import { BackButton } from '@/features/shell/components/BackButton'
import { ShareButton } from '@/features/qr/components/ShareButton'
import { LinkButton } from '@/components/mantine/LinkButton'
import { ArtaroundTabs } from '@/components/mantine/ArtaroundTabs'
import { Fact, FactList } from '@/components/mantine/FactList'
import { DetailCover } from '@/components/mantine/DetailCover'
import { ObjectsCarousel } from '@/features/navigator/components/ObjectsCarousel'
import { ToursCarousel } from '@/features/navigator/components/ToursCarousel'
import { scopedSearchHref } from '@/features/search/lib/search-url'
import type { ReactNode } from 'react'
import { getT } from '@/i18n.server'
import { filterPopulated } from '@/lib/is-populated'
import { collectMuseumMarkers, mapNodes } from '@/features/map-editor/museum-plugin/markers-in-map'
import { SERVICE_META, type MarkerMeta } from '@/features/map-editor/museum-plugin/markers'
import { SERVICE_TYPES } from '@/features/map-editor/museum-plugin/service-node'
import { Museum, type MuseumThumbnail, type Tour } from '@/payload-types'
import { ACCESSIBILITY_COLOR } from '@/theme'
import { Divider, Grid, GridCol, Group, Stack, Text, Title } from '@mantine/core'
import { Accessibility, Amphora, BadgeInfo, Compass, MapPin } from 'lucide-react'
import type { Route } from 'next'
import { MuseumActions } from './MuseumActions'
import { MuseumInfo } from './MuseumPageParts'

/**
 * What the visitor may do on this museum, computed server-side with `can()`
 * (Payload's own access rules) by `page.tsx`. Absent = read-only (stories).
 */
export type MuseumEditing = {
  lng: string
  /** Director: metadata (field access on e.g. `name`). */
  canEditDetails: boolean
  /** Curator or director: the map (objects placement) and the staff page. */
  canManageMap: boolean
  /** Any signed-in visitor: tours and contents are user-generated. */
  isSignedIn: boolean
  /** Source-locale (`en`) values for the metadata form. */
  source: Pick<Museum, 'id' | 'name' | 'shortDescription' | 'email' | 'location' | 'brandColor'> & {
    descriptionHTML: string
  }
}

export default async function MuseumPage({
  museum,
  editing,
  navigationHref,
  translationNotice,
  openOnInfo = false,
}: {
  museum: Museum
  editing?: MuseumEditing
  /** The "translating" line, while texts are on their English fallback. */
  translationNotice?: ReactNode
  /** Free navigation of this museum, when its map is saved (`museumNavigationEntry`). */
  navigationHref?: Route | null
  /** Open on the Info tab (`?tab=info`) instead of the contents. */
  openOnInfo?: boolean
}) {
  const { t, lng } = await getT('museum-page')

  const tours = filterPopulated<Tour>(museum.tours?.docs)
  return (
    // One stacked column on phones. From `md` the page is a centered
    // container (1140px of content inside `xl` padding) and the hero splits
    // into cover | identity, so neither the cover (height-capped by
    // DetailCover) nor the tour deck (beside the objects, below) outgrows the
    // viewport.
    <Stack
      component="main"
      mx={{ base: 'md', sm: 'xl', md: 'auto' }}
      px={{ md: 'xl' }}
      maw={{ md: 1204 }}
      mt="sm"
      // `--page-end` (globals.css): the shared air under a page's last block.
      className="pb-(--page-end)"
    >
      {/* Up a level: back where the visitor came from, else the navigator. */}
      <BackButton withLanguage href={`/${lng}/navigator` as Route} />
      {/* Hero. Mantine's Grid lays out with `gap`, so below md (both columns
          full width, `md` gap) it stacks exactly like the page's Stack. */}
      <Grid gap={{ base: 'md', md: 'xl' }} align="flex-start" pb={{ md: 'md' }}>
        {/* The museum's photos: the first as cover, all of them in the
            lightbox. 5/12 beside the identity on desktop, so the tabs and the
            tour deck still reach the first viewport. */}
        <GridCol span={{ base: 12, md: 5 }}>
          <DetailCover
            pictures={filterPopulated<MuseumThumbnail>(museum.thumbnails)}
            title={museum.name}
          />
        </GridCol>
        {/* Identity and actions: the right pane on desktop. */}
        <GridCol span={{ base: 12, md: 7 }}>
          {/* Two groups, a line between them: what this place is, then what
              to do. */}
          <Stack gap={20}>
            <Stack gap={20}>
              <Stack gap={4}>
                {/* The title row of the tour page: the name, then Share (and the tools) at its
                    trailing edge (a link or code to the museum page; its
                    curators and director also get the printable code, an
                    entrance poster that opens the app in this museum). */}
                <Group justify="space-between" align="flex-start" wrap="nowrap" gap="sm">
                  <Title order={1} size="h2" textWrap="balance">
                    {museum.name}
                  </Title>
                  <Group gap="xs" wrap="nowrap" className="shrink-0">
                    <ShareButton
                      kind="museum"
                      id={museum.id}
                      title={museum.name}
                      printMuseumId={editing?.canManageMap ? museum.id : null}
                    />
                    {editing && (
                      <MuseumActions
                        museumId={museum.id}
                        museumName={museum.name}
                        editing={editing}
                      />
                    )}
                  </Group>
                </Group>
                {museum.location?.city && (
                  <Group gap={4} c="dimmed" fz="sm">
                    <MapPin size={14} aria-hidden />
                    {museum.location.city}
                  </Group>
                )}
              </Stack>
              {/* The description opens what the museum offers: larger than the
                  facts and nearer to them than to the name, so it reads as a
                  lead line and not as one more row of the list. */}
              <Stack gap="sm" className="empty:hidden">
                {museum.shortDescription && <Text size="lg">{museum.shortDescription}</Text>}
                {translationNotice}
                <MuseumServices museum={museum} accessibleLabel={t('Accessible')} />
              </Stack>
            </Stack>
            {/* Closes what the museum is before the way in. Not under the
                description: it would cut it from the services it opens. */}
            {navigationHref && (
              <>
                <Divider />
                {/* Primary color (museum blue by default) + compass: moving inside the
                    museum (DESIGN.md → Buttons). The tour gradient is kept for what
                    starts a tour. */}
                <LinkButton
                  href={navigationHref}
                  color="museum.8"
                  autoContrast
                  leftSection={<Compass size={18} aria-hidden />}
                  className="from-sm:self-start"
                >
                  {t('Explore the map')}
                </LinkButton>
              </>
            )}
          </Stack>
        </GridCol>
      </Grid>
      {/* Below md the tabs start a tier of their own: an extra 24px over the
          page Stack's gap (the hero's `pb` gives the same from md). The
          Stack's own gap stays `md`: it is also the back row's. */}
      <ArtaroundTabs
        className="below-md:mt-6"
        defaultValue={openOnInfo ? t('info') : undefined}
        tabs={[
          {
            value: t('contents'),
            icon: <Amphora size={16} />,
            panel: (
              // From md the tour deck keeps a phone-like width beside the
              // objects row: at full container width it would grow ~600px tall.
              // `xl` between the two carousels at every width: stacked on
              // phones, the objects row's heading needs a section's distance
              // from the deck's pager, not a card gap.
              <Grid gap="xl" align="flex-start">
                <GridCol span={{ base: 12, md: 5 }}>
                  {/* `tours` is the join over `tours.museum`. */}
                  <ToursCarousel
                    tours={tours}
                    seeAllHref={scopedSearchHref(lng, 'tours', 'at', museum.id) as Route}
                  />
                </GridCol>
                <GridCol span={{ base: 12, md: 7 }}>
                  <ObjectsCarousel
                    objects={museum.objects}
                    seeAllHref={scopedSearchHref(lng, 'objects', 'at', museum.id) as Route}
                  />
                </GridCol>
              </Grid>
            ),
          },
          {
            value: t('info'),
            icon: <BadgeInfo size={16} />,
            panel: <MuseumInfo museum={museum} editing={editing} />,
          },
        ]}
      />
    </Stack>
  )
}

/** The museum's services and its accessibility claim, under its name and city. */
async function MuseumServices(props: { museum: Museum; accessibleLabel: string }) {
  const { museum, accessibleLabel } = props
  // `SERVICE_META.label` is the English fallback, which every Italian page
  // would read. The same translated names as the navigation's services
  // (literal keys, extractable).
  const { t } = await getT('tour-navigation')
  const serviceLabel: Record<(typeof SERVICE_TYPES)[number], string> = {
    bathrooms: t('Toilets'),
    food: t('Food'),
    infoPoint: t('Info point'),
    shop: t('Shop'),
  }
  // Services live in the saved map scene graph (Pascal `museum:service` nodes),
  // not in a Payload field, so the page derives them from the map JSON.
  const { services } = collectMuseumMarkers(mapNodes(museum.map))
  const facts: Pick<MarkerMeta, 'Icon' | 'color' | 'label'>[] = SERVICE_TYPES.filter((type) =>
    services.some((node) => node.service === type),
  ).map((type) => ({ ...SERVICE_META[type], label: serviceLabel[type] }))
  // Shown only when the museum declares itself accessible: a claim visitors
  // with access needs rely on, never decoration.
  if (museum.accessibility?.isAccessible)
    facts.push({ Icon: Accessibility, color: ACCESSIBILITY_COLOR, label: accessibleLabel })
  if (facts.length === 0) return null

  // Visible labels, not icons with a hover tooltip: a phone has no hover.
  return (
    <FactList label={t('Services')}>
      {facts.map(({ Icon, color, label }) => (
        <Fact key={label} icon={<Icon size={16} aria-hidden />} color={color}>
          {label}
        </Fact>
      ))}
    </FactList>
  )
}
