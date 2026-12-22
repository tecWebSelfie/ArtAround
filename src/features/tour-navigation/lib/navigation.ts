/**
 * Tour navigation: navcat adapters that snap a Pascal exhibit to the saved navmesh
 * and compute a route (corners plus polygon corridor) between two points.
 * Used by `live-route.ts` and `museum-route.ts`, on the navmesh stored on the museum.
 */

import { sameStorey } from '@/features/map/lib/levels'
import {
  createFindNearestPolyResult,
  DEFAULT_QUERY_FILTER,
  findNearestPoly,
  findPath,
  FindPathResultFlags,
  getNodeByRef,
  StraightPathPointFlags,
  type NavMesh,
  type StraightPathPoint,
  type Vec3,
} from 'navcat'
import { connectionVia } from './floor-connections'
import { Box3, Vector3, type Object3D } from 'three'

/**
 * Metres between an exhibit's base and the floor it stands on: a slab's
 * thickness and the navmesh's rounding, less than any seat or plinth.
 */
const FLOOR_REACH = 0.3

// These adapters connect Pascal scene geometry to the saved navmesh used by tour navigation.
/** Use world bounds and the base of the exhibit, never its local transform or roof. */
export function objectNavigationPoint(mesh: NavMesh, object: Object3D): Vec3 | null {
  object.updateWorldMatrix(true, true)
  const bounds = new Box3().setFromObject(object)
  if (bounds.isEmpty()) return null
  const center = bounds.getCenter(new Vector3())
  // The floor first: over a bench or a low plinth the closest polygon is its
  // top, an island no route reaches, while the visitor stands beside it. The
  // wider reach is for a base that really is that far from any floor.
  for (const reach of [FLOOR_REACH, 0.6]) {
    const nearest = findNearestPoly(
      createFindNearestPolyResult(),
      mesh,
      [center.x, bounds.min.y, center.z],
      [(bounds.max.x - bounds.min.x) / 2 + 1, reach, (bounds.max.z - bounds.min.z) / 2 + 1],
      DEFAULT_QUERY_FILTER,
    )
    if (nearest.success) return nearest.position
  }
  return null
}

/**
 * A route from `start` to `end`: its corner points and the navmesh polygons
 * it crosses (the corridor `src/features/tour-navigation/lib/live-route.ts` follows as the visitor
 * walks). A partial route must not be presented as reaching the destination.
 */
export function museumNavigationRoute(mesh: NavMesh, start: Vec3, end: Vec3) {
  const result = findPath(mesh, start, end, [0.5, 0.6, 0.5], DEFAULT_QUERY_FILTER)
  if (!result.success || !(result.flags & FindPathResultFlags.COMPLETE_PATH)) return null
  return {
    points: result.path.map(({ position }) => position),
    rides: result.path.map((point) => rideVia(mesh, point)),
    nodes: result.nodePath?.path ?? [],
    start: result.startPosition,
  }
}

/**
 * What each route point boards, parallel to its `points`: 'stairs' or 'lift'
 * on the point where navcat takes an off-mesh connection (the ride runs to
 * the next point), else null. Read from the connection navcat itself took,
 * so directions never have to guess it from the map's connectors.
 */
export type RouteRides = ('stairs' | 'lift' | null)[]

function rideVia(mesh: NavMesh, point: StraightPathPoint) {
  if (!(point.flags & StraightPathPointFlags.OFFMESH) || point.nodeRef === null) return null
  return connectionVia(getNodeByRef(mesh, point.nodeRef).area)
}

/**
 * A lift ride costs this many metres of walking on top of its height (the
 * wait for the car), when ranking how far places are.
 */
const LIFT_WAIT_METRES = 20

/**
 * How far `end` is from `start` for a visitor: the route's length in 3D
 * (a stair counts its climb, a floor above is never "0 m away" as it is in
 * plan) plus a lift's wait, or Infinity when no route reaches it. For
 * ranking "the nearest toilets/exit/entrance", never for the metres shown.
 */
export function museumRouteLength(mesh: NavMesh, start: Vec3, end: Vec3): number {
  return routeLengthOf(start, end, () => museumNavigationPath(mesh, start, end))
}

/**
 * `museumRouteLength` over a path the caller supplies (asked only when the
 * two points differ), so a caller ranking many places can reuse each path
 * query for drawing the winner (`resolveMuseumRoute`).
 */
export function routeLengthOf(start: Vec3, end: Vec3, path: () => Vec3[] | null): number {
  if (Math.hypot(end[0] - start[0], end[1] - start[1], end[2] - start[2]) < 0.01) return 0
  const points = path()
  if (!points) return Number.POSITIVE_INFINITY
  let length = 0
  for (let index = 1; index < points.length; index++) {
    const [a, b] = [points[index - 1]!, points[index]!]
    const run = Math.hypot(b[0] - a[0], b[2] - a[2])
    const climb = Math.abs(b[1] - a[1])
    length += Math.hypot(run, climb)
    // A lift ride goes straight up: a climb of a storey with no run.
    if (!sameStorey(a[1], b[1]) && run < 0.5) length += LIFT_WAIT_METRES
  }
  return length
}

/** The corner points of `museumNavigationRoute`, for drawing and directions. */
export function museumNavigationPath(mesh: NavMesh, start: Vec3, end: Vec3): Vec3[] | null {
  return museumNavigationRoute(mesh, start, end)?.points ?? null
}
