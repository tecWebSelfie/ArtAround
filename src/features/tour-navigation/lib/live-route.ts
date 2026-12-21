/**
 * Visitor's live position on the navmesh and the route still ahead, kept
 * apart from the pinned `at` position. Used by `use-route-guidance`.
 */
import type { PolygonPoint2D } from '@pascal-app/core'
import {
  createFindNearestPolyResult,
  DEFAULT_QUERY_FILTER,
  findNearestPoly,
  moveAlongSurface,
  type NavMesh,
  type NodeRef,
  type Vec3,
} from 'navcat'
import { pathCorridor } from 'navcat/blocks'
import { RIDE_THROUGH, sameStorey } from '@/features/map/lib/levels'
import { museumNavigationRoute, type RouteRides } from './navigation'

/**
 * The visitor's live position on the navmesh and the route still ahead of it.
 *
 * Tour navigation keeps two positions apart:
 * - the pinned one (`at` in the URL, or the entrance before any): set only by
 *   an explicit act (a QR "I'm here", "Set as my position", arriving, a stop
 *   completed, a shared link) and the reference GPS movement is measured from;
 * - the live one: the pin moved by the GPS (real or simulated) since it was
 *   set. The avatar stands there and the route leaves from there.
 *
 * The route is not searched again at every fix ("Pacman" wayfinding, as
 * indoor SDKs do it). It is followed as a navmesh path corridor (navcat's
 * `pathCorridor`, Detour's agent corridor): the polygons the route crosses.
 * Each live position moves the corridor's start along the surface, eating the
 * polygons walked and taking in the ones stepped back into; the line drawn is
 * string-pulled from the live position through what is left. A new route is
 * searched only when the live position can't be reached from the corridor
 * along the surface (a wall in between: the visitor went another way, or a
 * GPS jump). Directions therefore keep their steps while the visitor follows
 * them, even sideways across a room.
 *
 * Floors: indoor GPS has no height, so the live position stays on the floor
 * it was snapped on (the pin's, or the one the visitor confirmed: see
 * `use-route-guidance.ts`). Stairs and lifts are off-mesh connections
 * (`floor-connections.ts`), which navcat's corridor never crosses: the line
 * ahead is drawn up to the ride and continued from the route's own points,
 * and a live position on another floor than the corridor's searches a new
 * route from there (the visitor took the ride).
 */

/**
 * Search box around a GPS estimate for the closest walkable point (metres):
 * its half-height stays under half the lowest storey (Pascal's default is
 * 2.5 m), so an estimate never snaps onto the floor above or below.
 */
const SNAP_EXTENTS: Vec3 = [4, 1.2, 4]

/**
 * How far (metres, in plan) the corridor's walk may end from the live
 * position and still count as "the same way": farther, a wall stood between
 * them and the route is searched again from the live position.
 *
 * Both points are already on the navmesh, and a walk that reaches its target
 * ends exactly on it, so any real gap means a wall. This only absorbs
 * rounding where a point sits on a polygon's edge (`findNearestPoly` and the
 * walk's point-in-polygon test can disagree there). It is not a GPS error
 * margin: kept small, the line drawn always leaves from the avatar and thin
 * walls are noticed too.
 */
const CORRIDOR_SLACK = 0.05

/** At most this many corners are drawn ahead (a museum route has a handful). */
const MAX_CORNERS = 64

/**
 * The estimate (plan [x, z], at the pinned floor height) moved onto the
 * closest walkable point, so the avatar never stands inside a wall or an
 * exhibit. Real GPS can jump through a wall: it is snapped where it lands, as
 * the visitor may really have gone round. Null when no walkable point is near.
 */
export function snapToNavMesh(navMesh: NavMesh, point: PolygonPoint2D, floor: number): Vec3 | null {
  const nearest = findNearestPoly(
    createFindNearestPolyResult(),
    navMesh,
    [point[0], floor, point[1]],
    SNAP_EXTENTS,
    DEFAULT_QUERY_FILTER,
  )
  return nearest.success ? nearest.position : null
}

/**
 * A walk of `east`/`north` metres from `from`, slid along the walkable
 * surface: blocked by walls the way a game character is, instead of passing
 * through them. Returns the plan offset actually walked (zero when stuck), so
 * the simulated GPS only ever moves where a visitor could.
 */
