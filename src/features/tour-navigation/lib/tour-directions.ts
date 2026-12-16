/**
 * Tour navigation: turns a navmesh route into human directions (rooms entered,
 * doors crossed, turns), without AI. Pure data: `DirectionsBar`, the voice
 * guidance and GPS progress (`use-route-guidance.ts`, `use-tour-navigation.ts`) read it.
 */

import { RIDE_CLIMB } from '@/features/map/lib/levels'
import type { PolygonPoint2D } from '@pascal-app/core'
import {
  floorAtHeight,
  roomAt,
  type Floor,
  type MuseumRooms,
} from '@/features/museums/lib/museum-rooms'

/**
 * Turns a navmesh route into human directions, without AI:
 *
 *   path points → rooms entered → doors crossed → turns → arrival side
 *
 * The route is sampled every `SAMPLE_METRES`, each sample is looked up in the
 * map's rooms on its own floor, and every change of room starts a new step.
 * A change of floor (the route rides a stair or lift, an off-mesh connection
 * whose ends are on different floors) is a step of its own, "take the
 * stairs/lift to …", and the room after it is entered straight on: the
 * visitor's heading is lost on the way. The result is plain
 * data; the UI turns it into localized sentences, the voice guidance speaks
 * the same sentences, and GPS progress picks the step by distance walked.
 */
export type Turn = 'left' | 'right' | 'straight'

export type DirectionStep =
  /** First leg. The visitor's heading is unknown here, so no turn is given. */
  | { kind: 'start'; room: string | null; metres: number; from: number }
  /** Entering another room, optionally through a named door. */
  | { kind: 'enter'; room: string; door: string | null; turn: Turn; metres: number; from: number }
  /** Changing floor by stair or lift (named by the connector nearest the route). */
  | {
      kind: 'floor'
      via: 'stairs' | 'lift'
      to: Floor
      direction: 'up' | 'down'
      from: number
    }
  /** The destination's side relative to the last stretch walked. */
  | { kind: 'arrive'; side: Turn; from: number }

const SAMPLE_METRES = 0.5
/** A door counts as crossed when the room change happens this close to it. */
const DOOR_RADIUS = 2
/** Direction changes smaller than this read as "straight on". */
const STRAIGHT_DEGREES = 30
/** Distance from the end at which the arrival step takes over. */
const ARRIVE_METRES = 2

type Vec3 = [number, number, number]

/**
 * Every half metre along the path, plus the end: its plan position [x, z]
 * (what progress along the route is measured on) and its world height (which
 * floor it is on). A stair or lift ride is one straight segment between two
 * floors, sampled like any other; `boardings` are the indices of the samples
 * where a ride is boarded (its foot, in plan), in order.
 */
export function sampleRoute(path: Vec3[]) {
  const plan: PolygonPoint2D[] = []
  const heights: number[] = []
  const boardings: number[] = []
  for (let index = 1; index < path.length; index++) {
    const a = path[index - 1]
    const b = path[index]
    if (!a || !b) continue
    const [ax, ay, az] = a
    const [bx, by, bz] = b
    const count = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / SAMPLE_METRES))
    if (Math.abs(by - ay) > RIDE_CLIMB) boardings.push(plan.length)
    for (let step = 0; step < count; step++) {
      const t = step / count
      plan.push([ax + (bx - ax) * t, az + (bz - az) * t])
      // A ride stays on its starting floor until it arrives.
      heights.push(t === 0 ? ay : Math.abs(by - ay) > RIDE_CLIMB ? ay : ay + (by - ay) * t)
    }
  }
  const last = path.at(-1)
  if (last) {
    plan.push([last[0], last[2]])
    heights.push(last[1])
  }
  return { plan, heights, boardings }
}

/** Stairs or lift: the kind of connector with an end nearest `point` on floor `levelId`. */
function connectorAt(map: MuseumRooms, levelId: string, point: PolygonPoint2D) {
  let best: { via: 'stairs' | 'lift'; distance: number } | null = null
  for (const { via, ends } of map.connectors ?? []) {
    for (const end of ends) {
      if (end.levelId !== levelId) continue
      const distance = Math.hypot(end.point[0] - point[0], end.point[1] - point[1])
      if (!best || distance < best.distance) best = { via, distance }
    }
  }
  return best?.via ?? 'stairs'
}

/**
 * Left or right when going from direction `a` to direction `b`, seen from
 * above. Plan x grows to the right and z grows towards the bottom of the
 * floor plan, so a negative cross product is a turn to the left.
 */
export function turnBetween(a: PolygonPoint2D, b: PolygonPoint2D): Turn {
  const cross = a[0] * b[1] - a[1] * b[0]
  const dot = a[0] * b[0] + a[1] * b[1]
  const degrees = Math.abs((Math.atan2(cross, dot) * 180) / Math.PI)
  if (degrees < STRAIGHT_DEGREES) return 'straight'
  return cross < 0 ? 'left' : 'right'
}

const direction = (from: PolygonPoint2D, to: PolygonPoint2D): PolygonPoint2D => [
  to[0] - from[0],
  to[1] - from[1],
]

