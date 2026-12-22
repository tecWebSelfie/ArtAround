/**
 * Server-rendered start page of a tour (start alone, lead a group, join with a
 * code), shown before the persistent map session starts. Rendered by
 * `museum/[id]/navigation/tour/[tourId]/page.tsx` (feature: Tour navigation).
 */
import type { Route } from 'next'
import { BackButton } from '@/features/shell/components/BackButton'
import { getT } from '@/i18n.server'
import { Tour } from '@/payload-types'
import { JoinGroupForm } from '@/features/group-tours/components/JoinGroupForm'
import { StartGroupButton } from '@/features/group-tours/components/StartGroupButton'
import { Divider, Image, Title } from '@mantine/core'
import { Clock, MapPin, Pencil, Play } from 'lucide-react'
import { summarizeTour } from '@/features/tours/lib/tour-summary'
import { formatUnit } from '@/lib/duration'
import { pictureSrc } from '@/lib/picture'
import { KIND_FALLBACK } from '@/components/mantine/kind-fallback'
import { LinkButton } from '@/components/mantine/LinkButton'
import { tourCopyPath, tourFirstStopPath } from '@/features/tour-navigation/lib/tour-navigation'
import { ProgressLink } from '@/components/mantine/ProgressLink'
import classes from './NavigationStartPage.module.css'

/**
 * Server-rendered introduction shown before the persistent map session
 * starts: start alone, lead a group, or join one with its code. Chosen in
 * live mode (DESIGN.md → Components → Tour start page): title and cover
 * centred in the space above a bottom dock, under the thumb — Start Tour as
 * a tinted panel framed by the tour gradient, with its stops/minutes under
 * the title and a matching "Lead the group" tile beside it. "Edit" on the
 * cover's rim opens the visitor's own copy of the tour, never the original.
 */
export default async function NavigationPage({ tour, lng }: { tour: Tour; lng: string }) {
  const { t } = await getT('tour-navigation')
  const { t: tc } = await getT('tours-carousel')
  const { t: tg } = await getT('group')
  const { t: te } = await getT('editing')
  const summary = summarizeTour(tour)
  // A step-free tour opens on the wheelchair route (`tourFirstStopPath`).
  const startHref = tourFirstStopPath(lng, tour)
  const tourThumbnail = typeof tour.thumbnail === 'object' ? tour.thumbnail : null
  const cover = tourThumbnail?.url ? (
    <Image
      fit="cover"
      h="100%"
      w="100%"
      className="rounded-full"
      src={pictureSrc(tourThumbnail, 'cover') ?? undefined}
      alt={tourThumbnail.alt ?? ''}
    />
  ) : (
    // No cover yet: the shared "image unavailable" placeholder (`KIND_FALLBACK`,
    // as on marketplace cards and the tour deck).
    <div
      className="flex h-full w-full items-center justify-center rounded-full"
      style={KIND_FALLBACK.tour.style}
      aria-hidden
    >
      <KIND_FALLBACK.tour.Icon size="35%" strokeWidth={1.5} />
    </div>
  )
  return (
    <main className={classes.root}>
      {/* Up a level: back where the visitor came from, else the tour's page
          (a start link shared or scanned has no in-app history). */}
      <BackButton withLanguage href={`/${lng}/tour/${tour.id}` as Route} />
      <div className={classes.identity}>
        <Title order={1} size="h2" className="text-center text-balance">
          {tour.title}
        </Title>
        <div className={classes.cover}>
          {cover}
          {/* A visit copy, never this tour (`tourCopyPath`). Quiet Mantine
              `default` variant: it must not compete with Start Tour. The
              accessible name says it's a copy and contains the visible
              label (WCAG 2.5.3). */}
          <LinkButton
            href={tourCopyPath(lng, tour.id, { visit: true })}
            size="compact-sm"
            variant="default"
            radius="xl"
            leftSection={<Pencil size={14} aria-hidden />}
            aria-label={te('Edit your copy')}
            className={classes.coverEdit}
          >
            {te('Edit')}
          </LinkButton>
        </div>
      </div>
      <div className={classes.controls}>
        <div className={classes.ctas}>
          {/* `Link`, not a plain anchor: this stays a client-side transition
              into the museum's persistent map shell (TourNavigationShell),
              not a full reload that would tear it down and refetch it. */}
          <ProgressLink href={startHref} className={classes.start}>
            <span className={classes.startIcon} aria-hidden>
              <Play size={16} fill="currentColor" />
            </span>
            <span className={classes.startText}>
              <span className={classes.startTitle}>{t('Start Tour')}</span>
              <span className={classes.facts}>
                <span>
                  <MapPin size={14} aria-hidden />
                  {tc('{{count}} stops', { count: summary.stops })}
                </span>
                {summary.visitMinutes != null && (
                  <span>
                    <Clock size={14} aria-hidden />
                    {formatUnit(summary.visitMinutes, 'minute', lng)}
                  </span>
                )}
              </span>
            </span>
          </ProgressLink>
          {/* "Lead the group": next to the compact Start Tour panel, naming
              the action alone ("Start with a group") didn't say the visitor
              becomes its host; the modal already says so ("You lead the
              group…"), just not until it's open. */}
          <StartGroupButton
            tourId={tour.id}
            label={tg('Lead the group')}
            classNames={{
              inner: classes.groupInner,
              section: classes.groupSection,
              label: classes.groupLabel,
            }}
          />
        </div>
        <Divider label={t('or')} />
        <JoinGroupForm />
      </div>
    </main>
  )
}
