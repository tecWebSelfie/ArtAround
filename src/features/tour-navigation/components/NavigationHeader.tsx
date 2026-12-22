'use client'

import type { Tour } from '@/payload-types'
import { ActionIcon, AppShellHeader, Group, Stack, Text, Title } from '@mantine/core'
import { formatUnit } from '@/lib/duration'
import type { MuseumRooms } from '@/features/museums/lib/museum-rooms'
import { stopPlace } from '@/features/tour-navigation/lib/stop-place'
import { useFloorLabel } from '@/features/tour-navigation/hooks/use-floor-label'
import { readingMinutes } from '@/features/tours/lib/tour-summary'
import { tourHasQuiz as hasQuiz } from '@/features/tour-navigation/lib/tour-navigation'
import { GroupBadge } from '@/features/group-tours/components/GroupBadge'
import { X } from 'lucide-react'
import type { Route } from 'next'
import { ProgressLink } from '@/components/mantine/ProgressLink'
import { useUpNavigation } from '@/features/shell/hooks/use-up-navigation'
import { tourStartPath } from '@/features/tour-navigation/lib/tour-routes'
import { useParams } from 'next/navigation'
import { useMemo, type Ref } from 'react'
import { useTranslation } from 'react-i18next'
import { LogisticNotes } from './LogisticNotes'
import i18nConfig from '@/../i18n.config'
import { LanguageSwitcher } from '@/features/shell/components/LanguageSwitcher'
import { TourProgress } from './TourProgress'
import classes from './navigation-desktop.module.css'

/** The header card's first row: the title, then the map's commands. */
const TITLE_ROW =
  'grid grid-cols-[minmax(0,1fr)_auto] items-center gap-(--mantine-spacing-xs) from-md:grid-cols-[1fr_minmax(0,auto)_1fr]'

/**
 * The navigation's header. In a tour: its title (with the group badge), where
 * the visitor is in it, the way out, the progress and the author's notes for
 * the stop ahead. In free navigation: the museum's name.
 */
