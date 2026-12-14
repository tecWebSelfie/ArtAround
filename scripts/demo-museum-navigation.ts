/**
 * Route length of the demo museum seed through a tour's stops, re-exported
 * by `seed-demo-museum.ts`, which the specs import it from. The navmeshes
 * themselves come from the seed map kit (`map-kit.ts`).
 */
import type { NavMesh, Vec3 } from 'navcat'
import { museumNavigationPath } from '../src/features/tour-navigation/lib/navigation'

/** Route length in metres from `start` through every stop, or the leg that fails. */
export function routeLength(mesh: NavMesh, stops: Vec3[], start: Vec3) {
  let total = 0
  const points = [start, ...stops]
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
