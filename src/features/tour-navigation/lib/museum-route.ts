/**
 * Tour navigation: turns the visitor's `at` / `to` / `service` / `exit` targets
 * into navmesh positions from the live Pascal scene (works, services, entrance
 * and exit markers). Client-only: needs the scene mounted by `MuseumMap.tsx`.
 * See docs/tour-navigation.md.
 */

import {
  collectMuseumMarkers,
  placedEntrances,
} from '@/features/map-editor/museum-plugin/markers-in-map'
import { museumNavigationRoute, objectNavigationPoint, routeLengthOf } from './navigation'
import { museumObjectId, placedObjectIds, type NavigationDestination } from './tour-navigation'
import { nearestBy, routeStart } from './route-start'
import { sceneRegistry, useScene } from '@pascal-app/core'
import type { NavMesh, Vec3 } from 'navcat'
import { sameStorey } from '@/features/map/lib/levels'
import { Box3, Vector3, type Object3D } from 'three'
import type { MuseumRoute } from '../components/MuseumMap'

/** Plan centre [x, z] of a scene object, from its world bounds. */
function planCentre(object: Object3D): [number, number] {
  const centre = new Box3().setFromObject(object).getCenter(new Vector3())
  return [centre.x, centre.z]
}

/** The live scene object of the work with this Payload object ID, if mounted. */
function workObject(id: string) {
  const node = Object.values(useScene.getState().nodes).find((node) => museumObjectId(node) === id)
  return node && sceneRegistry.nodes.get(node.id)
}

/**
 * Metres (in plan) within which a route's end is where it starts: the
 * visitor is already there (as `AWAY_FROM_DESTINATION` in
 * `use-route-guidance`).
 */
const AT_END_METRES = 1.5

/**
 * Whether the route ends where it starts, on the same floor: the
 * destination is where the visitor stands (the nearest exit asked for at an
 * entrance, a way out too), so there are no directions to give, only
 * "You are at …".
 */
export function startsAtEnd(route: MuseumRoute | null) {
  if (!route?.start || !route.end) return false
  const [sx, sy, sz] = route.start
  const [ex, ey, ez] = route.end
  return sameStorey(sy, ey) && Math.hypot(sx - ex, sz - ez) <= AT_END_METRES
}

/**
 * Whether the map holds the destination at all: the work placed on it, a
 * placed service of that type (or that very marker), an exit or entrance
 * for "nearest exit". Unlike a point not resolved yet (a mesh still
 * mounting), a destination missing here never gets a route.
 */
export function destinationOnMap(
  destination: NavigationDestination,
  map: {
    objectIds: ReadonlySet<string>
    services: readonly { id: string; service: string; placed: boolean }[]
    exits: readonly { id: string; placed: boolean }[]
  },
) {
  if (destination.kind === 'object') return map.objectIds.has(destination.id)
  const placed = (destination.kind === 'service' ? map.services : map.exits).filter(
    (node) => node.placed,
  )
  if (placed.some((node) => node.id === destination.target)) return true
  return destination.kind === 'service'
    ? map.services.some((node) => node.placed && node.service === destination.target)
    : placed.length > 0
}

/**
 * The stored navmesh, or null when there is nowhere to walk on it: a map
 * whose curator placed works and an entrance but drew no floor yet is built
 * into a mesh without a single polygon. Nothing resolves to a point on that,
 * so it means the same as no mesh at all (`isRouteUnavailable`).
 */
export const walkableNavMesh = (navMesh: NavMesh | null | undefined) =>
  navMesh?.nodes.length ? navMesh : null

/**
 * Whether the visitor should be told there is no route to the destination:
 * no saved navmesh to route on (a map never built, or whose first build is
 * still queued), or one with no way there (closed doors). False with nothing
 * to route to and before the scene is ready, when there is nothing to tell.
 */
export function isRouteUnavailable({
  ready,
  navMesh,
  hasDestination,
  route,
}: {
  ready: boolean
  navMesh: NavMesh | null | undefined
  hasDestination: boolean
  route: MuseumRoute | null
}) {
  if (!ready || !hasDestination) return false
  if (!navMesh || route?.destinationMissing) return true
  return Boolean(route?.start && route.end && !route.path)
}

/**
 * Resolves the visitor's route on the mounted scene: `at` / `to` / `service`
 * / `exit` become navmesh positions, from the live meshes of works and of
 * the service and entrance/exit marker nodes. Null-valued parts mean the
 * scene can't resolve them (yet).
 */