export function buildDirections(
  path: Vec3[] | null,
  map: MuseumRooms,
  /** Plan position of the destination itself (the route ends beside it). */
  target?: PolygonPoint2D | null,
): DirectionStep[] {
  if (!path || path.length < 2) return []
  const { plan: samples, heights, boardings } = sampleRoute(path)
  const floorOf = (index: number) => floorAtHeight(map.floors ?? [], heights[index] ?? 0)

  // 1. Group consecutive samples by floor, then room. Samples outside any room
  // (a gap between zones) stay in the current group instead of starting a step.
  type Leg = {
    room: string | null
    floor: Floor | null
    samples: PolygonPoint2D[]
    from: number
  }
  const legs: Leg[] = []
  samples.forEach((sample, index) => {
    const floor = floorOf(index)
    const room = roomAt(map.rooms, sample, floor?.id)?.name ?? null
    const current = legs.at(-1)
    // A new floor always starts a leg: it is entered straight on, after a
    // floor step (step 2 tells it by its floor differing from the previous).
    if (current && floor && current.floor && floor.id !== current.floor.id) {
      legs.push({ room, floor, samples: [sample], from: index * SAMPLE_METRES })
    } else if (!current || (room && room !== current.room && current.room !== null)) {
      legs.push({ room, floor, samples: [sample], from: index * SAMPLE_METRES })
    } else {
      // The first leg can start outside a room and pick its name up later.
      current.room ??= room
      current.samples.push(sample)
    }
  })

  // 2. One step per leg: the first has no turn, the others name the door
  // closest to where the room changed and the turn made to go through it.
  const steps: DirectionStep[] = legs.flatMap((leg, index): DirectionStep[] => {
    const metres = Math.max(1, Math.round(leg.samples.length * SAMPLE_METRES))
    if (index === 0) return [{ kind: 'start', room: leg.room, metres, from: leg.from }]
    const previous = legs[index - 1]
    const left = previous?.floor
    if (previous && left && leg.floor && left.id !== leg.floor.id) {
      // The step starts where the ride is boarded (the stair's foot, half a
      // metre early for GPS jitter), not where it lands: the ride's plan run
      // is sampled on the floor left, and GPS progress stops at the foot (the
      // stair itself is no walkable surface), so a step at the landing would
      // never come. Without a boarding sample, where the previous leg ended.
      const legStart = Math.round(leg.from / SAMPLE_METRES)
      const boarding = boardings.findLast((index) => index < legStart)
      const boarded =
        (boarding === undefined ? undefined : samples[boarding]) ?? previous.samples.at(-1)!
      const boardedAt =
        boarding === undefined ? leg.from : Math.max(previous.from, boarding * SAMPLE_METRES)
      const floorStep: DirectionStep = {
        kind: 'floor',
        via: connectorAt(map, left.id, boarded),
        to: leg.floor,
        direction: leg.floor.baseY > left.baseY ? 'up' : 'down',
        from: Math.max(previous.from, boardedAt - SAMPLE_METRES),
      }
      // A landing outside every room (a corridor with no zone) has no room
      // to continue into: the floor step alone, then the next room's step.
      if (!leg.room) return [floorStep]
      return [
        floorStep,
        { kind: 'enter', room: leg.room, door: null, turn: 'straight', metres, from: leg.from },
      ]
    }
    const entry = leg.samples[0]
    const previousEntry = previous?.samples[0]
    // Every leg holds at least one sample and `index > 0` has a previous leg.
    if (!previous || !entry || !previousEntry) {
      return [{ kind: 'start', room: leg.room, metres, from: leg.from }]
    }
    const door = map.doors
      .filter((candidate) => !leg.floor || !candidate.levelId || candidate.levelId === leg.floor.id)
      .map((candidate) => ({
        candidate,
        distance: Math.hypot(candidate.point[0] - entry[0], candidate.point[1] - entry[1]),
      }))
      .filter(({ distance }) => distance <= DOOR_RADIUS)
      .sort((a, b) => a.distance - b.distance)[0]?.candidate
    return [
      {
        kind: 'enter',
        room: leg.room ?? '',
        door: door?.name ?? null,
        turn: turnBetween(
          direction(previousEntry, previous.samples.at(-1)!),
          direction(entry, leg.samples.at(-1)!),
        ),
        metres,
        from: leg.from,
      },
    ]
  })

  // 3. Arrival: which side the destination is on, from the last metre walked.
  const end = samples.at(-1)!
  const beforeEnd = samples[Math.max(0, samples.length - 3)] ?? end
  const side =
    target && Math.hypot(target[0] - end[0], target[1] - end[1]) > 0.3
      ? turnBetween(direction(beforeEnd, end), direction(end, target))
      : 'straight'
  // The arrival step takes over once the visitor is ARRIVE_METRES from the end.
  const total = (samples.length - 1) * SAMPLE_METRES
  steps.push({ kind: 'arrive', side, from: Math.max(0, total - ARRIVE_METRES) })
  return steps
}

/** The step a visitor is on after walking `distance` metres along the route. */
export function stepAtDistance(steps: DirectionStep[], distance: number): number {
  let current = 0
  steps.forEach((step, index) => {
    if (step.from <= distance) current = index
  })
  return current
}
