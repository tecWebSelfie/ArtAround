import type { Metadata } from 'next'
import { getPayload } from 'payload'
import config from '@/payload.config'
import { TranslationPending } from '@/features/translation/components/TranslationPending'
import { normalizeLocale, requestTranslations } from '@/features/translation/lib/localized'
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
  // The map, the Spotlight and the directions name the museum and its works in
  // the visitor's language, but translations are made on demand: without
  // asking, Payload falls back to English for good. Queue what is missing and
  // refresh quietly until it arrives (a tour's own texts are asked for by its
  // branch layout). Capped like the museum page: a large catalog must not
  // queue hundreds at once; the rest are translated when opened. The
  // museum's request starts with the reads; the works' waits for the catalog.
  const locale = normalizeLocale(lng) ?? 'en'
  const payload = getPayload({ config })
  const catalogRead = getNavigationCatalog(museum, lng)
  const [catalog, { tours, summaries }, ...pending] = await Promise.all([
    catalogRead,
    getMuseumNavigationTours(museum, lng),
    payload.then((client) =>
      requestTranslations(client, 'museums', [museum.id], locale, { urgent: true }),
    ),
    Promise.all([payload, catalogRead]).then(([client, works]) =>
      requestTranslations(
        client,
        'objects',
        works.slice(0, 40).map((object) => object.id),
        locale,
      ),
    ),
  ])
  return (
    <TourNavigationShell museum={museum} catalog={catalog} tours={tours} summaries={summaries}>
      {children}
      {modal}
      {pending.some(Boolean) && <TranslationPending silent />}
    </TourNavigationShell>
  )
}