export function resolveMuseumRoute(
  navMesh: NavMesh,
  {
    currentObjectId,
    destination,
    previewEntranceId,
    nearestFrom,
  }: {
    currentObjectId?: string | null
    destination?: NavigationDestination | null
    previewEntranceId?: string | null
    /** Where the visitor is now, when they walked from the confirmed position. */
    nearestFrom?: Vec3 | null
  },
): MuseumRoute {
  const markers = collectMuseumMarkers(useScene.getState().nodes as Record<string, unknown>)
  // By route, not in plan: a service on the floor above is not 0 m away,
  // one the visitor can't reach (closed doors, no lift) is never nearest.
  // Each path is asked of navcat once per resolution: ranking measures every
  // candidate, the start is ranked twice (`startFrom`) and the winner's path
  // is the one drawn, so the same query would otherwise run two or three times.
  const routes = new Map<string, ReturnType<typeof museumNavigationRoute>>()
  const routeBetween = (from: Vec3, to: Vec3) => {
    const key = `${from.join()}>${to.join()}`
    if (!routes.has(key)) routes.set(key, museumNavigationRoute(navMesh, from, to))
    return routes.get(key) ?? null
  }
  const distance = (from: Vec3 | null, to: Vec3) =>
    from ? routeLengthOf(from, to, () => routeBetween(from, to)?.points ?? null) : 0

  // The map node stores the Payload object ID; resolve its live mesh so
  // navigation uses world-space bounds, including parent transforms.
  const point = (id: string | null | undefined) => {
    const object = id ? workObject(id) : null
    return object ? objectNavigationPoint(navMesh, object) : null
  }
  // Marker nodes are registered under their own id; a marker without a live
  // mesh (unplaced, or not rendered yet) simply has no routable point.
  const markerPoint = (nodeId: string) => {
    const object = sceneRegistry.nodes.get(nodeId)
    return object ? objectNavigationPoint(navMesh, object) : null
  }
  /** Closest of the given markers, measured from the visitor's position. */
  const nearest = (ids: readonly string[], from: Vec3 | null) =>
    nearestBy(
      ids.flatMap((id): { id: string; point: Vec3 }[] => {
        const candidate = markerPoint(id)
        return candidate ? [{ id, point: candidate }] : []
      }),
      (candidate) => distance(from, candidate.point),
    )

  const placedServices = markers.services.filter((node) => node.placed)
  const placedExits = markers.exitEntrances.filter((node) => node.placed)

  // Where the route starts and whether that is the visitor's confirmed
  // position (`at`: a work, an entrance, or a service or exit reached) or an entrance guessed to
  // preview the route to `end` (`routeStart`, src/features/tour-navigation/lib/route-start.ts).
  // The points are resolved once (scene scan, navmesh lookup) for both calls.
  const reached = [...placedServices, ...placedExits].find((node) => node.id === currentObjectId)
  const workPoint = reached ? markerPoint(reached.id) : point(currentObjectId)
  const entrancePoints = placedEntrances(markers.exitEntrances).map((node) => ({
    id: node.id,
    point: markerPoint(node.id),
  }))
  const startFrom = (end: Vec3 | null) =>
    routeStart({
      at: currentObjectId,
      workPoint,
      entrances: entrancePoints,
      end,
      distance,
      preferredEntranceId: previewEntranceId,
    })
  // Services and exits route to the closest instance from where the visitor
  // is (`nearestFrom`), else from the confirmed position.
  const reference = nearestFrom ?? startFrom(null).start
  // A service button routes to the closest instance of that type (an exit
  // button, to the closest exit); spotlight entries carry the exact node id
  // and win over the "closest" fallback.
  const routeEnd = (): { id?: string; point: Vec3 | null } | null => {
    if (!destination) return null
    if (destination.kind === 'object') return { point: point(destination.id) }
    const [placed, candidates] =
      destination.kind === 'service'
        ? [placedServices, placedServices.filter((node) => node.service === destination.target)]
        : [placedExits, placedExits]
    if (placed.some((node) => node.id === destination.target)) {
      return { id: destination.target, point: markerPoint(destination.target) }
    }
    return nearest(
      candidates.map((node) => node.id),
      reference,
    )
  }
  const routed = routeEnd()
  const end = routed?.point ?? null

  const { start, confirmed, entranceId } = startFrom(end)
  const nodes = useScene.getState().nodes as Record<string, unknown>
  const destinationMissing =
    destination !== null &&
    destination !== undefined &&
    !destinationOnMap(destination, {
      objectIds: placedObjectIds({ nodes }),
      services: markers.services,
      exits: markers.exitEntrances,
    })
  // Directions say which side an object stands on, so they need the object's
  // own centre; markers (services, exits) are small enough to be "ahead".
  const targetObject = destination?.kind === 'object' ? workObject(destination.id) : null
  const found = start && end ? routeBetween(start, end) : null
  return {
    start,
    end,
    target: targetObject ? planCentre(targetObject) : null,
    confirmed,
    startEntranceId: entranceId ?? null,
    position: confirmed ? start : null,
    path: found?.points ?? null,
    rides: found?.rides ?? null,
    destinationMissing,
    endMarkerId: routed?.id ?? null,
  }
}
