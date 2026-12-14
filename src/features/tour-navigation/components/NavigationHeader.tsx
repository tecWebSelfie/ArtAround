'use client'

import type { Tour } from '@/payload-types'
import { ActionIcon, AppShellHeader, Group, Progress, Stack, Text, Title } from '@mantine/core'
import { formatUnit } from '@/lib/duration'
import { roomAt, type MuseumRooms } from '@/features/museums/lib/museum-rooms'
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
  // visit's home, the tour's start page (resume, lead or join a group, Back
  // up to the tour's page), or the museum's page in a free visit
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
      {/* Top padding (and the notch's inset): the title no longer touches the
        screen's edge, which made the bar read cramped. */}
      <AppShellHeader
        ref={ref}
        // Tailwind, not Mantine's px/pb props (inline styles): from md the
        // desktop stylesheet replaces this padding.
        className={`rounded-b-xl px-(--mantine-spacing-xs) pb-(--mantine-spacing-xs) pt-[max(var(--mantine-spacing-xs),env(safe-area-inset-top))] ${classes.header}`}
      >
        {/* Below md the bar is the card; from md the bar turns transparent and
          only this card floats over the map, sized to its content
          (navigation-desktop.module.css). */}
        <div className={classes.card}>
          {tour ? (
            <Stack gap="xs">
              {/* In a group, the pill beside the title opens the group panel
            (GroupBadge). The trailing X leaves the tour (see `leave`): the
            visit can be resumed from the same URL, so leaving needs no
            confirm. */}
              {/* Three columns, the outer two equal: the title stays centred on
            the screen whatever the X's size. */}
              <div className="grid grid-cols-[1fr_minmax(0,auto)_1fr] items-center gap-(--mantine-spacing-xs)">
                {/* Left column empty: the floating site logo sits there. */}
                <span aria-hidden />
                <Stack gap={0} align="center" className="min-w-0">
                  <Group justify="center" gap="xs" wrap="nowrap">
                    <Title size="h5" ta="center" lineClamp={1}>
                      {tour.title}
                    </Title>
                    <GroupBadge />
                  </Group>
                  {/* One line: a long room name or locale never wraps the
                  header taller (the stepper repeats the stop number). */}
                  <Text size="xs" c="dimmed" ta="center" truncate="end" maw="100%">
                    {position}
                  </Text>
                </Stack>
                {/* The map's global commands, top right like a dashboard's: the
                language (the site header, which carries it elsewhere, is
                hidden over the map) and leaving the tour. */}
                <Group gap={6} wrap="nowrap" className="justify-self-end">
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
              {/* The bar and the stops are one thing (where the tour stands), so
              they sit close together, apart from the title above: two
              groups instead of four rows at the same distance. */}
              <Stack gap={4}>
                <Progress
                  aria-label={t('Tour progress')}
                  size="xs"
                  value={tour.contents.length ? (step / tour.contents.length) * 100 : 100}
                />
                <TourProgress
                  contents={tour.contents}
                  step={step}
                  entranceLabel={entranceLabel}
                  hasQuiz={hasQuiz(tour)}
                />
              </Stack>
              <LogisticNotes notes={notes} />
            </Stack>
          ) : (
            // Free navigation: no progress to show, only where the visitor is.
            // Same three columns as a tour's header, the language and the X at
            // the end. The site header is hidden over the map, so this X is the
            // only way out (see `leave`).
            <div className="grid grid-cols-[1fr_minmax(0,auto)_1fr] items-center gap-(--mantine-spacing-xs) pt-(--mantine-spacing-xs)">
              <span aria-hidden />
              <Stack gap={0} align="center" className="min-w-0">
                <Title size="h5" ta="center">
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

// "Stop 3 of 14 · Room 6 · 25 min left": where the visitor is in the tour,
// where the next work hangs and how long the rest takes (the remaining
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
  return useMemo(() => {
    if (!tour) return ''
    if (step >= tour.contents.length)
      return t('All {{count}} stops visited', { count: tour.contents.length })
    const point = rooms.objects.find(({ objectId }) => objectId === stopObjectId)?.point
    const room = point ? roomAt(rooms.rooms, point)?.name : null
    const minutesLeft = readingMinutes(tour.contents.slice(step))
    return [
      t('Stop {{number}} of {{count}}', { number: step + 1, count: tour.contents.length }),
      room,
      minutesLeft
        ? t('{{duration}} of reading left', {
            duration: formatUnit(minutesLeft, 'minute', lng),
          })
        : null,
    ]
      .filter(Boolean)
      .join(' · ')
  }, [tour, step, rooms, stopObjectId, t, lng])
}
