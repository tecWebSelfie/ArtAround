/**
 * Tours: the "at a glance" figures (time, stops, reading minutes) and the visitable
 * stops of a tour. Single source for the tour page, tour cards/rails, navigator and
 * `api/rooms`, so no surface computes its own numbers.
 */

import { toMinutes } from '@/lib/duration'
import { filterPopulated, isPopulated } from '@/lib/is-populated'
import { pictureFocus, type Picture } from '@/lib/picture'
import type { Content, Tour } from '@/payload-types'

/**
 * The "tour at a glance" figures shared by the tour page and the museum's tour
 * carousel. Everything is derived from data the tour already carries (its
 * populated contents and the planner's optional estimates), so no surface has
 * to invent numbers: a figure that cannot be computed is simply `null`.
 */
export type TourSummary = {
  stops: number
  /** Sum of the stops' lengths (`durationSeconds`) in minutes; null when no stop has one. */
  readingMinutes: number | null
  /** The planner's visit estimate when present, else the reading time. */
  visitMinutes: number | null
  distanceMeters: number | null
  wheelchairAccessible: boolean
  quizQuestions: number
  /** The ratings average when at least one visitor rated the tour. */
  rating: { average: number; count: number } | null
}

/**
 * Minutes of reading in these stops (their `durationSeconds`, the only
 * duration the data carries), or null when none of them has a length. Shared
 * by the tour page's figure and the navigation header's "25 min of reading
 * left", so both count the same way.
 */
export function readingMinutes(stops: Tour['contents']): number | null {
  const timed = filterPopulated<Content>(stops).filter((content) => content.durationSeconds != null)
  return timed.length
    ? toMinutes(timed.reduce((sum, content) => sum + (content.durationSeconds ?? 0), 0))
    : null
}

/**
 * How long the visit takes, in minutes: the planner's estimate when the tour
 * has one, else the reading time of its stops. The tour page and the
 * navigator home's rails (`src/features/navigator/lib/discover.ts`) count it this one way.
 */
export function visitMinutes(
  tour: Pick<Tour, 'durationMinutes' | 'contents'>,
  /** The stops' reading time, when the caller has it already. */
  reading: () => number | null = () => readingMinutes(tour.contents),
): number | null {
  return tour.durationMinutes ?? reading()
}

/**
 * The tour as visitors see it: only its stored visitable stops
 * (`visitableContents`, kept by `src/features/tour-navigation/lib/visitable-stops.ts`), in tour order.
 * Product rule: a stop that is gone, about no object or off the museum map is
 * never shown to a visitor (the author's editor still lists it, flagged), so
 * every count, duration, price and list outside navigation reads the tour
 * through this. A tour not backfilled yet (no stored list) keeps all its
 * stops, so nothing disappears before `pnpm tours:backfill-visitable` ran.
 * Pure and idempotent; the tour must have been read with `visitableContents`.
 */
export function withVisitableStops<T extends Pick<Tour, 'contents' | 'visitableContents'>>(
  tour: T,
): T {
  if (!Array.isArray(tour.visitableContents) || !Array.isArray(tour.contents)) return tour
  const idOf = (stop: string | { id: string }) => (typeof stop === 'string' ? stop : stop.id)
  const visitable = new Set(tour.visitableContents.map(idOf))
  const contents = tour.contents.filter((stop) => visitable.has(idOf(stop)))
  return contents.length === tour.contents.length ? tour : { ...tour, contents }
}

/**
 * What a tour card (`ToursCarousel`) reads of a tour: its title, cover and
 * the fields `summarizeTour` counts. Pages that get their tours through a
 * join (`museums.tours`, `users.authoredTours`, populated two levels deep so
 * the cover arrives) pass it as `populate: { tours: TOUR_CARD_POPULATE }`:
 * otherwise each tour would also carry its museum, whole map included, and
 * its author.
 */
export const TOUR_CARD_POPULATE = {
  title: true,
  thumbnail: true,
  contents: true,
  visitableContents: true,
  durationMinutes: true,
  distanceMeters: true,
  wheelchairAccessible: true,
  quiz: true,
  lfrs: true,
} as const

export function summarizeTour(source: Tour): TourSummary {
  const tour = withVisitableStops(source)
  const reading = readingMinutes(tour.contents)
  const ratingsCount = tour.lfrs?.ratingsCount ?? 0

  return {
    // Visitable stops only (`withVisitableStops`).
    stops: tour.contents?.length ?? 0,
    readingMinutes: reading,
    visitMinutes: visitMinutes(tour, () => reading),
    distanceMeters: tour.distanceMeters ?? null,
    wheelchairAccessible: Boolean(tour.wheelchairAccessible),
    quizQuestions: tour.quiz?.questions?.length ?? 0,
    rating:
      ratingsCount > 0 && tour.lfrs?.ratingsAverage != null
        ? { average: tour.lfrs.ratingsAverage, count: ratingsCount }
        : null,
  }
}

/**
 * The picture that represents a stop: the content's own first image, else the
 * thumbnail of the work it talks about (`withStopObjects` fills those in on
 * server reads). Null when neither is populated, so the caller can show the
 * content icon instead of a stock placeholder.
 */
export function stopPicture(content: Content): (Picture & { alt?: string | null }) | null {
  const image = content.images?.find(isPopulated)
  if (image?.url) return image
  for (const object of content.objects?.docs ?? []) {
    if (isPopulated(object) && isPopulated(object.thumbnail) && object.thumbnail.url) {
      return { ...object.thumbnail, alt: object.thumbnail.alt ?? object.name }
    }
  }
  return null
}

/** `stopPicture` as a list thumbnail: its small URL and alt text. */
export function stopImage(
  content: Content,
): { url: string; alt: string; focus: string | undefined } | null {
  const picture = stopPicture(content)
  return picture?.url
    ? {
        url: picture.thumbnailURL ?? picture.url,
        alt: picture.alt ?? '',
        // Where a crop centres it (`pictureFocus`).
        focus: pictureFocus(picture),
      }
    : null
}