export function NavigationHeader({
  ref,
  tour,
  step,
  museumName,
  stopObjectId,
  rooms,
  entranceLabel,
  notes,
}: {
  ref: Ref<HTMLElement>
  tour: Tour | null
  step: number
  museumName: string
  /** The work of the stop ahead, for its room. */
  stopObjectId: string | null | undefined
  rooms: MuseumRooms
  /** The entrance the route starts from, while there is no confirmed position. */
  entranceLabel: string | undefined
  notes: string[]
}) {
  const { t } = useTranslation('tour-navigation')
  const { lng, id: museumId } = useParams<{ lng: string; id: string }>()
  const position = useTourPosition(tour, step, rooms, stopObjectId)
  // The X leaves the map for the page the visit was opened from (the tour's
  // start page or page, the museum, a search…), skipping the map's own
  // history entries; with none (a QR code, a shared link) it opens the
  // visit's home, the tour's start page or the museum's page
  // (`useUpNavigation`).
  const leaveHref = tour
    ? tourStartPath(lng, museumId, tour.id)
    : (`/${lng}/museum/${museumId}` as Route)
  const leave = useUpNavigation(leaveHref)
  return (
    // A named region, not a second page banner beside a dialog title: a
    // `group` is no landmark and left the bar outside every one (axe:
    // region). Implicit, from a named <section>: ARIA allows no explicit
    // `region` role on AppShellHeader's <header> (axe: aria-allowed-role).
    <section aria-label={t('Museum navigation')}>
      <AppShellHeader ref={ref} className={classes.header}>
        {/* The bar itself is transparent: only this card floats over the map
          (navigation-desktop.module.css). */}
        <div className={classes.card}>
          {tour ? (
            // A phone held sideways has no height to spare: title, progress
            // and commands share one row there (the title row is `contents`),
            // the notes under them.
            <div className="flex flex-col gap-(--mantine-spacing-xs) phone-landscape:grid phone-landscape:grid-cols-[auto_minmax(0,1fr)_auto] phone-landscape:items-center">
              {/* In a group, the pill beside the title opens the group panel
            (GroupBadge). The trailing X leaves the tour (see `leave`): the
            visit can be resumed from the same URL, so leaving needs no
            confirm. */}
              {/* From md three columns, the outer two equal: the title stays
            centred on the screen whatever the X's size. On a phone the title
            leads the row instead, with all the width the commands leave it. */}
              <div className={`${TITLE_ROW} phone-landscape:contents`}>
                <span aria-hidden className="hidden from-md:block" />
                <Stack
                  gap={0}
                  className="min-w-0 items-start from-md:items-center phone-landscape:max-w-[14rem]"
                >
                  <Group gap="xs" wrap="nowrap" maw="100%">
                    <Title size="h5" lineClamp={1}>
                      {tour.title}
                    </Title>
                    <GroupBadge />
                  </Group>
                  {/* One line: a long room name or locale never wraps the
                  header taller (the stepper repeats the stop number). */}
                  <Text size="xs" c="dimmed" truncate="end" maw="100%">
                    {position}
                  </Text>
                </Stack>
                {/* The map's global commands, top right like a dashboard's: the
                language (the site header, which carries it elsewhere, is
                hidden over the map) and leaving the tour. */}
                <Group gap={6} wrap="nowrap" className="justify-self-end phone-landscape:order-1">
                  <LanguageSwitcher supportedLngs={i18nConfig.supportedLngs} />
                  <ActionIcon
                    component={ProgressLink}
                    href={leaveHref}
                    onClick={leave}
                    variant="subtle"
                    color="gray"
                    size="lg"
                    aria-label={t('Leave the tour')}
                  >
                    <X size={18} aria-hidden />
                  </ActionIcon>
                </Group>
              </div>
              {/* The bar and the stops are one row (TourProgress): the
                timeline's segments fill up to the visitor. */}
              <div className="min-w-0">
                <TourProgress
                  contents={tour.contents}
                  step={step}
                  entranceLabel={entranceLabel}
                  hasQuiz={hasQuiz(tour)}
                />
              </div>
              <div className="col-span-full empty:hidden phone-landscape:order-2">
                <LogisticNotes notes={notes} />
              </div>
            </div>
          ) : (
            // Free navigation: no progress to show, only where the visitor is.
            // Same three columns as a tour's header, the language and the X at
            // the end. The site header is hidden over the map, so this X is the
            // only way out (see `leave`).
            <div className={TITLE_ROW}>
              <span aria-hidden className="hidden from-md:block" />
              <Stack gap={0} className="min-w-0 items-start from-md:items-center">
                <Title size="h5" className="from-md:text-center">
                  {museumName}
                </Title>
                <Text size="xs" c="dimmed">
                  {t('Free visit')}
                </Text>
              </Stack>
              <Group gap={6} wrap="nowrap" className="justify-self-end">
                <LanguageSwitcher supportedLngs={i18nConfig.supportedLngs} />
                <ActionIcon
                  component={ProgressLink}
                  href={leaveHref}
                  onClick={leave}
                  variant="subtle"
                  color="gray"
                  size="lg"
                  aria-label={t('Leave the map')}
                >
                  <X size={18} aria-hidden />
                </ActionIcon>
              </Group>
            </div>
          )}
        </div>
      </AppShellHeader>
    </section>
  )
}

// "Stop 3 of 14 · Room 6 · First floor · 25 min left": where the visitor is
// in the tour, where the next work hangs (its floor only on a multi-floor
// map, `stopPlace`) and how long the rest takes (the remaining
// stops' lengths, the only duration the data carries). Parts the data
// can't support are left out.
function useTourPosition(
  tour: Tour | null,
  step: number,
  rooms: MuseumRooms,
  stopObjectId: string | null | undefined,
) {
  const { t } = useTranslation('tour-navigation')
  const { lng } = useParams<{ lng: string }>()
  const floorLabel = useFloorLabel()
  return useMemo(() => {
    if (!tour) return ''
    if (step >= tour.contents.length)
      return t('All {{count}} stops visited', { count: tour.contents.length })
    const { room, floor } = stopPlace(rooms, stopObjectId)
    const minutesLeft = readingMinutes(tour.contents.slice(step))
    return [
      t('Stop {{number}} of {{count}}', { number: step + 1, count: tour.contents.length }),
      room,
      floor ? floorLabel(floor) : null,
      minutesLeft
        ? t('{{duration}} of reading left', {
            duration: formatUnit(minutesLeft, 'minute', lng),
          })
        : null,
    ]
      .filter(Boolean)
      .join(' · ')
  }, [tour, step, rooms, stopObjectId, t, lng, floorLabel])
}
