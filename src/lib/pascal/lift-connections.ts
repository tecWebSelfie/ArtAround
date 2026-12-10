import {
  ElevatorNode,
  resolveElevatorLevels,
  rotateXZ,
  type AnyNode,
  type BuildingNode,
} from '@pascal-app/core'
import { addOffMeshConnection, OffMeshConnectionDirection, type NavMesh, type Vec3 } from 'navcat'

/**
 * Lifts in the visitor navmeshes. A lift is no walkable surface (Pascal's own
 * walkthrough collider skips it too, see `nav-geometry.ts`): the floors it
 * serves are joined by navcat off-mesh connections, one between each pair of
 * consecutive stops, from landing to landing. Routes then cross floors by
 * lift for wheelchairs (whose mesh has no stairs) and for walkers when it is
 * shorter. The connections live inside the mesh they were added to and are
 * saved with it (`offMeshConnections` in `navmesh.schema.json`), so every
 * generation of a mesh adds them again, after the surfaces are built: navcat
 * snaps each end to the polygons present at that moment.
 */

/**
 * Off-mesh connection flag of a lift ride, so a query filter can leave lifts
 * out ("avoid the lift"). Walkable polygons carry flag 1 (navcat's solo
 * preset); the default filter accepts any non-zero flag.
 */
export const LIFT_FLAG = 4
/** navcat area of a lift ride (walkable polygons are area 0). */
export const LIFT_AREA = 5

/**
 * How far in front of the shaft a landing is, as Pascal's circulation graph
 * places it (`LIFT_PROBE` in `agent-operations/circulation-graph.js`, not
 * exported): half the shaft, its front wall and half a metre.
 */
const LIFT_PROBE = 0.5
/**
 * Snap radius of each end: well under half a storey, so an end never lands on
 * the floor above or below, and wide enough for the landing to find the floor
 * in front of the doors once the walls' clearance is taken off.
 */
const LANDING_RADIUS = 0.5
/** A slab's walking surface stands this far above its level (Pascal's default). */
const SLAB_TOP = 0.05

export type LiftLanding = { levelId: string; position: Vec3 }

/** The landing in front of each served floor of every lift of `nodes`, bottom to top. */
export function liftLandings(nodes: Readonly<Record<string, unknown>>) {
  const all = nodes as Record<string, AnyNode>
  return Object.values(all).flatMap((node) => {
    const parsed = ElevatorNode.safeParse(node)
    if (!parsed.success) return []
    const lift = parsed.data
    const building = lift.parentId ? (all[lift.parentId] as BuildingNode | undefined) : undefined
    const [bx, , bz] = building?.position ?? [0, 0, 0]
    const turn = building?.rotation?.[1] ?? 0
    // The door side is the shaft's local −Z face.
    const reach = (lift.shaftDepth ?? lift.depth) / 2 + lift.shaftWallThickness + LIFT_PROBE
    const [ox, oz] = rotateXZ(0, -reach, lift.rotation)
    const [x, z] = rotateXZ(lift.position[0] + ox, lift.position[2] + oz, turn)
    const landings: LiftLanding[] = resolveElevatorLevels(lift, all).entries.map(
      ({ id, baseY }) => ({ levelId: id, position: [bx + x, baseY + SLAB_TOP, bz + z] }),
    )
    return landings.length > 1 ? [{ liftId: lift.id, landings }] : []
  })
}

/**
 * Joins the floors of every lift of `nodes` in `navMesh` (call it on each
 * freshly generated mesh). Returns how many rides were connected: a landing
 * with no floor in front of it (a wall, a hole) leaves its ride unconnected.
 */
export function addLiftConnections(navMesh: NavMesh, nodes: Readonly<Record<string, unknown>>) {
  let connected = 0
  for (const { landings } of liftLandings(nodes)) {
    for (let index = 1; index < landings.length; index++) {
      const id = addOffMeshConnection(navMesh, {
        start: landings[index - 1]!.position,
        end: landings[index]!.position,
        radius: LANDING_RADIUS,
        direction: OffMeshConnectionDirection.BIDIRECTIONAL,
        flags: LIFT_FLAG,
        area: LIFT_AREA,
      })
      if (navMesh.offMeshConnectionAttachments[id]) connected++
    }
  }
  return connected
}