export function walkOnNavMesh(navMesh: NavMesh, from: Vec3, east: number, north: number) {
  const start = createFindNearestPolyResult()
  findNearestPoly(start, navMesh, from, SNAP_EXTENTS, DEFAULT_QUERY_FILTER)
  if (!start.success) return { east, north }
  // The plan is north-up: north is −z (see `estimatePlanPoint`).
  const target: Vec3 = [start.position[0] + east, start.position[1], start.position[2] - north]
  const moved = moveAlongSurface(
    navMesh,
    start.nodeRef,
    start.position,
    target,
    DEFAULT_QUERY_FILTER,
  )
  if (!moved.success) return { east: 0, north: 0 }
  return {
    east: moved.position[0] - from[0],
    north: from[2] - moved.position[2],
  }
}

/**
 * The route being followed: `points` (corners, for the directions) with
 * what each boards (`rides`, `RouteRides`), the corridor `nodes` still ahead, and `from`, where the corridor starts (the
 * last live position it was moved to).
 */
export type FollowedRoute = { points: Vec3[]; rides: RouteRides; nodes: NodeRef[]; from: Vec3 }

/** A followed route from `start` to `end`, or null when there is none. */
export function startRoute(navMesh: NavMesh, start: Vec3, end: Vec3): FollowedRoute | null {
  const route = museumNavigationRoute(navMesh, start, end)
  return (
    route && { points: route.points, rides: route.rides, nodes: route.nodes, from: route.start }
  )
}

/**
 * Moves the followed route's corridor to the live position: returns the
 * updated route (same `points` while the visitor keeps to it) and the line
 * still ahead, string-pulled from the live position. When the live position
 * can't be reached along the surface, the route is searched again from it
 * (new `points`); null when there is no route from there.
 */
export function followRoute(navMesh: NavMesh, route: FollowedRoute, end: Vec3, live: Vec3) {
  const corridor = { position: [...route.from] as Vec3, target: end, path: [...route.nodes] }
  const moved =
    pathCorridor.movePosition(corridor, live, navMesh, DEFAULT_QUERY_FILTER) &&
    Math.hypot(corridor.position[0] - live[0], corridor.position[2] - live[2]) <= CORRIDOR_SLACK &&
    // Ending a floor away from the live position: the visitor rode a stair or lift.
    sameStorey(corridor.position[1], live[1])
  const followed = moved
    ? { points: route.points, rides: route.rides, nodes: corridor.path, from: corridor.position }
    : startRoute(navMesh, live, end)
  if (!followed) return null
  const corners = pathCorridor.findCorners(
    { position: followed.from, target: end, path: followed.nodes },
    navMesh,
    MAX_CORNERS,
  )
  const ahead = corners
    ? continuePastRide([followed.from, ...corners.map(({ position }) => position)], followed.points)
    : null
  return { route: followed, ahead, rerouted: !moved }
}

/**
 * The corridor's corners stop at the first off-mesh connection (a stair or
 * lift ride): the rest of the line ahead is the route's own points from that
 * ride on, so the map still draws the way on the other floor.
 */
function continuePastRide(ahead: Vec3[], points: Vec3[]): Vec3[] {
  const last = ahead.at(-1)
  if (!last) return ahead
  const ride = routeRides(points).find(
    ({ start }) => Math.hypot(start[0] - last[0], start[1] - last[1], start[2] - last[2]) < 0.5,
  )
  return ride ? [...ahead, ...points.slice(points.indexOf(ride.end))] : ahead
}

/** A stair or lift ride along a route: where it is boarded and left. */
export type Ride = { start: Vec3; end: Vec3 }

/**
 * The rides of a route, in order: consecutive points on different floors. A
 * ride boarded again (almost) where the last one arrived, as a lift going
 * past a floor does, extends it: one ride, from the first floor to the last.
 */
function routeRides(points: Vec3[]): Ride[] {
  const rides: (Ride & { arrived: number })[] = []
  points.forEach((point, index) => {
    const next = points[index + 1]
    if (!next || sameStorey(next[1], point[1])) return
    const last = rides.at(-1)
    if (last && walked(points, last.arrived, index) < RIDE_THROUGH) {
      last.end = next
      last.arrived = index + 1
    } else rides.push({ start: point, end: next, arrived: index + 1 })
  })
  return rides.map(({ start, end }) => ({ start, end }))
}

/** Metres walked in plan along `points` from index `from` to index `to`. */
function walked(points: Vec3[], from: number, to: number) {
  let metres = 0
  for (let index = from; index < to; index++) {
    const [a, b] = [points[index], points[index + 1]]
    if (a && b) metres += Math.hypot(b[0] - a[0], b[2] - a[2])
  }
  return metres
}

/**
 * The ride the visitor at `live` is heading for: the first of the route's
 * rides boarded on the visitor's floor, or null when the route stays on it.
 */
export function nextRide(points: Vec3[], live: Vec3): Ride | null {
  return routeRides(points).find(({ start }) => sameStorey(start[1], live[1])) ?? null
}
