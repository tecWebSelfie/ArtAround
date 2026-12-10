import {
  computeSegmentTransforms,
  DoorNode,
  resolveElevatorServiceLevelIds,
  rotateXZ,
  stairFootprintAABB,
  type AnyNode,
  type BuildingNode,
  type ElevatorNode,
  type StairNode,
  type StairSegmentNode,
} from '@pascal-app/core'
import { BoxGeometry, BufferGeometry, Mesh, Shape, ShapeGeometry, Vector2 } from 'three'
import { isDoorOpen } from './doors'
import { levelElevations, levelOf } from './levels'

/**
 * The navigation geometry of a stored map, computed from its nodes without
 * mounting Pascal: what the seed feeds navcat, where no browser builds the
 * real meshes (the editor saves its navmeshes from the mounted scene instead,
 * `nav-geometry.ts`). It approximates Pascal's meshes with what a visitor
 * walks on and bumps into, floor by floor:
 *
 * - slabs: their walking surface, at their level's height plus `elevation`,
 *   cut where a stair arrives (`slabOpeningMode: 'destination'`) or a lift
 *   shaft passes (every served floor but the lowest), as Pascal's
 *   `StairOpeningSystem`/`ElevatorOpeningSystem` cut them on the client;
 * - walls: boxes, open only where a door stands open (a closed door is an
 *   obstacle, as in the editor's navmesh, `doors.ts`);
 * - straight stairs: one solid box per step, each riser `height / stepCount`
 *   of its flight, so navcat climbs them as real steps (risers above the
 *   pedestrian climb leave the floors unjoined, as they should);
 * - blocks: their bounding box.
 *
 * Lifts add no geometry: `addLiftConnections` joins their floors afterwards.
 * Items are left out (a work is a small obstacle the visitor walks up to).
 */

type Nodes = Readonly<Record<string, unknown>>
type Box = { minX: number; minZ: number; maxX: number; maxZ: number }

/** A slab's walking surface stands this far above its level when unset (Pascal's default). */
const DEFAULT_SLAB_ELEVATION = 0.05

function nodesOfType<T>(nodes: Nodes, type: string) {
  return Object.values(nodes).filter((node) => (node as { type?: string }).type === type) as T[]
}

/** A flat surface over `polygon` ([x, z] points) with `holes`, facing up at height `y`. */
function surface(polygon: [number, number][], holes: [number, number][][], y: number) {
  // A shape lies in x/y: plot z as −y, so turning it flat (−90° about x) faces it up.
  const shape = new Shape(polygon.map(([x, z]) => new Vector2(x, -z)))
  for (const hole of holes) shape.holes.push(new Shape(hole.map(([x, z]) => new Vector2(x, -z))))
  return new ShapeGeometry(shape).rotateX(-Math.PI / 2).translate(0, y, 0)
}

const rectangle = ({ minX, minZ, maxX, maxZ }: Box): [number, number][] => [
  [minX, minZ],
  [maxX, minZ],
  [maxX, maxZ],
  [minX, maxZ],
]

/** The plan outline of a lift's shaft, walls included, in its building's frame. */
function shaftOutline(lift: ElevatorNode): [number, number][] {
  const halfWidth = (lift.shaftWidth ?? lift.width) / 2 + lift.shaftWallThickness
  const halfDepth = (lift.shaftDepth ?? lift.depth) / 2 + lift.shaftWallThickness
  return (
    [
      [-halfWidth, -halfDepth],
      [halfWidth, -halfDepth],
      [halfWidth, halfDepth],
      [-halfWidth, halfDepth],
    ] as const
  ).map(([x, z]) => {
    const [dx, dz] = rotateXZ(x, z, lift.rotation)
    return [lift.position[0] + dx, lift.position[2] + dz]
  })
}

/** One box per step (and per landing) of a straight stair, in its level's frame. */
function stairSteps(stair: StairNode, nodes: Nodes, baseY: number) {
  const segments = stair.children
    .map((id) => nodes[id] as StairSegmentNode | undefined)
    .filter((segment): segment is StairSegmentNode => segment?.type === 'stair-segment')
  const transforms = computeSegmentTransforms(segments)
  return segments.flatMap((segment, index) => {
    const transform = transforms[index]
    if (!transform || segment.visible === false) return []
    const below = transform.position[1]
    // A landing is one step as long as itself, flush with the flight's top.
    const steps = segment.segmentType === 'landing' ? 1 : Math.max(1, segment.stepCount)
    const riser = segment.segmentType === 'landing' ? 0 : segment.height / steps
    const going = segment.length / steps
    return Array.from({ length: steps }, (_, step) => {
      // Filled to the floor, as Pascal draws a `fillToFloor` stair.
      const top = below + (segment.segmentType === 'landing' ? 0.0001 : (step + 1) * riser)
      return new BoxGeometry(segment.width, top, going)
        .translate(0, top / 2, (step + 0.5) * going)
        .rotateY(transform.rotation)
        .translate(transform.position[0], 0, transform.position[2])
        .rotateY(stair.rotation)
        .translate(stair.position[0], baseY, stair.position[2])
    })
  })
}

