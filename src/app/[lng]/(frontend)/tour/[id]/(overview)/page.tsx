import { PICTURE_SELECT, pictureSrc } from '@/lib/picture'
import { shareMetadata } from '@/lib/share-metadata'
import type { ToursThumbnail } from '@/payload-types'
import { filterPopulated, isPopulated } from '@/lib/is-populated'
import { normalizeLocale, requestTourTranslations } from '@/features/translation/lib/localized'
import { TranslationPending } from '@/features/translation/components/TranslationPending'
import { isLocked, lockedTotal } from '@/features/checkout/lib/price'
import { museumAffordances } from '@/features/qr/lib/qr-museum'
import { asViewer, can, getSession } from '@/features/auth/lib/session'
import { withStopObjects } from '@/features/tour-navigation/lib/stop-objects'
import { withVisitableStops } from '@/features/tours/lib/tour-summary'
import TourPage from '@/features/tours/components/TourPage'
import type { Metadata } from 'next'
import { cache } from 'react'
import { notFound } from 'next/navigation'
import { NotFound } from 'payload'

/**
 * The tab names the tour (`%s · Artaround`, frontend layout), from the page's
 * own read; a shared link previews with its description and cover.
 */
export async function generateMetadata({
  params,
}: PageProps<'/[lng]/tour/[id]'>): Promise<Metadata> {
  const { lng, id } = await params
  const tour = await readTour(id, lng).catch(() => null)
  if (!tour) return {}
  const cover = isPopulated<ToursThumbnail>(tour.thumbnail) ? tour.thumbnail : null
  return shareMetadata({
    title: tour.title,
    description: tour.description,
    image: pictureSrc(cover, 'cover'),
  })
}

/**
 * The tour as the page shows it, read once per request (React `cache`): the
 * page and its metadata share it. Read as the visitor, so locked (paid, not
 * owned) contents come back without `body`.
 *
 * Depth 2 reaches each stop's own images; the works a stop talks about come
 * from a join Payload leaves as ids on nested documents, so `withStopObjects`
 * reads them right after the tour (their thumbnails stand in for stops
 * without an image). `populate` keeps every level to the fields the page
 * shows (no museum maps, object models or user records).
 */
const readTour = cache(async (id: string, lng: string) => {
  const [{ payload }, viewer] = await Promise.all([getSession(), asViewer()])
  const locale = normalizeLocale(lng) ?? 'en'
  return payload
    .findByID({
      collection: 'tours',
      id,
      depth: 2,
      locale,
      populate: {
        contents: {
          title: true,
          difficulty: true,
          durationSeconds: true,
          price: true,
          // Withheld by field access when locked: `isLocked` reads its absence.
          body: true,
          images: true,
          objects: true,
        },
        contentImages: PICTURE_SELECT,
        museums: { name: true, location: true },
        users: { name: true },
        // Every picture with its URLs (src/lib/picture.ts).
        toursThumbnails: PICTURE_SELECT,
        // Only counted ("Ends with a quiz"). The select keeps prompts and answers
        // out of the client payload: TourPage is a client component.
        quizQuestions: { createdAt: true },
      },
      ...viewer,
    })
    .then((tour) => withStopObjects(payload, tour, locale, viewer))
})

/**
 * Tour details. The page derives the tour price and the locked list from the
 * visitor's read (`readTour`), and asks Payload whether the visitor may edit
 * the tour.
 */
export default async function Tour({ params }: PageProps<'/[lng]/tour/[id]'>) {
  const { lng, id } = await params
  const { user, payload } = await getSession()
  // The permissions and the museum affordances only need the id: they are
  // read together with the tour, not after it.
  const [tour, canEdit, canDelete, { printMuseumId, offer }] = await Promise.all([
    // A missing, malformed or unreadable (someone else's private) tour makes
    // Payload throw its own `NotFound`, which Next would render as a 500: map
    // it to the route's 404. Other errors keep propagating.
    readTour(id, lng).catch((error: unknown) => {
      if (error instanceof NotFound) notFound()
      throw error
    }),
    can('tours', id, 'update'),
    can('tours', id, 'delete'),
    museumAffordances('tour', id),
  ])
  // Visitors only see (and pay for) the stops they can visit.
  const visible = withVisitableStops(tour)
  const contents = filterPopulated(visible.contents)
  // The read above falls back to English for whatever is not translated yet:
  // queue the tour and its stops, and let the page refresh until they arrive.
  const pending = await requestTourTranslations(payload, tour, normalizeLocale(lng) ?? 'en')

  return (
    <TourPage
      tour={visible}
      translationNotice={pending && <TranslationPending />}
      price={lockedTotal(contents)}
      lockedContentIds={contents.filter(isLocked).map((content) => content.id)}
      isSignedIn={Boolean(user)}
      canEdit={canEdit}
      canDelete={canDelete}
      printMuseumId={printMuseumId}
      museumOffer={offer}
    />
  )
}
