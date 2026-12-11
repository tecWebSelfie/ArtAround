import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { asViewer } from '@/lib/session'
import { tourMuseumId } from '@/lib/tour-navigation'
import { getNavigationTour } from '../../data'
import { TranslationPending } from '@/components/TranslationPending'
import { normalizeLocale, requestTourTranslations } from '@/lib/localized'
import config from '@/payload.config'
import { getPayload } from 'payload'
import { getTourStartAccess } from '@/lib/tour-start-access'

/**
 * The tab names the tour, in the visitor's language as the start page shows
 * it. A tour the visitor can't read keeps the museum's title: the layout
 * below answers it with its 404.
 */
export async function generateMetadata({
  params,
}: LayoutProps<'/[lng]/museum/[id]/navigation/tour/[tourId]'>): Promise<Metadata> {
  const { lng, tourId } = await params
  const payload = await getPayload({ config })
  const tour = await payload
    .findByID({
      collection: 'tours',
      id: tourId,
      depth: 0,
      locale: normalizeLocale(lng) ?? 'en',
      select: { title: true },
      ...(await asViewer()),
    })
    .catch(() => null)
  return tour?.title ? { title: tour.title } : {}
}

/**
 * Guards the tour branch of the museum navigation: the tour must exist and
 * belong to the museum in the URL (the shell above only knows this museum's
 * tours). Old `/[lng]/tour/[id]/navigation/...` links reach here through the
 * permanent redirect in `tour/[id]/navigation/[[...rest]]/route.ts`, which
 * always picks the tour's own museum.
 */
export default async function TourBranchLayout({
  params,
  children,
}: LayoutProps<'/[lng]/museum/[id]/navigation/tour/[tourId]'>) {
  const { lng, id, tourId } = await params
  const tour = await getNavigationTour(tourId, lng).catch(() => null)
  if (!tour || tourMuseumId(tour) !== id) notFound()
  // Nothing to visit (every stop is unavailable): the tour page explains it and
  // offers no start, so a stale link, bookmark, QR code or group host's link to
  // any page of this branch (start, steps, their modals) lands there.
  if (tour.contents.length === 0) redirect(`/${lng}/tour/${tourId}`)
  // Locked paid stops: guard direct links and every nested navigation URL,
  // not only the visible start actions.
  const payload = await getPayload({ config })
  const access = await getTourStartAccess(payload, tourId, tour.contents)
  if (!access.canStart) redirect(`/${lng}/tour/${tour.id}`)
  // The shell shows this tour's title, directions and stop titles in the
  // visitor's language, falling back to English: queue what is missing and
  // refresh quietly until it arrives.
  const pending = await requestTourTranslations(payload, tour, normalizeLocale(lng) ?? 'en')
  return (
    <>
      {children}
      {pending && <TranslationPending silent />}
    </>
  )
}
