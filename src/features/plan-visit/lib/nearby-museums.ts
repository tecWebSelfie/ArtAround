/**
 * Plan visit: the museums ordered around the visitor's position, for the museum
 * field's list and for the planner's choice when none is picked. Pure, and run
 * in the browser: the position itself never leaves the device, only the ids of
 * the museums near it are sent to `/api/plan-tour`.
 */

import type { MuseumOption } from '@/features/museums/components/MuseumSwitch'
import { distanceKm } from '@/features/museums/lib/museum-location'
import { NEAR_MUSEUMS_MAX } from './tour-plan'

/** A trip across town: beyond it the planner never picks a museum by itself. */
const REACHABLE_KM = 30

export type RankedMuseum = MuseumOption & {
  /** Distance from the visitor; null without a position (theirs or the museum's). */
  km: number | null
}

/**
 * Nearest first; museums without coordinates keep their order at the end.
 * Without a position the list is returned in the order it came (by name).
 */
export function rankMuseums(
  museums: MuseumOption[],
  origin: { latitude: number; longitude: number } | null,
): RankedMuseum[] {
  const ranked = museums.map((museum) => ({
    ...museum,
    km: origin && museum.point ? distanceKm(origin, museum.point) : null,
  }))
  if (!origin) return ranked
  // Equal infinities would subtract to NaN: compare, don't subtract.
  const far = (museum: RankedMuseum) => museum.km ?? Infinity
  return ranked.toSorted((a, b) => (far(a) === far(b) ? 0 : far(a) - far(b)))
}

/** The ids the planner may choose from by itself, nearest first (none: too far). */
export const reachableMuseumIds = (ranked: RankedMuseum[]) =>
  ranked
    .filter((museum) => museum.km !== null && museum.km <= REACHABLE_KM)
    .slice(0, NEAR_MUSEUMS_MAX)
    .map((museum) => museum.id)
