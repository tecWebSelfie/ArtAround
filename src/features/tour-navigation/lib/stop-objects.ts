/**
 * Tours: server helpers that fill in the works behind contents/tour stops (name,
 * thumbnail) and the cover picture of tour rows, because Payload doesn't populate
 * a join's documents. Called by tour, user and object pages and by related-lists code.
 */

import type { Payload, TypedLocale } from 'payload'
import { isPopulated } from '@/lib/is-populated'
import { PICTURE_SELECT, type Picture } from '@/lib/picture'
import { stopPicture, withVisitableStops } from '@/features/tours/lib/tour-summary'
import type { asViewer } from '@/features/auth/lib/session'
import type { Content, Object as ArtObject, Tour } from '@/payload-types'

type Viewer = Awaited<ReturnType<typeof asViewer>> | { overrideAccess: true }

/**
 * Fills in the works contents talk about (name and thumbnail).
 *
 * `contents.objects` is a join, and Payload doesn't populate further into a
 * join's documents: on a tour's populated contents the join comes back as
 * bare ids, and on a content read directly its works come back without their
 * thumbnails, whatever the depth. Without this step `stopPicture` finds no
 * work photo and stops without their own image show the generic icon.
 *
 * One `find` for every work of the given contents; ids the reader can't see
 * stay as they were.
 */
export async function withContentObjects(
  payload: Payload,
  contents: Content[],
  locale: TypedLocale,
  viewer: Viewer,
): Promise<Content[]> {
  const objectId = (doc: string | { id: string }) => (typeof doc === 'string' ? doc : doc.id)
  const ids = [
    ...new Set(contents.flatMap((content) => (content.objects?.docs ?? []).map(objectId))),
  ]
  if (ids.length === 0) return contents

  const { docs } = await payload.find({
    collection: 'objects',
    where: { id: { in: ids } },
    select: { name: true, thumbnail: true },
    populate: { objectsThumbnails: PICTURE_SELECT },
    depth: 1,
    limit: ids.length,
    pagination: false,
    locale,
    ...viewer,
  })
  // Partial documents (the select above), typed as whole ones the way a
  // `populate` select is: readers only touch name and thumbnail.
  const byId = new Map(docs.map((doc) => [doc.id, doc as ArtObject]))

  return contents.map((content) =>
    content.objects?.docs
      ? {
          ...content,
          objects: {
            ...content.objects,
            docs: content.objects.docs.map((doc) => byId.get(objectId(doc)) ?? doc),
          },
        }
      : content,
  )
}

/** `withContentObjects` over a tour's populated stops, read as the visitor. */
export async function withStopObjects(
  payload: Payload,
  tour: Tour,
  locale: TypedLocale,
  viewer: Viewer,
): Promise<Tour> {
  const filled = await withContentObjects(
    payload,
    (tour.contents ?? []).filter(isPopulated),
    locale,
    viewer,
  )
  const byId = new Map(filled.map((content) => [content.id, content]))
  return {
    ...tour,
    contents: tour.contents?.map((content) =>
      isPopulated(content) ? (byId.get(content.id) ?? content) : content,
    ),
  }
}

/**
 * The picture a tour's row shows when the tour has no thumbnail of its own:
 * the first of its visitable stops that has one (the content's image, else
 * its work's photo), the same rule as the tour page's cover (`TourPage`).
 * Used by the rows that list tours (content page, object page). One read for
 * the stops of every such tour, as the visitor, so a private stop never lends
 * its picture; tours with a thumbnail need none. The tours need their
 * `contents` (ids or docs) and `visitableContents`.
 */
export async function withStopPictures<
  T extends Pick<Tour, 'id' | 'thumbnail' | 'contents' | 'visitableContents'>,
>(
  payload: Payload,
  tours: T[],
  locale: TypedLocale,
  viewer: Viewer,
): Promise<(T & { stopPicture: Picture | null })[]> {
  const idOf = (doc: string | { id: string }) => (typeof doc === 'string' ? doc : doc.id)
  const stopIds = new Map(
    tours
      .filter((tour) => !(isPopulated(tour.thumbnail) && tour.thumbnail.url))
      .map((tour) => [tour.id, (withVisitableStops(tour).contents ?? []).map(idOf)]),
  )
  const ids = [...new Set([...stopIds.values()].flat())]
  const stops = ids.length
    ? await payload
        .find({
          collection: 'contents',
          where: { id: { in: ids } },
          select: { images: true, objects: true },
          populate: { contentImages: PICTURE_SELECT },
          depth: 1,
          limit: ids.length,
          pagination: false,
          locale,
          ...viewer,
        })
        // The works come back from the join as ids: fill in their photos.
        .then(({ docs }) => withContentObjects(payload, docs as Content[], locale, viewer))
    : []
  const pictureOf = new Map(stops.map((stop) => [stop.id, stopPicture(stop)]))
  return tours.map((tour) => ({
    ...tour,
    stopPicture:
      stopIds
        .get(tour.id)
        ?.map((stopId) => pictureOf.get(stopId))
        .find(Boolean) ?? null,
  }))
}
