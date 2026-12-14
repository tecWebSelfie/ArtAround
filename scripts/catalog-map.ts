/**
 * Places the catalog's works on a museum's map (used by `seed-catalog.ts`).
 */
import {
  ItemNode,
  LevelNode,
  type ParsedBuildJson,
  pointInPolygon2D,
  type PolygonPoint2D,
  validateBuildJson,
} from '@pascal-app/core'
import { collectMuseumMarkers } from '../src/features/map-editor/museum-plugin/markers-in-map'
import { museumRooms } from '../src/features/museums/lib/museum-rooms'
import { levelOf } from '../src/features/map/lib/levels'
import {
  placeableObjectAsset,
  withoutObjectNodes,
} from '../src/features/object-models/lib/object-assets'
import { placedObjectIds } from '../src/features/tour-navigation/lib/tour-navigation'

type Work = { id: string; name: string }
type SceneLevel = { id: string; children?: string[] }

/**
 * The rooms a work may stand in: every room but the service ones, the rooms
 * holding a placed service marker (bookshop, café, toilets, the foyer's
 * information desk). Placing round all rooms stood Bernini's Proserpina in
 * the Borghese bookshop and Caravaggio's basket in its café, which the visit
 * planner then read out as their rooms. Entrances don't count: the
 * Borghese's garden entrance opens into its sculpture room.
 */
export function exhibitionRooms(nodes: Record<string, unknown>) {
  const { rooms } = museumRooms(nodes)
  const services = collectMuseumMarkers(nodes).services.flatMap((marker) =>
    marker.placed && marker.position
      ? [
          {
            point: [marker.position[0], marker.position[2]] as PolygonPoint2D,
            levelId: levelOf(nodes, marker.id),
          },
        ]
      : [],
  )
  // A marker makes a service room of its own floor only: on a stacked plan
  // the gallery above the café shares its outline.
  const exhibition = rooms.filter(
    (room) =>
      !services.some(
        ({ point, levelId }) =>
          sameFloor(levelId, room.levelId) && pointInPolygon2D(point, room.polygon),
      ),
  )
  return exhibition.length ? exhibition : rooms
}

/** Same floor, or no floor known on one side (a single-floor or older map). */
const sameFloor = (a: string | null | undefined, b: string | null | undefined) =>
  !a || !b || a === b

const centroid = (polygon: PolygonPoint2D[]): PolygonPoint2D => [
  polygon.reduce((sum, [x]) => sum + x, 0) / polygon.length,
  polygon.reduce((sum, [, z]) => sum + z, 0) / polygon.length,
]

/** Spacing of works sharing a room, along its longer side (metres). */
const WORK_SPACING = 1.5

/**
 * Stands catalog works in the scene, so the museum exhibits them:
 * `museums.objects` is derived from the placed `museum-objects` items when
 * the museum is saved (`syncMuseumObjects`). Each work goes to the exhibition
 * room with the fewest works so far (`exhibitionRooms`), and works sharing a
 * room stand side by side along its longer side instead of on one point.
 */
export function placeObjects(map: ParsedBuildJson, objects: Work[]) {
  const nodes = map.nodes as Record<string, unknown>
  const firstLevel = Object.values(nodes).find((node) => LevelNode.safeParse(node).success) as
    SceneLevel | undefined
  const rooms = exhibitionRooms(nodes)
  if (!firstLevel || !rooms.length) return map
  const placed = museumRooms(nodes).objects
  const counts = rooms.map(
    (room) =>
      placed.filter(
        ({ point, levelId }) =>
          sameFloor(levelId, room.levelId) && pointInPolygon2D(point, room.polygon),
      ).length,
  )
  for (const object of objects) {
    const index = counts.indexOf(Math.min(...counts))
    const room = rooms[index]!
    const slot = counts[index]!
    counts[index] = slot + 1
    // The work stands on its room's floor (room points are level-local).
    const level = ((room.levelId && nodes[room.levelId]) as SceneLevel | undefined) ?? firstLevel
    const [cx, cz] = centroid(room.polygon)
    const xs = room.polygon.map(([x]) => x)
    const zs = room.polygon.map(([, z]) => z)
    const alongX = Math.max(...xs) - Math.min(...xs) >= Math.max(...zs) - Math.min(...zs)
    // 0, +1, -1, +2, -2… spacings from the centre, kept inside the room.
    const step = slot === 0 ? 0 : Math.ceil(slot / 2) * (slot % 2 ? 1 : -1) * WORK_SPACING
    const [min, max] = alongX
      ? [Math.min(...xs), Math.max(...xs)]
      : [Math.min(...zs), Math.max(...zs)]
    const along = Math.min(max - 0.5, Math.max(min + 0.5, (alongX ? cx : cz) + step))
    const item = ItemNode.parse({
      parentId: level.id,
      position: alongX ? [along, 0, cz] : [cx, 0, along],
      // Catalog works have no Mint model yet: the default standee, as the
      // editor places it, made absolute on the deploy's public URL (Pascal
      // resolves relative paths against its own CDN). The Museums hook swaps
      // in the real model once one is generated (`upgradeDefaultModelNode`).
      asset: placeableObjectAsset({ id: object.id, name: object.name }),
    })
    nodes[item.id] = item
    level.children = [...(level.children ?? []), item.id]
  }
  return map
}

/**
 * The catalog works an earlier seed stood in a service room: exactly at its
 * centre, where that seed put them and nobody editing the map would. Moved
 * on the next boot (`placeObjects`); a work staff placed anywhere else, even
 * in the foyer, stays where it is.
 */
export function worksSeededInServiceRooms(map: ParsedBuildJson, workIds: Set<string>) {
  const nodes = map.nodes as Record<string, unknown>
  const exhibition = new Set(exhibitionRooms(nodes).map((room) => room.id))
  const service = museumRooms(nodes).rooms.filter((room) => !exhibition.has(room.id))
  return museumRooms(nodes)
    .objects.filter(({ objectId, point, levelId }) => {
      if (!workIds.has(objectId)) return false
      return service.some((room) => {
        if (!sameFloor(levelId, room.levelId)) return false
        const [cx, cz] = centroid(room.polygon)
        return Math.abs(point[0] - cx) < 0.01 && Math.abs(point[1] - cz) < 0.01
      })
    })
    .map(({ objectId }) => objectId)
}

/**
 * The map a museum already has, given the works it lacks. A map edited in the
 * editor is staff work: never replaced, only given the works it lacks (in the
 * rooms with space). Works an earlier seed stood in a service room move to an
 * exhibition one. A museum saved before maps existed gets the whole scene.
 * Undefined when the map needs no write.
 */
export function mapToWrite(storedMap: unknown, works: Work[], freshMap: () => ParsedBuildJson) {
  const existingMap = validateBuildJson(storedMap).parsed
  if (!existingMap) return freshMap()
  const misplaced = new Set(
    worksSeededInServiceRooms(existingMap, new Set(works.map((work) => work.id))),
  )
  let base = existingMap
  for (const id of misplaced) base = withoutObjectNodes(base, id)
  const placed = placedObjectIds(base)
  const missing = works.filter((work) => !placed.has(work.id))
  return missing.length ? placeObjects(base, missing) : undefined
}
