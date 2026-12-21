'use client'

import { onLevel } from '@/features/map/lib/levels'
import {
  floorAtHeight,
  onLevelAt,
  type Floor,
  type Room,
} from '@/features/museums/lib/museum-rooms'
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
  const visitor = visitorAt ? (floorAtHeight(floors, visitorAt[1])?.id ?? null) : null
  const [chosen, setChosen] = useState<{ id: string; visitor: string | null } | null>(null)
  const chosenId = chosen && chosen.visitor === visitor ? chosen.id : null
  // Without a position yet (the route still loading), the ground floor: the
  // lowest would be the basement in a museum that has one, hiding the floor
  // most visits start on. A map without a ground floor shows its lowest.
  const fallback = floors.find(({ ordinal }) => ordinal === 0) ?? floors[0]
  // One floor (or none) is no choice: null, so every consumer (map, plan,
  // switch) treats it as "the whole map" without its own floor-count guard.
  const shownId = floors.length > 1 ? (chosenId ?? visitor ?? fallback?.id ?? null) : null
  return {
    /** The floor shown, null on a map with fewer than two floors. */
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
 * The stretches of `path` on the floor `levelId`: every run of points whose
 * height is on that floor (at least two points each), so the 2D plan and the
 * 3D map draw only what lies on the floor shown. A route can leave a floor
 * and come back (a wheelchair route crossing on the floor below by lift), so
 * there may be several. The whole path, as one stretch, on a map without
 * levels; none without a path.
 */
export function pathOnFloor(
  path: Vec3[] | null,
  floors: readonly Floor[],
  levelId: string | null,
): Vec3[][] {
  if (!path) return []
  if (!levelId || floors.length < 2) return path.length > 1 ? [path] : []
  const here = onLevelAt(floors, levelId)
  const runs: Vec3[][] = []
  let run: Vec3[] = []
  for (const point of [...path, null]) {
    if (point && here(point)) run.push(point)
    else {
      if (run.length > 1) runs.push(run)
      run = []
    }
  }
  return runs
}

/**
 * What the 3D camera frames while the visitor looks at a floor other than
 * the journey's start (the floor switch): the route's stretch and the
 * destination on that floor (`points`), or, with nothing of the journey
 * there, the corners of that floor's rooms at its height: the whole floor,
 * in front of the camera instead of above or below it. Null on the start's own floor or a map without
 * levels: the journey's usual framing.
 */
export function shownFloorFocus(
  route: { start: Vec3 | null; end: Vec3 | null; path: Vec3[] | null },
  floors: readonly Floor[],
  levelId: string | null,
  rooms: readonly Room[] = [],
): Vec3[] | null {
  if (!route.start || !levelId || floors.length < 2) return null
  const here = onLevelAt(floors, levelId)
  if (here(route.start)) return null
  const shown = floors.find(({ id }) => id === levelId)
  if (!shown) return null
  const points = [
    ...pathOnFloor(route.path, floors, levelId).flat(),
    ...(route.end && here(route.end) ? [route.end] : []),
  ]
  if (points.length) return points
  const corners = rooms
    .filter((room) => onLevel(levelId)(room.levelId))
    .flatMap(({ polygon }) => polygon.map(([x, z]): Vec3 => [x, shown.baseY, z]))
  return corners.length ? corners : null
}
