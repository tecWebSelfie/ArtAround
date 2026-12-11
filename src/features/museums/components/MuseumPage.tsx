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
import { DetailCover } from '@/components/mantine/DetailCover'
import { ObjectsCarousel } from '@/features/navigator/components/ObjectsCarousel'
import { ToursCarousel } from '@/features/navigator/components/ToursCarousel'
import { scopedSearchHref } from '@/features/search/lib/search-url'
import type { ReactNode } from 'react'
import { getT } from '@/i18n.server'
import { filterPopulated } from '@/lib/is-populated'
import { collectMuseumMarkers, mapNodes } from '@/features/map-editor/museum-plugin/markers-in-map'
import { SERVICE_META } from '@/features/map-editor/museum-plugin/markers'
import { SERVICE_TYPES } from '@/features/map-editor/museum-plugin/service-node'
import { Museum, type MuseumThumbnail, type Tour } from '@/payload-types'
import { ACCESSIBILITY_COLOR } from '@/theme'
import {
  Avatar,
  AvatarGroup,
  Grid,
  GridCol,
  Group,
  Stack,
  Text,
  ThemeIcon,
  Title,
  Tooltip,
  TooltipGroup,
} from '@mantine/core'
import { Accessibility, Amphora, BadgeInfo, Compass, MapPin } from 'lucide-react'
import type { Route } from 'next'
import { MuseumEditActions, MuseumInfo } from './MuseumPageParts'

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
          <Stack>
            <Stack gap={4}>
              {/* The title row of the tour page: the name, and Share at its
                  trailing edge (a link or code to the museum page; its
                  curators and director also get the printable code, an
                  entrance poster that opens the app in this museum). */}
              <Group justify="space-between" align="flex-start" wrap="nowrap" gap="sm">
                <Title order={1} size="h2" textWrap="balance">
                  {museum.name}
                </Title>
                <ShareButton
                  kind="museum"
                  id={museum.id}
                  title={museum.name}
                  printMuseumId={editing?.canManageMap ? museum.id : null}
                />
              </Group>
              {museum.location?.city && (
                <Group gap={4} c="dimmed" fz="sm">
                  <MapPin size={14} aria-hidden />
                  {museum.location.city}
                </Group>
              )}
            </Stack>
            <MuseumBadges museum={museum} accessibleLabel={t('Accessible')} />
            {navigationHref && (
              // Primary color (museum blue by default) + compass: moving inside the museum (DESIGN.md →
              // Buttons). The tour gradient is kept for what starts a tour.
              <LinkButton
                href={navigationHref}
                color="museum.8"
                autoContrast
                leftSection={<Compass size={18} aria-hidden />}
                w={{ base: '100%', sm: 'auto' }}
              >
                {t('Explore the map')}
              </LinkButton>
            )}
            {editing && <MuseumEditActions museumId={museum.id} editing={editing} />}
            <Text>{museum.shortDescription}</Text>
            {translationNotice}
          </Stack>
        </GridCol>
      </Grid>
      {/* Below md the tabs start a tier of their own: an extra `md` over the
          page Stack's gap (the hero's `pb` gives the same from md). The
          Stack's own gap stays `md`: it is also the back row's. */}
      <ArtaroundTabs
        className="below-md:mt-(--mantine-spacing-md)"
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

async function MuseumBadges(props: { museum: Museum; accessibleLabel: string }) {
  const { museum, accessibleLabel } = props
  // `SERVICE_META.label` is the English fallback: the badges' tooltips and
  // names read "Toilets" and "Info point" on every Italian page. The same
  // translated names as the navigation's services (literal keys, extractable).
  const { t } = await getT('tour-navigation')
  const serviceLabel: Record<(typeof SERVICE_TYPES)[number], string> = {
    bathrooms: t('Toilets'),
    food: t('Food'),
    infoPoint: t('Info point'),
    shop: t('Shop'),
  }
  // Services live in the saved map scene graph (Pascal `museum:service` nodes),
  // not in a Payload field, so the page derives its badges from the map JSON.
  const { services } = collectMuseumMarkers(mapNodes(museum.map))
  const available = SERVICE_TYPES.filter((type) => services.some((node) => node.service === type))

  return (
    <Group justify="space-between">
      {/*services badges*/}
      <TooltipGroup>
        <AvatarGroup>
          {available.map((type) => {
            const { Icon, color } = SERVICE_META[type]
            const label = serviceLabel[type]
            return (
              <Tooltip key={type} label={label} withArrow>
                <Avatar color={color} radius="xl" role="img" aria-label={label}>
                  <Icon size={16} aria-hidden />
                </Avatar>
              </Tooltip>
            )
          })}
        </AvatarGroup>
        {/* Shown only when the museum declares itself accessible: the badge is
            a claim visitors with access needs rely on, never decoration. */}
        {museum.accessibility?.isAccessible && (
          <Tooltip label={accessibleLabel} withArrow>
            <ThemeIcon
              radius="xl"
              size="lg"
              variant="filled"
              color={ACCESSIBILITY_COLOR}
              autoContrast
              role="img"
              aria-label={accessibleLabel}
            >
              <Accessibility size={16} aria-hidden />
            </ThemeIcon>
          </Tooltip>
        )}
      </TooltipGroup>
    </Group>
  )
}
