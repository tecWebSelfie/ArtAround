import type { Metadata } from 'next'
import { TourNavigationShell } from '@/features/tour-navigation/components/TourNavigationShell'
import {
  getMuseumNavigationTours,
  getNavigationCatalog,
  getNavigationMuseum,
} from '@/features/tour-navigation/lib/data'

/**
 * The museum's navigation: ONE persistent map shell for free navigation
 * (`/[lng]/museum/[id]/navigation`) and for each of its tours
 * (`…/navigation/tour/[tourId]/[stepId]`). Contents and objects open in the
 * `@modal` slots (this one for the free map, the tour's own below
 * `[stepId]`; the QR scanner has its own page, `/[lng]/scan`), so the map stays mounted while the URL
 * changes, including when the visitor starts a tour from the Spotlight.
 * A layout cannot read the `[tourId]` below it, so it hands the shell all of
 * the museum's tours and the shell picks the one in the URL.
 *
 * No Suspense boundary around the shell: one would flush the page with a 200
 * before the segments below run, and their `notFound()` (a step that is no
 * number, another museum's tour, a modal of a missing content) became a 404
 * page sent as 200, a soft 404 (N53). The route is dynamic (it reads the
 * session), so the shell's `useSearchParams` needs no boundary either.
 */
/** The tab names the museum (its tours' branch names the tour instead). Same cached read as the layout. */
export async function generateMetadata({
  params,
}: LayoutProps<'/[lng]/museum/[id]/navigation'>): Promise<Metadata> {
  const { lng, id } = await params
  const museum = await getNavigationMuseum(id, lng)
  return { title: museum.name }
}

export default async function MuseumNavigationLayout({
  params,
  children,
  modal,
}: LayoutProps<'/[lng]/museum/[id]/navigation'>) {
  const { lng, id } = await params
  const museum = await getNavigationMuseum(id, lng)
  const [catalog, { tours, summaries }] = await Promise.all([
    getNavigationCatalog(museum, lng),
    getMuseumNavigationTours(museum, lng),
  ])
  return (
    <TourNavigationShell museum={museum} catalog={catalog} tours={tours} summaries={summaries}>
      {children}
      {modal}
    </TourNavigationShell>
  )
}
