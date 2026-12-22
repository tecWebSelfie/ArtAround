import {
  computeSegmentTransforms,
  ElevatorNode,
  findLevelAboveId,
  resolveElevatorLevels,
  rotateXZ,
  StairNode,
  type AnyNode,
  type BuildingNode,
  type StairSegmentNode,
} from '@pascal-app/core'
import { addOffMeshConnection, OffMeshConnectionDirection, type NavMesh, type Vec3 } from 'navcat'
import { levelElevations, levelOf, SLAB_TOP } from '@/features/map/lib/levels'

/**
 * How the visitor navmeshes cross floors: every stair and every lift is a
 * navcat off-mesh connection, from the floor it leaves to the floor it
 * reaches. No flight is walkable geometry (`map-nav-geometry.ts` leaves them
 * out), so the floors are islands of one stacked mesh that only these
 * connections join. This is how Pascal's own circulation graph models them
 * (a stair edge from foot to head, lift edges between landings), and it keeps
 * the navmesh free of the step geometry's fragile numbers: a flight joins its
 * floors whatever its risers, and the wheelchair mesh simply gets no stair
 * connections. Ramps stay real geometry (wheelchairs use them).
 *
 * A route then crosses a floor at an off-mesh point (`StraightPathPointFlags
 * .OFFMESH` in navcat's results), the one place directions say "take the
 * stairs/lift", and the flag tells which. The connections live inside the
 * mesh they were added to and are saved with it (`offMeshConnections` in
 * `navmesh.schema.json`), so every generation of a mesh adds them again,
 * after its surfaces are built: navcat snaps each end to the polygons present
 * at that moment.
 */

/**
 * Off-mesh connection flags, so a query filter can leave one kind out ("avoid
 * the lift"). Walkable polygons carry flag 1 (navcat's solo preset); the
 * default filter accepts any non-zero flag.
 */
export const LIFT_FLAG = 4
export const STAIR_FLAG = 8
/** navcat areas of the two kinds (walkable polygons are area 0). */
const LIFT_AREA = 5
const STAIR_AREA = 6

/** Which kind of connection a navcat area is, or null for a walkable polygon. */
export function connectionVia(area: number): 'stairs' | 'lift' | null {
  if (area === LIFT_AREA) return 'lift'
  return area === STAIR_AREA ? 'stairs' : null
}

/**
 * How far out a connection's end stands from what it joins: in front of a
 * lift's doors, as Pascal's circulation graph places its landings
 * (`LIFT_PROBE`, not exported), and before a flight's first step and after
 * its last, clear of the stair's footprint, which stays an obstacle.
 */
const PROBE = 0.5
/**
 * Snap radius of each end: well under half a storey, so an end never lands on
 * the floor above or below, and wide enough to find the floor once the walls'
 * clearance is taken off.
 */
const END_RADIUS = 0.5
type Nodes = Readonly<Record<string, unknown>>
type FloorStop = { levelId: string; position: Vec3 }

/**
 * A building-local [x, z] in world space (levels stack in y only). `parentId`
 * is the building or, in older saves, a level of it (Pascal's
 * `getBuildingLevels`): walked up to the building either way.
 */
function inBuilding(nodes: Nodes, parentId: string | null | undefined, x: number, z: number) {
  let building = parentId ? (nodes[parentId] as BuildingNode | undefined) : undefined
  while (building && building.type !== 'building')
    building = building.parentId
      ? (nodes[building.parentId] as BuildingNode | undefined)
      : undefined
  const [bx, , bz] = building?.position ?? [0, 0, 0]
  const [wx, wz] = rotateXZ(x, z, building?.rotation?.[1] ?? 0)
  return [bx + wx, bz + wz] as const
}

