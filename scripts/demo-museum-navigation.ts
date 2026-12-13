/**
 * Navigation helpers of the demo museum seed: the obstacle geometry its
 * navmeshes are built from, and the route length through a tour's stops.
 * Re-exported by `seed-demo-museum.ts`, which the specs import them from.
 */
import { BlockNode, DoorNode, WallNode, type ParsedBuildJson } from '@pascal-app/core'
import type { NavMesh, Vec3 } from 'navcat'
import { BoxGeometry, Mesh, PlaneGeometry, type BufferGeometry } from 'three'
import { isDoorOpen } from '../src/features/tour-navigation/lib/doors'
import { museumNavigationPath } from '../src/features/tour-navigation/lib/navigation'

/** Main entrance marker of the realistic map, where every route starts. */
export const ENTRANCE: Vec3 = [15, 0, 1]

/** Walkable floor plus obstacles, approximating what Pascal feeds navcat. */
export function navigationMeshes(map: ParsedBuildJson): Mesh[] {
  const nodes = Object.values(map.nodes)
  const geometries: BufferGeometry[] = [
    // The building footprint (30 × 24 m), flat: room slabs are 5 cm finishes.
    new PlaneGeometry(30, 24).rotateX(-Math.PI / 2).translate(15, 0, 12),
  ]
  const doors = nodes.flatMap((node) => {
    const door = DoorNode.safeParse(node)
    return door.success ? [door.data] : []
  })
  for (const node of nodes) {
    const wall = WallNode.safeParse(node)
    if (!wall.success) continue
    const { start, end, height = 3.4, thickness = 0.2 } = wall.data
    const [dx, dz] = [end[0] - start[0], end[1] - start[1]]
    const length = Math.hypot(dx, dz)
    // Only open doorways are walkable: a closed door is an obstacle, as in
    // the navmesh the editor saves (src/features/tour-navigation/lib/doors.ts).
    const gaps = doors
      .filter((door) => door.wallId === wall.data.id && isDoorOpen(door))
      .map((door) => [door.position[0] - door.width / 2, door.position[0] + door.width / 2])
      .sort(([a], [b]) => a! - b!)
    let from = 0
    for (const [gapStart, gapEnd] of [...gaps, [length, length]]) {
      if (gapStart! - from > 0.01) {
        const middle = (from + gapStart!) / 2 / length
        geometries.push(
          new BoxGeometry(gapStart! - from, height, thickness)
            // Box length runs along x; turn it onto the wall's direction.
            .rotateY(Math.atan2(-dz, dx))
            .translate(start[0] + dx * middle, height / 2, start[1] + dz * middle),
        )
      }
      from = Math.max(from, gapEnd!)
    }
  }
  for (const node of nodes) {
    const block = BlockNode.safeParse(node)
    if (!block.success) continue
    // Box topologies are centred on x/z with their base at the node's y.
    const vertices = block.data.topology.vertices.map(({ position }) => position)
    const size = [0, 1, 2].map(
      (axis) =>
        Math.max(...vertices.map((v) => v[axis]!)) - Math.min(...vertices.map((v) => v[axis]!)),
    ) as [number, number, number]
    const [x, y, z] = block.data.position
    geometries.push(new BoxGeometry(...size).translate(x, y + size[1] / 2, z))
  }
  return geometries.map((geometry) => new Mesh(geometry))
}

/** Route length in metres from the entrance through every stop, or the leg that fails. */
export function routeLength(mesh: NavMesh, stops: Vec3[]) {
  let total = 0
  const points = [ENTRANCE, ...stops]
  for (let index = 1; index < points.length; index++) {
    // Two items on the same work: the visitor doesn't move.
    if (points[index - 1]!.every((value, axis) => value === points[index]![axis])) continue
    const path = museumNavigationPath(mesh, points[index - 1]!, points[index]!)
    if (!path) return { failedLeg: index }
    for (let step = 1; step < path.length; step++) {
      const [a, b] = [path[step - 1]!, path[step]!]
      total += Math.hypot(b[0] - a[0], b[2] - a[2])
    }
  }
  return { metres: Math.round(total) }
}
