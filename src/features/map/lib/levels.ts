import { getLevelElevations, type AnyNode, type AnyNodeId } from '@pascal-app/core'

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
type ParentLink = { type?: string; parentId?: string | null }

/** The id of the level a node stands on (itself for a level), or null. */
export function levelOf(nodes: Nodes, id: string): string | null {
  let node = nodes[id] as (ParentLink & { id?: string }) | undefined
  let current = id
  while (node && node.type !== 'level') {
    if (!node.parentId) return null
    current = node.parentId
    node = nodes[current] as ParentLink | undefined
  }
  return node ? current : null
}

/** Each level's world floor height, `height` and ordinal (Pascal's stack). */
export function levelElevations(nodes: Nodes) {
  return getLevelElevations(nodes as Record<AnyNodeId, AnyNode>)
}

/**
 * The level whose storey holds world height `y`: the highest floor at or
 * below `y` plus a tolerance (a point on a slab top stands a few centimetres
 * above its level's plane; one in a stairwell belongs to the floor it left
 * until it reaches the next). Null on a map with no levels.
 */
export function levelAtHeight(nodes: Nodes, y: number, tolerance = 0.3): string | null {
  let found: { id: string; baseY: number } | null = null
  let lowest: { id: string; baseY: number } | null = null
  for (const [id, { baseY }] of levelElevations(nodes)) {
    if (!lowest || baseY < lowest.baseY) lowest = { id, baseY }
    if (baseY <= y + tolerance && (!found || baseY > found.baseY)) found = { id, baseY }
  }
  // Below the lowest floor (a pit, a rounding error): the lowest floor.
  return (found ?? lowest)?.id ?? null
}