/** The landing in front of each floor every lift of `nodes` serves visitors, bottom to top. */
export function liftLandings(nodes: Nodes) {
  const all = nodes as Record<string, AnyNode>
  return Object.values(all).flatMap((node) => {
    // Type first: a zod parse of every node of the map is the costly part.
    if (node.type !== 'elevator') return []
    const parsed = ElevatorNode.safeParse(node)
    if (!parsed.success) return []
    const lift = parsed.data
    // The door side is the shaft's local −Z face.
    const reach = (lift.shaftDepth ?? lift.depth) / 2 + lift.shaftWallThickness + PROBE
    const [ox, oz] = rotateXZ(0, -reach, lift.rotation)
    const [x, z] = inBuilding(nodes, lift.parentId, lift.position[0] + ox, lift.position[2] + oz)
    // Only the stops the cab makes for visitors: a director can close one
    // (`disabledLevelIds`) or keep it for staff (`serviceOnlyLevelIds`) in
    // Pascal's elevator panel, as Pascal's own dispatch honours. The public
    // stops left are joined to each other directly.
    const closed = new Set([...lift.disabledLevelIds, ...lift.serviceOnlyLevelIds])
    const landings: FloorStop[] = resolveElevatorLevels(lift, all)
      .entries.filter(({ id }) => !closed.has(id))
      .map(({ id, baseY }) => ({ levelId: id, position: [x, baseY + SLAB_TOP, z] }))
    return landings.length > 1 ? [{ landings }] : []
  })
}

/**
 * Where each straight stair of `nodes` is entered and left: just before its
 * first step on the floor it leaves (`fromLevelId`, else its own level) and
 * just past its last on the floor it reaches (`toLevelId`, else the next one
 * up). Curved and spiral stairs are not supported yet.
 */
export function stairEnds(nodes: Nodes) {
  const elevations = levelElevations(nodes)
  return Object.values(nodes).flatMap((node) => {
    if ((node as { type?: string }).type !== 'stair') return []
    const parsed = StairNode.safeParse(node)
    if (!parsed.success || (parsed.data.stairType ?? 'straight') !== 'straight') return []
    const stair = parsed.data
    const from = stair.fromLevelId ?? levelOf(nodes, stair.id)
    const to = stair.toLevelId ?? (from ? findLevelAboveId(from, elevations) : null)
    const bottom = from ? elevations.get(from) : undefined
    const top = to ? elevations.get(to) : undefined
    if (!from || !to || !bottom || !top || from === to) return []
    const segments = stair.children
      .map((id) => nodes[id] as StairSegmentNode | undefined)
      .filter((segment): segment is StairSegmentNode => segment?.type === 'stair-segment')
    const transforms = computeSegmentTransforms(segments)
    const last = segments.at(-1)
    const [firstAt, lastAt] = [transforms[0], transforms.at(-1)]
    if (!last || !firstAt || !lastAt) return []
    // A point of a segment's own frame (z along its run) in world x/z.
    const place = (at: typeof firstAt, z: number) => {
      const [dx, dz] = rotateXZ(0, z, at.rotation)
      const [sx, sz] = rotateXZ(at.position[0] + dx, at.position[2] + dz, stair.rotation)
      return inBuilding(nodes, bottom.buildingId, stair.position[0] + sx, stair.position[2] + sz)
    }
    const [footX, footZ] = place(firstAt, -PROBE)
    const [headX, headZ] = place(lastAt, last.length + PROBE)
    const foot: FloorStop = { levelId: from, position: [footX, bottom.baseY + SLAB_TOP, footZ] }
    const head: FloorStop = { levelId: to, position: [headX, top.baseY + SLAB_TOP, headZ] }
    return [{ foot, head }]
  })
}

function connect(navMesh: NavMesh, start: Vec3, end: Vec3, flags: number, area: number) {
  const id = addOffMeshConnection(navMesh, {
    start,
    end,
    radius: END_RADIUS,
    direction: OffMeshConnectionDirection.BIDIRECTIONAL,
    flags,
    area,
  })
  return navMesh.offMeshConnectionAttachments[id] ? 1 : 0
}

/**
 * Joins the floors of `nodes` in `navMesh` (call it on each freshly generated
 * mesh): every lift ride between consecutive stops and, unless `stairs` is
 * false (the wheelchair mesh), every stair. Returns how many of each were
 * attached: an end with no floor around it (a wall, a hole) leaves its
 * connection unattached, and the floors unjoined there.
 */
export function addFloorConnections(navMesh: NavMesh, nodes: Nodes, { stairs = true } = {}) {
  let lifts = 0
  for (const { landings } of liftLandings(nodes)) {
    for (let index = 1; index < landings.length; index++) {
      lifts += connect(
        navMesh,
        landings[index - 1]!.position,
        landings[index]!.position,
        LIFT_FLAG,
        LIFT_AREA,
      )
    }
  }
  let flights = 0
  if (stairs) {
    for (const { foot, head } of stairEnds(nodes)) {
      flights += connect(navMesh, foot.position, head.position, STAIR_FLAG, STAIR_AREA)
    }
  }
  return { lifts, stairs: flights }
}
