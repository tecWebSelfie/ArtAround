/**
 * Objects: server-only read of what surrounds a work (its contents, listed tours
 * and museum) as the visitor, for `ObjectDetailsModal`. Callers are the object
 * page and the museum/navigation object modal pages.
 */
import 'server-only'

import type { LinkRowContent, LinkRowTour } from '@/components/mantine/LinkRow'
import { isPopulated } from '@/lib/is-populated'
import { findListedTours, stoppingAt } from '@/features/tours/lib/listed-tours'
import { normalizeLocale } from '@/features/translation/lib/localized'
import { PICTURE_SELECT, type Picture } from '@/lib/picture'
import { asViewer, getSession } from '@/features/auth/lib/session'
import { withStopPictures } from '@/features/tour-navigation/lib/stop-objects'
import { withVisitableStops } from '@/features/tours/lib/tour-summary'
import type { Object as ArtObject } from '@/payload-types'

/** The museum a work is in, as its row shows it. */
type ObjectMuseum = {
  id: string
  name: string
  city?: string | null
  picture: Picture | null
}

export type ObjectRelated = {
  /** The contents about the work, in its own (curated) order. */
  contents: LinkRowContent[]
  /** Listed tours that stop at it, with their visitable stop count. */
  tours: (LinkRowTour & { stops: number })[]
  museum: ObjectMuseum | null
}

/**
 * What surrounds a work on its page and in its museum-page modal: the
 * contents about it, the tours that stop at it and the museum that holds it,
 * all as their rows (`LinkRow`) draw them. Read as the visitor in their
 * language, so private tours and contents stay hidden; the reads are
 * independent and run together. A museum that can't be read only hides its
 * row.
 */
export async function loadObjectRelated(
  object: Pick<ArtObject, 'id' | 'contents'>,
  lng: string,
): Promise<ObjectRelated> {
  const { payload } = await getSession()
  const viewer = await asViewer()
  const locale = normalizeLocale(lng) ?? 'en'
  const ids = (object.contents ?? []).map((content) =>
    typeof content === 'string' ? content : content.id,
  )

  const [contents, tours, museums] = await Promise.all([
    ids.length
      ? payload.find({
          collection: 'contents',
          where: { id: { in: ids } },
          select: { title: true, difficulty: true, durationSeconds: true, images: true },
          populate: { contentImages: PICTURE_SELECT },
          depth: 1,
          limit: ids.length,
          pagination: false,
          locale,
          ...viewer,
        })
      : null,
    ids.length
      ? findListedTours(payload, {
          where: stoppingAt(ids),
          select: { title: true, thumbnail: true, contents: true, visitableContents: true },
          populate: {
            toursThumbnails: PICTURE_SELECT,
            // Only the stops' ids matter: keep the populated docs tiny.
            contents: { title: true },
          },
          depth: 1,
          limit: 6,
          pagination: false,
          locale,
        }).then(({ docs }) => withStopPictures(payload, docs, locale, viewer))
      : [],
    // The museum: a join the localized read leaves as ids. Two levels, so its
    // thumbnails populate too (`Objects.museums` maxDepth is 2).
    payload
      .findByID({
        collection: 'objects',
        id: object.id,
        depth: 2,
        locale,
        select: { museums: true },
        populate: {
          museums: { name: true, thumbnails: true, location: true },
          museumThumbnails: PICTURE_SELECT,
        },
        ...viewer,
      })
      .then((doc) => doc.museums?.docs?.find(isPopulated) ?? null)
      .catch(() => null),
  ])

  // `id in` comes back in the database's order: put the contents back in the
  // object's own.
  const byId = new Map((contents?.docs ?? []).map((content) => [content.id, content]))
  const museumPicture = museums?.thumbnails?.find(isPopulated)
  return {
    contents: ids.flatMap((contentId) => byId.get(contentId) ?? []),
    tours: tours.map((tour) => ({
      id: tour.id,
      title: tour.title,
      thumbnail: tour.thumbnail,
      stopPicture: tour.stopPicture,
      // Visitable stops only, as every count of a tour.
      stops: withVisitableStops(tour).contents?.length ?? 0,
    })),
    museum: museums && {
      id: museums.id,
      name: museums.name,
      city: museums.location?.city,
      picture: museumPicture?.url ? museumPicture : null,
    },
  }
}
