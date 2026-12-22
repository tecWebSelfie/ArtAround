/**
 * Tours: what a copy of someone's tour (`/tour/new?from=<id>`) keeps: only the stops
 * and directions the new author may keep. Pure; used by `tour/new/page.tsx` and
 * `tour-editing.ts`.
 */

import { directionsByStop } from '@/features/tour-navigation/lib/tour-logistics'
import type { Tour } from '@/payload-types'

/**
 * What a copy of someone's tour starts with (`/tour/new?from=<id>`, customize
 * or visit copy). The copy's author is the visitor, so it keeps only the stops
 * the visitor can keep and visit, silently: unavailable ones (content gone,
 * about no object, object off the museum map) and contents the visitor can't
 * read or that are another author's private ones (`guardTourContents` would
 * refuse them on save, and nobody else could open them). Pure, so the
 * filtering is testable without a request.
 */
export function copyableStops({
  stopIds,
  candidateIds,
  contents,
  viewerId,
}: {
  /** The original's stops, in order. */
  stopIds: string[]
  /** Contents of the museum map's objects the visitor can read (`getTourEditorData`). */
  candidateIds: ReadonlySet<string>
  /** Visibility and author of the stops that are candidates, read as the visitor. */
  contents: { id: string; visibility?: string | null; author: string }[]
  viewerId: string
}): string[] {
  const keepable = new Set(
    contents
      .filter(
        (content) =>
          content.visibility !== 'private' || (viewerId !== '' && content.author === viewerId),
      )
      .map((content) => content.id),
  )
  return stopIds.filter((id) => candidateIds.has(id) && keepable.has(id))
}

/** The original's directions for the stops the copy kept: a dropped stop's note goes with it. */
export function copiedDirections(source: Pick<Tour, 'directions'>, kept: string[]) {
  const keptIds = new Set(kept)
  return Object.fromEntries(
    Object.entries(directionsByStop(source)).filter(([id]) => keptIds.has(id)),
  )
}

/**
 * Whether a copy is step-free: it is when the original is and the copy adds no
 * stop to it (a new one may be up some stairs). `stepFreeStops` is undefined
 * when nothing step-free is being copied. A copy used to lose the badge, and
 * its map then led a visitor in a wheelchair over the stairs.
 */
export const isStepFreeCopy = (stops: string[], stepFreeStops: string[] | undefined) =>
  Boolean(stepFreeStops && stops.every((stop) => stepFreeStops.includes(stop)))
