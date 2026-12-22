import type { Vec3 } from 'navcat'
import { describe, expect, it } from 'vitest'
import { levelElevations } from '@/features/map/lib/levels'
import { museumRooms } from '@/features/museums/lib/museum-rooms'
import { snapToNavMesh, startRoute } from '@/features/tour-navigation/lib/live-route'
import { buildDirections } from '@/features/tour-navigation/lib/tour-directions'
import { generateMapNavMeshes } from '../../scripts/map-kit'
import { createPinacotecaMap } from '../../scripts/museum-maps/pinacoteca'

/**
 * The metres in the directions (`buildDirections`): each step's "about N m"
 * and where along the route it starts, which GPS progress (true metres
 * walked) is compared with. Regression: they counted half a metre per
 * sample, but a route's corners are short segments with a sample each, so
 * a 24 m walk from Sala 1 to Sala 3 of the Pinacoteca read as 26.5 m and the
 * steps moved on two metres after the visitor had.
 */
describe('distances in the directions', { timeout: 300_000 }, () => {
  const { map, levels } = createPinacotecaMap()
  const first = levelElevations(map.nodes).get(levels.first.id)!.baseY
  const { pedestrian: navMesh } = generateMapNavMeshes(map)
  const at = (x: number, z: number) => snapToNavMesh(navMesh, [x, z], first + 0.05) as Vec3
  const path = startRoute(navMesh, at(5, 8), at(24.6, 8))!.points
  const length = path
    .slice(1)
    .reduce(
      (sum, point, index) =>
        sum + Math.hypot(point[0] - path[index]![0], point[2] - path[index]![2]),
      0,
    )
  const steps = buildDirections(path, museumRooms(map.nodes))

  it('are the metres walked along the route', () => {
    expect(steps.at(-1)).toMatchObject({ kind: 'arrive' })
    // The arrival step takes over 2 m from the end.
    expect(steps.at(-1)!.from).toBeCloseTo(length - 2, 1)
    // The legs add up to the whole walk.
    const walked = steps.reduce((sum, step) => sum + ('metres' in step ? step.metres : 0), 0)
    expect(Math.abs(walked - length)).toBeLessThanOrEqual(2)
  })
})
