'use client'

/**
 * Glue between the map route, directions and GPS: pinned position + GPS offset
 * -> live position -> current step (see `lib/gps.ts`, `lib/live-route.ts`).
 * Used by `use-tour-navigation`.
 */

import { sameStorey } from '@/features/map/lib/levels'
import {
  distanceAlongPath,
  estimatePlanPoint,
  gpsOffsetMetres,
  type GpsFix,
} from '@/features/tour-navigation/lib/gps'
import {
  followRoute,
  nextRide,
  snapToNavMesh,
  startRoute,
  walkOnNavMesh,
  type FollowedRoute,
  type Ride,
} from '@/features/tour-navigation/lib/live-route'
import { floorAtHeight, roomAt, type MuseumRooms } from '@/features/museums/lib/museum-rooms'
import {
  buildDirections,
  type DirectionStep,
  sampleRoute,
  stepAtDistance,
} from '@/features/tour-navigation/lib/tour-directions'
import type { PolygonPoint2D } from '@pascal-app/core'
import type { NavMesh, Vec3 } from 'navcat'
import { useMemo, useState } from 'react'
import type { MuseumRoute } from '../components/MuseumMap'

/**
 * Glue between the map's route, the directions and GPS:
 *
 *   pinned position (from MuseumMap: `at`, else the entrance)
 *     + GPS offset since that pin → estimate on the plan
 *   estimate → snapped onto the navmesh → live position (the avatar)
 *   live position → moves along the route's corridor; blocked → new route
 *   route → direction steps; live position along it → the current step
 *
 * The anchor (pinned point + the GPS fix taken there) resets whenever the pin
 * changes, so every QR scan, "set as my position", arrival or completed stop
 * cancels the GPS drift collected so far and puts the avatar back on the pin.
 * See `src/features/tour-navigation/lib/live-route.ts` for the pinned/live split.
 *
 * Floors: GPS can't tell them apart, so the visitor stays on the pin's floor
 * until they say they took the stair or lift ahead (`confirmFloor`, the
 * "I'm on floor N" button; the walk simulator and a QR scan confirm by
 * themselves). Confirming relays the anchor to where the ride arrives, as a
 * pin would but without changing the URL: the avatar stands there, GPS drift
 * counts from there, and the route goes on from that floor. Never guessed
 * from the live position: a wrong floor confuses more than one tap.
 */
