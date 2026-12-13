/**
 * Tour navigation: which work the visitor faces, from plan position and compass
 * heading (`sure` / `choose` / `none`). Pure, no browser APIs; used by
 * `proximity-works.ts` and `compass-source.ts`.
 */

import type { PolygonPoint2D } from '@pascal-app/core'

/**
 * Advanced localization (course brief, Navigator 18-33): from the visitor's
 * estimated position and the device's compass heading, decide which work they
 * are standing in front of, or which few works it could be when the app is
 * not sure (the visitor then picks one from their small images).
 *
 * Pure rule, no browser APIs: the caller passes a point on the north-up
 * museum plan (north is −z, east is +x, the convention of `src/features/tour-navigation/lib/gps.ts`),
 * the heading in degrees clockwise from north (`null` without a compass),
 * and the placed works with their plan points.
 *
 * - A work counts only within `REACH_METRES`: farther, the visitor is not
 *   "in front of" it.
 * - With a heading, it must also lie within `HALF_FIELD_DEGREES` of where the
 *   device points; candidates are ranked by that angle, then by distance.
 * - Without one, every work in reach is a candidate, nearest first.
 * - Exactly one candidate is `sure`; several are `choose` (at most
 *   `MAX_CANDIDATES`, the ones the chooser shows); none is `none`.
 */
const REACH_METRES = 3
const HALF_FIELD_DEGREES = 30
export const MAX_CANDIDATES = 4

export type PlacedWork = { id: string; point: PolygonPoint2D }

export type WorkInFront =
  { kind: 'sure'; id: string } | { kind: 'choose'; ids: string[] } | { kind: 'none' }

/** Any angle in degrees, brought into 0–360. */
export const normalizeDegrees = (degrees: number) => ((degrees % 360) + 360) % 360

/** Smallest difference between two angles, in degrees (0–180). */
export const angleBetween = (a: number, b: number) => {
  const difference = normalizeDegrees(a - b)
  return Math.min(difference, 360 - difference)
}

/** Compass bearing of an east/north offset: 0 north, 90 east (−180–180). */
export const bearing = (east: number, north: number) => (Math.atan2(east, north) * 180) / Math.PI

export function workInFront(
  position: PolygonPoint2D,
  heading: number | null,
  works: readonly PlacedWork[],
  // A wider exit boundary lets a live caller retain its existing suggestion
  // through small sensor fluctuations without widening the entry boundary.
  limits = { reach: REACH_METRES, halfField: HALF_FIELD_DEGREES },
): WorkInFront {
  const candidates = works
    .map(({ id, point }) => {
      const east = point[0] - position[0]
      const north = position[1] - point[1]
      return {
        id,
        distance: Math.hypot(east, north),
        offAxis: heading === null ? 0 : angleBetween(bearing(east, north), heading),
      }
    })
    .filter(({ distance, offAxis }) => distance <= limits.reach && offAxis <= limits.halfField)
    // Stable sort: equal works keep the caller's order.
    .sort((a, b) => a.offAxis - b.offAxis || a.distance - b.distance)

  // One work can have multiple placed instances; the chooser identifies the
  // work, so repeated placements must not consume its four available choices.
  const ids = [...new Set(candidates.map(({ id }) => id))]
  if (ids.length === 0) return { kind: 'none' }
  if (ids.length === 1) return { kind: 'sure', id: ids[0]! }
  return { kind: 'choose', ids: ids.slice(0, MAX_CANDIDATES) }
}
