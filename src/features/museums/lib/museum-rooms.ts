/**
 * Reads rooms, doors and object positions from the saved Pascal `museum.map`
 * JSON, without Pascal itself. Used by route guidance and nearby suggestions in
 * tour navigation and by `api/plan-tour`. Plan coordinates in metres.
 */

import { pointInPolygon2D, type PolygonPoint2D } from '@pascal-app/core'
import { liftLandings, stairEnds } from '@/features/tour-navigation/lib/floor-connections'
import { FLOOR_TOLERANCE, levelElevations, levelOf, onLevel } from '@/features/map/lib/levels'
import { museumObjectId } from '@/features/tour-navigation/lib/tour-navigation'

/**
 * Rooms, doors and object positions read straight from a saved Pascal map
 * (`museum.map` JSON). Route directions name the rooms and doors a path goes
 * through; nearby suggestions look up which room the visitor is in.
 *
 * Coordinates are the plan's [x, z] metres. A museum's building sits at the
 * origin, so level-local plan coordinates equal world x/z (the same
 * assumption the navmesh is baked with); floors stack in y only, so rooms of
 * different floors can share plan points: everything here carries the level
 * it stands on (`levelId`), and plan lookups take the floor they mean.
 */
export type Room = { id: string; name: string; polygon: PolygonPoint2D[]; levelId?: string | null }
type Door = { id: string; name: string; point: PolygonPoint2D; levelId?: string | null }
export type PlacedObject = { objectId: string; point: PolygonPoint2D; levelId?: string | null }
/**
 * A floor of the building, lowest first: `name` is the map's own (`LevelNode
 * .name`, not localized, may be absent: the UI then says "Ground floor" or
 * "Floor N" from `ordinal`), `baseY` its world floor height.
 */
export type Floor = { id: string; name: string | null; ordinal: number; baseY: number }
/** Where a stair or lift is boarded on each floor it joins (`floor-connections.ts`). */
export type FloorConnector = {
  via: 'stairs' | 'lift'
  ends: { levelId: string; point: PolygonPoint2D }[]
}
export type MuseumRooms = {
  rooms: Room[]
  doors: Door[]
  objects: PlacedObject[]
  /** Absent on a hand-built single-floor map (stories, specs): one floor. */
  floors?: Floor[]
  connectors?: FloorConnector[]
}

type RawNode = {
  id?: unknown
  type?: unknown
  name?: unknown
  polygon?: unknown
  start?: unknown
  end?: unknown
  wallId?: unknown
  position?: unknown
}

const isPoint = (value: unknown): value is PolygonPoint2D =>
  Array.isArray(value) && typeof value[0] === 'number' && typeof value[1] === 'number'

export function museumRooms(nodes: Record<string, unknown> | null | undefined): MuseumRooms {
  const record = nodes ?? {}
  const all = Object.values(record) as RawNode[]
  const level = (id: unknown) => (typeof id === 'string' ? levelOf(record, id) : null)
  return {
    rooms: roomsOf(all, level),
    doors: doorsOf(all, level),
    objects: objectsOf(all, level),
    floors: floorsOf(record),
    connectors: connectorsOf(record),
  }
}

type LevelOf = (id: unknown) => string | null

function floorsOf(nodes: Record<string, unknown>): Floor[] {
  return [...levelElevations(nodes)]
    .map(([id, { baseY, ordinal }]) => {
      const name = (nodes[id] as RawNode | undefined)?.name
      return { id, name: typeof name === 'string' && name ? name : null, ordinal, baseY }
    })
    .sort((a, b) => a.baseY - b.baseY)
}

function connectorsOf(nodes: Record<string, unknown>): FloorConnector[] {
  const plan = ({ levelId, position }: { levelId: string; position: number[] }) => ({
    levelId,
    point: [position[0]!, position[2]!] as PolygonPoint2D,
  })
  return [
    ...stairEnds(nodes).map(({ foot, head }) => ({
      via: 'stairs' as const,
      ends: [plan(foot), plan(head)],
    })),
    ...liftLandings(nodes).map(({ landings }) => ({
      via: 'lift' as const,
      ends: landings.map(plan),
    })),
  ]
}

/**
 * Metres of clear height a walkable point needs above it (a standing
 * visitor; the navmesh itself asks for 2 m): with less under the next
 * floor's plane, the point isn't on the floor below (`floorAtHeight`).
 */
const STANDING_HEADROOM = 1.8

/**
 * The floor a world height `y` is on: the highest of the sorted `floors` whose
 * plane is at or below it, give or take `FLOOR_TOLERANCE` (halfway up a stair
 * is still the floor the visitor left); below the lowest floor, the lowest.
 * A point less than `STANDING_HEADROOM` under a floor's plane can't stand
 * beneath that floor's slab: it is outdoors on the way to it (an entrance's
 * ramp or steps below the ground floor), so it is that floor's.
 * Null on a map with no levels.
 */