export function useRouteGuidance({
  route,
  rooms,
  fix,
  startPoint,
  anchorScope = '',
  navMesh = null,
}: {
  route: MuseumRoute | null
  rooms: MuseumRooms
  fix: GpsFix | null
  /** Confirmed work, even when free navigation has no destination/route yet. */
  startPoint?: PolygonPoint2D | null
  /** Changing GPS source or confirming a different work resets its reference fix. */
  anchorScope?: string
  /** The navmesh the route was found on: live positions stay on it. */
  navMesh?: NavMesh | null
}) {
  // Prefer the map's reachable pinned point; use the work's centre only
  // while no navmesh route/start has been resolved yet. An entrance only
  // guessed to preview the route is no pin: GPS never anchors on a guess.
  // A ride confirmed since the pin: the anchor moves to where it arrives.
  // Cleared by a new pin (`anchorScope`: another `at`, GPS source or museum),
  // not by a new destination: a visitor who rode upstairs and then asks for
  // the toilets is still upstairs. A string, so a page refresh
  // (TranslationPending), which rebuilds an equal route as a new object,
  // keeps it too.
  const [relay, setRelay] = useState<{ scope: string; at: Vec3 } | null>(null)
  const relayed = relay && relay.scope === anchorScope ? relay.at : null
  const pinned = relayed ?? (route ? route.position : null)
  const fallback = route ? null : (startPoint ?? null)
  const pin: PolygonPoint2D | null = pinned ? [pinned[0], pinned[2]] : fallback
  const estimate = useGpsEstimate(pin, fix, `${anchorScope}:${relayed?.join(',') ?? ''}`)
  const position = useLivePosition(estimate, relayed ?? route?.start ?? null, navMesh)
  // The map route's identity by value (`useRouteKey`): a refresh that
  // rebuilds an equal route keeps the corridor walked so far.
  const key = useRouteKey(route)
  const path = useActivePath(route, key, position ?? relayed, navMesh)
  const live = position ?? relayed ?? route?.start ?? null
  /** The stair or lift the visitor is heading for on their floor, if any. */
  const ride: Ride | null = path.full && live ? nextRide(path.full, live) : null

  const steps = useMemo(
    () => buildDirections(path.full, rooms, route?.target, path.rides),
    [path.full, rooms, route?.target, path.rides],
  )
  // One sampling for both: plan positions and the height (floor) of each.
  const {
    plan: samples,
    heights,
    along,
    riding,
  } = useMemo(() => sampleRoute(path.full ?? []), [path.full])
  // Only the visitor's floor: the route may pass under or over them.
  // The room each sample is in, to match the visitor only to the route in
  // the room they stand in: the closest point on the plan can lie behind a
  // wall (the far side of a closed door the route goes round), a stretch
  // they haven't walked yet, or one they have long left.
  const sampleRooms = useMemo(
    () =>
      samples.map(
        (sample, index) =>
          roomAt(rooms.rooms, sample, floorAtHeight(rooms.floors ?? [], heights[index] ?? 0)?.id)
            ?.id ?? null,
      ),
    [samples, heights, rooms],
  )
  const visitorRoom = live
    ? (roomAt(rooms.rooms, [live[0], live[2]], floorAtHeight(rooms.floors ?? [], live[1])?.id)
        ?.id ?? null)
    : null
  // Off the route's rooms (or in none), anywhere on the visitor's floor.
  const inRoom = visitorRoom !== null && sampleRooms.includes(visitorRoom)
  const progress =
    live && samples.length > 1 && (position || relayed)
      ? distanceAlongPath(
          samples,
          [live[0], live[2]],
          (index) =>
            sameStorey(heights[index] ?? live[1], live[1]) &&
            (!inRoom || sampleRooms[index] === visitorRoom) &&
            // Not a ride itself: a stair's run, sampled on the floor it
            // leaves, lies on the plan over a floor nobody walks it on.
            !riding[index - 1],
          along,
        )
      : null
  const gpsStep = progress ? stepAtDistance(steps, progress.distance) : null

  // The shown step: GPS moves it when progress passes a step, the arrows move
  // it by hand, and a new path starts again from where GPS puts the visitor
  // on it (the first step without GPS). Both are reactions to a change (new
  // steps, new GPS step), tracked by remembering the last value seen, again
  // during render instead of in effects.
  const [current, setCurrent] = useState(gpsStep ?? 0)
  const [seen, setSeen] = useState({ steps, gpsStep })
  if (seen.steps !== steps) {
    setSeen({ steps, gpsStep })
    setCurrent(gpsStep ?? 0)
  } else if (seen.gpsStep !== gpsStep) {
    setSeen({ steps, gpsStep })
    if (gpsStep !== null) setCurrent(gpsStep)
  }

  return {
    steps,
    current: Math.min(current, Math.max(0, steps.length - 1)),
    setCurrent,
    /** Where the GPS puts the visitor on the plan [x, z], before snapping. */
    estimate,
    /** The live position (the avatar): the pin until GPS moves it. */
    position: live,
    /** The stair or lift ride ahead on the visitor's floor (its floor step's button). */
    ride,
    /**
     * The visitor took `ride` (the floor step's "I'm on floor N", or the
     * simulator arriving at its start): they now stand where it arrives.
     */
    confirmFloor: () => {
      if (ride) setRelay({ scope: anchorScope, at: ride.end })
    },
    /**
     * Whether `step` is the floor step of `ride`, the only one whose "I'm on
     * floor N" `confirmFloor` can honour: a later floor step read ahead
     * names another floor than where `ride` arrives.
     */
    confirms: (step: DirectionStep) =>
      step.kind === 'floor' &&
      !!ride &&
      floorAtHeight(rooms.floors ?? [], ride.end[1])?.id === step.to.id,
    /** The route still ahead of the live position (what the map draws). */
    path: path.ahead,
    /**
     * The simulator's walk, slid along walls: the offset actually walked
     * from the live position, so the fake GPS never passes through a wall.
     */
    walk: (east: number, north: number) => {
      const from = live
      if (!navMesh || !from) return { east, north }
      const walked = walkOnNavMesh(navMesh, from, east, north)
      // The simulator knows when it reaches the stair or lift: it rides it.
      const [x, z] = [from[0] + walked.east, from[2] - walked.north]
      if (ride && Math.hypot(x - ride.start[0], z - ride.start[2]) < RIDE_REACH) {
        setRelay({ scope: anchorScope, at: ride.end })
      }
      return walked
    },
  }
}

/**
 * A route's identity by its values (pin, ends, path), the same across
 * refreshes that rebuild an equal route; '' without one.
 */
function useRouteKey(route: MuseumRoute | null) {
  return useMemo(
    () =>
      route
        ? JSON.stringify([route.position, route.start, route.end, route.confirmed, route.path])
        : '',
    [route],
  )
}

