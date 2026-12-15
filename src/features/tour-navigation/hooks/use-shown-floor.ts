'use client'

import { floorAtHeight, type Floor, type Room } from '@/features/museums/lib/museum-rooms'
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
  const startFloor = floorAtHeight([...floors], route.start[1])
  if (!startFloor || startFloor.id === levelId) return null
  const shown = floors.find(({ id }) => id === levelId)
  if (!shown) return null
  const endHere = route.end && floorAtHeight([...floors], route.end[1])?.id === levelId
  const points = [
    ...(pathOnFloor(route.path, floors, levelId) ?? []),
    ...(endHere && route.end ? [route.end] : []),
  ]
  if (points.length) return points
  const corners = rooms
    .filter((room) => room.levelId === levelId)
    .flatMap(({ polygon }) => polygon.map(([x, z]): Vec3 => [x, shown.baseY, z]))
  return corners.length ? corners : null
}