export function floorAtHeight(floors: readonly Floor[], y: number): Floor | null {
  let found: Floor | null = floors[0] ?? null
  for (const floor of floors) {
    if (floor.baseY <= y + FLOOR_TOLERANCE || floor.baseY - y < STANDING_HEADROOM) found = floor
  }
  return found
}

/**
 * The floor `levelId` names, to show beside a place ("Toilets · Floor 1"):
 * only on a map with two floors or more; on one floor a place names none.
 */
export function floorOf(
  floors: readonly Floor[] | null | undefined,
  levelId: string | null | undefined,
): Floor | null {
  if (!floors || floors.length < 2) return null
  return floors.find(({ id }) => id === levelId) ?? null
}

/**
 * `onLevel` for world positions ([x, y, z]: the avatar, a route point, a
 * destination): whether a point's height is on the floor `levelId`. True
 * for every point with no floor chosen or on a map with fewer than two
 * floors, where there is nothing to tell apart.
 */
export function onLevelAt(
  floors: readonly Floor[] | null | undefined,
  levelId: string | null | undefined,
) {
  return (point: readonly number[]) =>
    !levelId || !floors || floors.length < 2 || floorAtHeight(floors, point[1]!)?.id === levelId
}

/** Zones are Pascal's rooms: a named polygon on the floor plan. */
function roomsOf(all: RawNode[], level: LevelOf): Room[] {
  return all.flatMap((node) =>
    node.type === 'zone' &&
    typeof node.id === 'string' &&
    Array.isArray(node.polygon) &&
    node.polygon.every(isPoint)
      ? [
          {
            id: node.id,
            name: typeof node.name === 'string' ? node.name : '',
            polygon: node.polygon,
            levelId: level(node.id),
          },
        ]
      : [],
  )
}

/**
 * Named doors (the name is what directions read out). A door stores its
 * distance along its host wall (`position[0]`), so its plan point is the wall
 * start moved that far towards the wall end.
 */
function doorsOf(all: RawNode[], level: LevelOf): Door[] {
  const walls = new Map(
    all.flatMap((node) =>
      node.type === 'wall' && isPoint(node.start) && isPoint(node.end)
        ? [[node.id, { start: node.start, end: node.end }] as const]
        : [],
    ),
  )
  const doors: Door[] = []
  for (const node of all) {
    if (node.type !== 'door' || typeof node.id !== 'string') continue
    if (typeof node.name !== 'string' || !node.name) continue
    const wall = walls.get(node.wallId)
    const along = Array.isArray(node.position) ? Number(node.position[0]) : NaN
    if (!wall || !Number.isFinite(along)) continue
    const length = Math.hypot(wall.end[0] - wall.start[0], wall.end[1] - wall.start[1]) || 1
    doors.push({
      id: node.id,
      name: node.name,
      point: [
        wall.start[0] + ((wall.end[0] - wall.start[0]) * along) / length,
        wall.start[1] + ((wall.end[1] - wall.start[1]) * along) / length,
      ],
      levelId: level(node.id),
    })
  }
  return doors
}

/** Museum objects are catalog items: their asset id is the Payload object id. */
function objectsOf(all: RawNode[], level: LevelOf): PlacedObject[] {
  return all.flatMap((node) => {
    const objectId = museumObjectId(node)
    const position = node.position
    return objectId && Array.isArray(position)
      ? [
          {
            objectId,
            point: [Number(position[0]), Number(position[2])] as PolygonPoint2D,
            levelId: level(node.id),
          },
        ]
      : []
  })
}

/**
 * The room containing a plan point, if any (corridors without a zone have
 * none). With `levelId`, only that floor's rooms: on stacked floors a plan
 * point lies in a room of each.
 */
export function roomAt(rooms: Room[], point: PolygonPoint2D, levelId?: string | null): Room | null {
  const here = onLevel(levelId)
  return rooms.find((room) => here(room.levelId) && pointInPolygon2D(point, room.polygon)) ?? null
}

/**
 * The floor to name beside a room, only when its name alone is ambiguous:
 * another room of the same name lies on a different floor (a "Room 1" on
 * each level). Rooms with a unique name stay as they are, so single-floor
 * maps and well-named ones read unchanged.
 */
export function ambiguousRoomFloor(map: MuseumRooms, room: Room): Floor | null {
  const twin = map.rooms.some((other) => other.name === room.name && other.levelId !== room.levelId)
  return twin ? floorOf(map.floors, room.levelId) : null
}
