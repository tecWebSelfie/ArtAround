'use client'

import { floorAtHeight, type Floor } from '@/features/museums/lib/museum-rooms'
import type { Vec3 } from 'navcat'
import { useState } from 'react'

/**
 * The floor the map shows, shared by the 3D map and the 2D plan (feature:
 * Tour navigation, docs/tour-navigation.md → Floors).
 *
 * The map follows the visitor's floor (the floor of the live position, or of
 * the route's start before there is one). The floor switch lets them look at
 * another floor out of curiosity; that choice holds until their own floor
 * changes (a confirmed ride, a QR scan on another floor), when the map
 * follows them again, or until they re-centre on themselves (`follow`).
 * Viewing a floor never moves the visitor: only `confirmFloor` does.
 */
export function useShownFloor(floors: readonly Floor[], visitorAt: Vec3 | null) {
  const visitor = visitorAt ? (floorAtHeight([...floors], visitorAt[1])?.id ?? null) : null
  const [chosen, setChosen] = useState<{ id: string; visitor: string | null } | null>(null)
  const chosenId = chosen && chosen.visitor === visitor ? chosen.id : null
  const shownId = chosenId ?? visitor ?? floors[0]?.id ?? null
  return {
    /** The map's floors, lowest first; fewer than two: nothing to switch. */
    floors,
    /** The floor shown, null on a map without levels. */
    shownId,
    /** The visitor's own floor, when there is a position or a start. */
    visitorId: visitor,
    /** Shows another floor (the visitor's own floor goes back to following). */
    choose: (id: string) => setChosen(id === visitor ? null : { id, visitor }),
    /** Back to the visitor's floor (the re-centre button). */
    follow: () => setChosen(null),
  }
}

/**
 * The stretch of `path` on the floor `levelId`: the first run of points whose
 * height is on that floor, so the 2D plan draws only what lies on the floor
 * it shows (a route through a stair leaves a floor and goes on above). The
 * whole path on a map without levels.
 */
export function pathOnFloor(
  path: Vec3[] | null,
  floors: readonly Floor[],
  levelId: string | null,
): Vec3[] | null {
  if (!path || !levelId || floors.length < 2) return path
  const run: Vec3[] = []
  for (const point of path) {
    if (floorAtHeight([...floors], point[1])?.id === levelId) run.push(point)
    else if (run.length) break
  }
  return run.length > 1 ? run : null
}