/**
 * Where the visitor is on the plan: the confirmed start moved by how far the
 * GPS has drifted since the fix taken there (the anchor). Null without a
 * start, a fix, or before the anchor is taken.
 */
function useGpsEstimate(start: PolygonPoint2D | null, fix: GpsFix | null, anchorScope: string) {
  const startKey = start ? `${anchorScope}:${start.join(',')}` : null
  const [anchor, setAnchor] = useState<{ key: string; fix: GpsFix } | null>(null)
  // Take the anchor fix at a new confirmed start (or at the first fix after it).
  // Adjusted during render (React's pattern for state derived from changing
  // inputs) rather than in an effect, which would render once with a stale
  // anchor first. Each branch makes its own condition false, so it settles.
  if (startKey && fix && anchor?.key !== startKey) setAnchor({ key: startKey, fix })
  else if (!fix && anchor) setAnchor(null)
  if (!start || !fix || anchor?.key !== startKey) return null
  return estimatePlanPoint(start, gpsOffsetMetres(anchor.fix, fix))
}

/**
 * The estimate as a point the avatar can stand on: snapped onto the navmesh
 * at the pin's floor height (the confirmed floor's, after a ride). Without a navmesh (tests, a map without one) it
 * stays where the GPS puts it; with no walkable point near, on the pin.
 */
function useLivePosition(
  estimate: PolygonPoint2D | null,
  pin: Vec3 | null,
  navMesh: NavMesh | null,
) {
  const [x, z] = estimate ?? [Number.NaN, Number.NaN]
  const floor = pin?.[1] ?? 0
  return useMemo((): Vec3 | null => {
    if (Number.isNaN(x)) return null
    if (!navMesh) return [x, floor, z]
    return snapToNavMesh(navMesh, [x, z], floor) ?? pin
  }, [x, z, floor, navMesh, pin])
}

/** Metres from a stair's foot or a lift's doors at which the simulator rides it. */
const RIDE_REACH = 1

/**
 * Metres (in plan) the live position must be from the destination before a
 * visitor pinned at it counts as having walked away and gets directions back.
 */
const AWAY_FROM_DESTINATION = 1.5

/**
 * The route being followed and the line still ahead of the live position
 * (see `src/features/tour-navigation/lib/live-route.ts`). It starts as the map's route from the pin;
 * each live position moves its corridor along, and one that can't be
 * reached along the surface searches a new route from there. A new pin or
 * destination (a new map route, told by `key`) starts over from the map's
 * route; an equal route rebuilt by a refresh goes on where it was.
 */
function useActivePath(
  route: MuseumRoute | null,
  key: string,
  position: Vec3 | null,
  navMesh: NavMesh | null,
) {
  const [active, setActive] = useState<{
    key: string | null
    navMesh: NavMesh | null
    followed: FollowedRoute | null
  }>({ key: null, navMesh: null, followed: null })
  let followed = active.followed
  // A new navmesh starts over too: a corridor is a list of one navmesh's
  // polygons, meaningless on another (the wheelchair route switched on
  // arrives a render before the map's route found on it).
  if (active.key !== key || active.navMesh !== navMesh) {
    followed =
      navMesh && route?.start && route.end ? startRoute(navMesh, route.start, route.end) : null
    setActive({ key, navMesh, followed })
  }
  // No route from the pin (pinned at the destination itself: a QR scanned at
  // the next stop) but the visitor has walked away from it: guide them back
  // from where they are now. Set once; from then on the corridor follows.
  if (
    !followed &&
    navMesh &&
    position &&
    route?.end &&
    Math.hypot(position[0] - route.end[0], position[2] - route.end[2]) > AWAY_FROM_DESTINATION
  ) {
    const back = startRoute(navMesh, position, route.end)
    if (back) {
      followed = back
      setActive({ key, navMesh, followed })
    }
  }
  const next =
    navMesh && followed && position && route?.end
      ? followRoute(navMesh, followed, route.end, position)
      : null
  // Kept in state, adjusted during render like the anchor above: the next
  // render follows on from where this one got to, so it settles at once. A
  // route searched again (new points) is kept even from the same spot:
  // otherwise every render would search it again, each time with new
  // points, new directions and one more render.
  if (
    next &&
    followed &&
    (next.route.points !== followed.points ||
      next.route.from.some((value, index) => value !== followed.from[index]))
  ) {
    setActive({ key, navMesh, followed: next.route })
  }
  const full = next?.route.points ?? followed?.points ?? route?.path ?? null
  // The labels of the same points: from the route `full` was taken from.
  const rides = next?.route.rides ?? followed?.rides ?? route?.rides ?? null
  return { full, rides, ahead: next?.ahead ?? full }
}
