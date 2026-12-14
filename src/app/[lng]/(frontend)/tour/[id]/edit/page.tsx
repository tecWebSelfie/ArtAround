import type { Route } from 'next'
import { BackButton } from '@/features/shell/components/BackButton'
import { minStopsFor } from '@/features/tour-navigation/lib/tour-stops'
import { asId } from '@/access/museumRoles'
import { TourForm } from '@/features/tours/components/TourForm'
import { coverImage } from '@/features/contents/lib/cover-image'
import { asViewer, can, getSession, requireUser } from '@/features/auth/lib/session'
import { Container } from '@mantine/core'
import { notFound, redirect } from 'next/navigation'
import { directionsByStop } from '@/features/tour-navigation/lib/tour-logistics'
import { tourCopyPath, tourEditPath } from '@/features/tour-navigation/lib/tour-routes'
import { getTourEditorData, getTourQuizDrafts } from '@/features/tours/lib/tour-editing'
import { getT } from '@/i18n.server'
import type { Metadata } from 'next'

// Names the browser tab, which read just "Artaround" (WCAG 2.4.2): a fixed
// title, so the metadata needs no read of its own.
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT('editing')
  return { title: t('Edit tour') }
}

/** Edit an own tour (author only); others customize a copy via `/tour/new?from=`. */
export default async function EditTourPage({ params }: PageProps<'/[lng]/tour/[id]/edit'>) {
  const { lng, id } = await params
  await requireUser(lng, tourEditPath(lng, id))
  const { payload } = await getSession()
  // Read as the visitor: a deleted tour, or someone else's private one, is a
  // 404 rather than a copy of nothing.
  const [tour, canEdit] = await Promise.all([
    payload.findByID({
      collection: 'tours',
      id,
      depth: 0,
      disableErrors: true,
      ...(await asViewer()),
    }),
    can('tours', id, 'update'),
  ])
  if (!tour) notFound()
  if (!canEdit) redirect(tourCopyPath(lng, id))
  const stopIds = tour.contents.map((content) =>
    typeof content === 'string' ? content : content.id,
  )
  // Stops no longer visitable stay in the editor, flagged (not dropped on save).
  const [{ museum, candidates }, thumbnail, { drafts, keptQuestions }] = await Promise.all([
    getTourEditorData(typeof tour.museum === 'string' ? tour.museum : tour.museum.id, stopIds),
    coverImage(payload, 'toursThumbnails', tour.thumbnail),
    getTourQuizDrafts(tour),
  ])

  // Up a level: back where the editor was opened from, else the tour.
  // Cancel leaves for the same place.
  const upHref = `/${lng}/tour/${tour.id}` as Route
  return (
    <Container component="main" size="md" py="md">
      <BackButton href={upHref} />
      <TourForm
        tourId={tour.id}
        museum={museum}
        candidates={candidates}
        thumbnail={thumbnail}
        cancelHref={upHref}
        // A visit copy reopened ("Edit" on its start page) edits like the
        // first time: same notice, same return to its start page.
        visitCopyOf={asId(tour.visitCopyOf)}
        // A planned visit or a visit copy may keep a single stop.
        minStops={minStopsFor(tour)}
        keptQuestions={keptQuestions}
        initial={{
          title: tour.title,
          description: tour.description ?? '',
          visibility: tour.visibility ?? 'public',
          logistics: tour.logistics ?? '',
          startEntrance: tour.startEntrance ?? '',
          directions: directionsByStop(tour),
          contents: stopIds,
          quiz: drafts,
        }}
      />
    </Container>
  )
}