/** Wall boxes, open where a door stands open. */
function wallBoxes(nodes: Nodes, levelId: string, baseY: number, storey: number) {
  const doors = Object.values(nodes).flatMap((node) => {
    const door = DoorNode.safeParse(node)
    return door.success ? [door.data] : []
  })
  return nodesOfType<AnyNode>(nodes, 'wall').flatMap((wall) => {
    if (wall.type !== 'wall' || wall.parentId !== levelId || wall.visible === false) return []
    const { start, end, thickness = 0.2 } = wall
    const height = Math.min(wall.height ?? storey, storey)
    const [dx, dz] = [end[0] - start[0], end[1] - start[1]]
    const length = Math.hypot(dx, dz)
    const gaps = doors
      .filter((door) => door.wallId === wall.id && isDoorOpen(door))
      .map((door) => [door.position[0] - door.width / 2, door.position[0] + door.width / 2])
      .sort(([a], [b]) => a! - b!)
    const boxes: BufferGeometry[] = []
    let from = 0
    for (const [gapStart, gapEnd] of [...gaps, [length, length]]) {
      if (gapStart! - from > 0.01) {
        const middle = (from + gapStart!) / 2 / length
        boxes.push(
          new BoxGeometry(gapStart! - from, height, thickness)
            // Box length runs along x; turn it onto the wall's direction.
            .rotateY(Math.atan2(-dz, dx))
            .translate(start[0] + dx * middle, baseY + height / 2, start[1] + dz * middle),
        )
      }
      from = Math.max(from, gapEnd!)
    }
    return boxes
  })
}

/** The navigation meshes of `nodes`, in world space (see the module comment). */
export function mapNavigationMeshes(nodes: Nodes): Mesh[] {
  const elevations = levelElevations(nodes)
  const ordinalOf = (levelId: string | null | undefined) =>
    levelId ? elevations.get(levelId)?.ordinal : undefined
  const stairs = nodesOfType<StairNode>(nodes, 'stair')
  const lifts = nodesOfType<ElevatorNode>(nodes, 'elevator')

  // Holes each level's slabs get: stairs arriving at or passing through it,
  // lift shafts on every served floor above the lowest.
  const holesOf = (levelId: string) => {
    const ordinal = ordinalOf(levelId)!
    const stairHoles = stairs.flatMap((stair) => {
      if (stair.slabOpeningMode !== 'destination') return []
      const from = ordinalOf(stair.fromLevelId ?? levelOf(nodes, stair.id))
      const to = ordinalOf(stair.toLevelId)
      if (from === undefined || to === undefined || !(from < ordinal && ordinal <= to)) return []
      const box = stairFootprintAABB(stair, nodes as Record<string, AnyNode>)
      return box ? [rectangle(box)] : []
    })
    const shaftHoles = lifts.flatMap((lift) => {
      const served = resolveElevatorServiceLevelIds(lift, nodes as Record<string, AnyNode>)
      return served.indexOf(levelId) > 0 ? [shaftOutline(lift)] : []
    })
    return [...stairHoles, ...shaftHoles]
  }

  const geometries: BufferGeometry[] = []
  for (const [levelId, { baseY, height, buildingId }] of elevations) {
    const building = buildingId ? (nodes[buildingId] as BuildingNode | undefined) : undefined
    const local: BufferGeometry[] = []
    const holes = holesOf(levelId)
    for (const slab of nodesOfType<AnyNode>(nodes, 'slab')) {
      if (slab.type !== 'slab' || slab.parentId !== levelId || slab.visible === false) continue
      const top = baseY + (slab.elevation ?? DEFAULT_SLAB_ELEVATION)
      local.push(surface(slab.polygon, [...slab.holes, ...holes], top))
    }
    local.push(...wallBoxes(nodes, levelId, baseY, height))
    for (const stair of stairs) {
      if (levelOf(nodes, stair.id) !== levelId) continue
      if ((stair.stairType ?? 'straight') !== 'straight') continue
      local.push(...stairSteps(stair, nodes, baseY + DEFAULT_SLAB_ELEVATION))
    }
    for (const block of nodesOfType<AnyNode>(nodes, 'block')) {
      if (block.type !== 'block' || levelOf(nodes, block.id) !== levelId) continue
      // Box topologies are centred on x/z with their base at the node's y.
      const vertices = block.topology.vertices.map(({ position }) => position)
      const size = [0, 1, 2].map(
        (axis) =>
          Math.max(...vertices.map((v) => v[axis]!)) - Math.min(...vertices.map((v) => v[axis]!)),
      ) as [number, number, number]
      const [x, y, z] = block.position
      local.push(new BoxGeometry(...size).translate(x, baseY + y + size[1] / 2, z))
    }
    // Levels are building-local: place them where the building stands.
    const [bx, by, bz] = building?.position ?? [0, 0, 0]
    const turn = building?.rotation?.[1] ?? 0
    for (const geometry of local) geometries.push(geometry.rotateY(turn).translate(bx, by, bz))
  }
  return geometries.map((geometry) => new Mesh(geometry))
}
