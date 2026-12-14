/**
 * Tours: orders a planned tour's stops room by room (closest room, then closest
 * stop). Pure; used by `api/plan-tour/route.ts` (Plan my visit, docs/tour-navigation.md).
 */

import type { PolygonPoint2D } from '@pascal-app/core'
import { roomAt, type Room } from '@/features/museums/lib/museum-rooms'

/**
 * Visiting order for a planned tour, "finish the room you are in, then go to
 * the closest room":
 *
 * 1. each stop belongs to the room (Pascal zone) containing its object;
 * 2. from the start point, pick the closest room not visited yet, measured to
 *    the average point of that room's stops;
 * 3. inside the room, go to the closest stop, then the next closest…;
 * 4. continue from the last stop until no room is left.
 *
 * Straight-line distances are enough to avoid zig-zagging between rooms; the
 * real walking path is still computed by the navigation map at each step.
 * On several floors a room is looked up on its stop's own floor, and going to
 * another floor costs `FLOOR_CHANGE_METRES` more: the tour finishes a floor
 * before it takes the stairs. Stops whose object is not on the map keep their
 * order and go last.
 */

export type TourStop = { id: string; point: PolygonPoint2D | null; levelId?: string | null }

/** What changing floor costs, in metres of walking (stairs or a lift's wait). */
const FLOOR_CHANGE_METRES = 30

type Placed = { id: string; point: PolygonPoint2D; levelId?: string | null }
type Here = { point: PolygonPoint2D; levelId?: string | null }

const distance = (a: Here, b: Here) =>
  Math.hypot(a.point[0] - b.point[0], a.point[1] - b.point[1]) +
  (a.levelId && b.levelId && a.levelId !== b.levelId ? FLOOR_CHANGE_METRES : 0)

const centre = (stops: { point: PolygonPoint2D }[]): PolygonPoint2D => [
  stops.reduce((sum, stop) => sum + stop.point[0], 0) / stops.length,
  stops.reduce((sum, stop) => sum + stop.point[1], 0) / stops.length,
]

/** Index of the stop closest to `from` (0 without a position). */
function closestIndex(items: Here[], from: Here | null) {
  if (!from) return 0
  let index = 0
  let closest = Infinity
  items.forEach((item, i) => {
    const d = distance(from, item)
    if (d < closest) [index, closest] = [i, d]
  })
  return index
}

/**
 * Key of the room whose stops' centre is closest to `from` (the first one
 * without a position). A room's stops share its floor.
 */
function closestRoomKey(groups: Map<string, Placed[]>, from: Here | null) {
  let nextRoom = ''
  let best = Infinity
  for (const [key, roomStops] of groups) {
    const d = from
      ? distance(from, { point: centre(roomStops), levelId: roomStops[0]?.levelId })
      : 0
    if (d < best) [nextRoom, best] = [key, d]
  }
  return nextRoom
}

export function orderStops(
  stops: TourStop[],
  rooms: Room[],
  start: PolygonPoint2D | null,
  /** The start's floor (an entrance's), when the map has several. */
  startLevelId?: string | null,
) {
  const placed = stops.filter((stop): stop is Placed => Boolean(stop.point))
  const unplaced = stops.filter((stop) => !stop.point)

  // A stop outside every zone (e.g. a corridor) is a "room" of its own.
  const groups = new Map<string, Placed[]>()
  for (const stop of placed) {
    const key = roomAt(rooms, stop.point, stop.levelId)?.id ?? `alone:${stop.id}`
    groups.set(key, [...(groups.get(key) ?? []), stop])
  }

  const order: string[] = []
  let here: Here | null = start ? { point: start, levelId: startLevelId } : (placed[0] ?? null)
  while (groups.size) {
    // 2. Closest room.
    const nextRoom = closestRoomKey(groups, here)
    // 3. Closest stop first inside it.
    const left = [...groups.get(nextRoom)!]
    groups.delete(nextRoom)
    while (left.length) {
      const [stop] = left.splice(closestIndex(left, here), 1)
      if (!stop) break // `left` is non-empty here
      order.push(stop.id)
      here = stop
    }
  }
  return [...order, ...unplaced.map((stop) => stop.id)]
}
