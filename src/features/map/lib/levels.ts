import {
  findLevelAncestorId,
  getLevelElevations,
  type AnyNode,
  type AnyNodeId,
} from '@pascal-app/core'

/**
 * Floors of a stored museum map, read without mounting Pascal: the primitives
 * multi-floor navigation is built on (which floor a node stands on, which
 * floor a world height falls in). Pascal stores no floor height: a level's
 * floor is computed from the stack (`getLevelElevations`: levels sorted by
 * their `level` ordinal, each `height` high, 2.5 m when absent), and a
 * level's children are level-local, so a node's world Y is its level's
 * `baseY` plus its own.
 */

type Nodes = Readonly<Record<string, unknown>>

/** The id of the level a node stands on (itself for a level), or null: Pascal's own walk. */
export function levelOf(nodes: Nodes, id: string): string | null {
  return findLevelAncestorId(id as AnyNodeId, nodes as Record<string, AnyNode>)
}

/**
 * The one rule for "only what stands on this floor": a predicate on an
 * item's level id (a room's, a work's, a node's `levelOf`). No floor chosen
 * (`levelId` null) matches everything, and so does an item with no level (a
 * hand-built single-floor map), so callers never special-case either. Pair it
 * with `onLevelAt` (`museum-rooms`) for world positions, which carry a height
 * instead of a level.
 */
export function onLevel(levelId: string | null | undefined) {
  return (itemLevel: string | null | undefined) =>
    levelId == null || itemLevel == null || itemLevel === levelId
}

/** Each level's world floor height, `height` and ordinal (Pascal's stack). */
export function levelElevations(nodes: Nodes) {
  return getLevelElevations(nodes as Record<AnyNodeId, AnyNode>)
}

/** A slab's walking surface stands this far above its level (Pascal's default elevation). */
export const SLAB_TOP = 0.05

/**
 * How far above a floor's plane a point still counts as below it when telling
 * floors by height (`floorAtHeight`): a point on a slab top stands a few
 * centimetres up, and one in a stairwell belongs to the floor it left until
 * it reaches the next.
 */
export const FLOOR_TOLERANCE = 0.3

/**
 * The height (metres) two consecutive route points must differ by to lie on
 * different floors: the segment between them is a stair or lift ride (an
 * off-mesh connection), not a walk. One threshold for progress, directions,
 * ride detection and route ranking, so they always agree.
 */
export const RIDE_CLIMB = 1

/**
 * Metres walked between two rides below which they are one ride: a lift is
 * one off-mesh connection per pair of consecutive floors, so a ride past a
 * floor arrives there and boards again in front of the same doors. The
 * directions tell it as one ride and the visitor confirms it once
 * (`buildDirections`, `routeRides`). A stair to stair walk between two
 * offset flights is longer and stays two rides.
 */
export const RIDE_THROUGH = 1.5

/**
 * Whether two heights lie on the same floor (`RIDE_CLIMB`): the one test
 * every caller uses, so none drifts to `<` where the others say `<=`. It
 * holds while floors stand more than a metre apart (Pascal's default is
 * 2.5 m) and nothing walkable climbs a metre within a floor: Pascal has no
 * ramp node and the navmesh climbs at most a step. Ramps would need it
 * revisited (scripts/museum-maps/pinacoteca.ts notes the one still to add).
 */
export function sameStorey(a: number, b: number): boolean {
  return Math.abs(a - b) <= RIDE_CLIMB
}
