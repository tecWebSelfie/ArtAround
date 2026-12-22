import type { Route } from 'next'
import { BackButton } from '@/features/shell/components/BackButton'
import { TourForm } from '@/features/tours/components/TourForm'
import { getT } from '@/i18n.server'
import { coverImage } from '@/features/contents/lib/cover-image'
import { lockedMuseumId } from '@/features/museums/lib/museum-mode'
import { asViewer, getSession, requireUser } from '@/features/auth/lib/session'
import {
  tourCopyPath,
  tourEditPath,
  VISIT_COPY_PARAM,
} from '@/features/tour-navigation/lib/tour-routes'
import { Container, Stack, Title } from '@mantine/core'
import { redirect } from 'next/navigation'
import { extractID } from 'payload/shared'
import { copiedDirections } from '@/features/tours/lib/tour-copy'
import { existingVisitCopy, getNewTourEditorData } from '@/features/tours/lib/tour-editing'
import { NewTourMuseumPicker } from './NewTourMuseumPicker'
import type { Metadata } from 'next'

// Names the browser tab, which read just "Artaround" (WCAG 2.4.2): a fixed
// title, so the metadata needs no read of its own.
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT('editing')
  return { title: t('New tour') }
}

/**
 * Create a tour (any signed-in user). Entry points:
 * - `?museum=<id>` from a museum page ("Add tour");
 * - `?from=<tourId>` to customize someone else's tour: a new tour owned by
 *   the visitor, prefilled with the original's stops so locked (paid) ones
 *   can be replaced — the purchase modal's second option;
 * - `?from=<tourId>&visit=1` from the tour's start page ("Edit" on the
 *   cover): the visitor's own copy (`tours.visitCopyOf`), or their existing
 *   one reopened (`existingVisitCopy`).
 */
export default async function NewTourPage({ params, searchParams }: PageProps<'/[lng]/tour/new'>) {
  const { lng } = await params
  const query = await searchParams
  const from = typeof query.from === 'string' ? query.from : null
  const museumParam = typeof query.museum === 'string' ? query.museum : null
  const forVisit = query[VISIT_COPY_PARAM] === '1'
  // Back here after signing in, with the same intent (a visit copy included).
  const returnTo = from
    ? tourCopyPath(lng, from, { visit: forVisit })
    : `/${lng}/tour/new?museum=${museumParam ?? ''}`
  await requireUser(lng, returnTo)

  const { payload } = await getSession()
  const source = from
    ? await payload
        .findByID({ collection: 'tours', id: from, depth: 0, ...(await asViewer()) })
        .catch(() => null)
    : null
  const visitSource = forVisit ? source : null
  if (visitSource) {
    const copyId = await existingVisitCopy(visitSource)
    if (copyId) redirect(tourEditPath(lng, copyId))
  }
  // Museum mode: with no museum in the URL, a new tour is for the locked museum.
  const museumId = source ? extractID(source.museum) : (museumParam ?? (await lockedMuseumId()))

  if (!museumId) {
    // No museum in the URL and none locked (global mode, e.g. the profile's
    // "Create a tour"): the page itself asks which museum the tour runs in,
    // instead of sending the author away to find an "Add tour" button.
    const { t } = await getT('editing')
    return (
      <Container component="main" size="md" py="md">
        <BackButton withLanguage href={`/${lng}/navigator` as Route} />
        <Stack gap="md">
          {/* The same heading the form below carries: this is still the
              new-tour page, one question in. */}
          {/* The page's h1 (the form is the whole page), at the h2 size it had. */}
          <Title order={1} size="h2">
            {t('New tour')}
          </Title>
          <NewTourMuseumPicker />
        </Stack>
      </Container>
    )
  }

  const sourceStops = (source?.contents ?? []).map((content) =>
    typeof content === 'string' ? content : content.id,
  )
  // A copy starts with the stops its visitor can keep and visit only, with no
  // notice about the others (`getNewTourEditorData`), and with the original's
  // cover. If none (or too few) are left, the form asks for the missing stops
  // like for any new tour.
  const [{ museum, candidates, stops }, thumbnail] = await Promise.all([
    getNewTourEditorData(museumId, sourceStops),
    coverImage(payload, 'toursThumbnails', source?.thumbnail),
  ])
  // Up a level: back where the editor was opened from, else the tour it
  // copies or the museum it is for. Cancel leaves for the same place.
  const upHref = (source ? `/${lng}/tour/${source.id}` : `/${lng}/museum/${museumId}`) as Route
  return (
    <Container component="main" size="md" py="md">
      <BackButton href={upHref} />
      <TourForm
        museum={museum}
        candidates={candidates}
        thumbnail={thumbnail}
        cancelHref={upHref}
        // Only once the original was read: an unreadable `from` leaves a
        // blank form, which is a new tour, not a copy of anything.
        visitCopyOf={visitSource?.id ?? null}
        stepFreeStops={source?.wheelchairAccessible ? sourceStops : undefined}
        initial={
          source
            ? {
                title: source.title,
                description: source.description ?? '',
                // The copy visits the same building: its directions still apply.
                logistics: source.logistics ?? '',
                // …and starts from the same entrance.
                startEntrance: source.startEntrance ?? '',
                directions: copiedDirections(source, stops),
                contents: stops,
              }
            : undefined
        }
      />
    </Container>
  )
}
