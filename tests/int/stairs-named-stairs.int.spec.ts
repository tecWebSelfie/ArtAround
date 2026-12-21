import type { Vec3 } from 'navcat'
import { describe, expect, it } from 'vitest'
import { levelElevations } from '@/features/map/lib/levels'
import { museumRooms } from '@/features/museums/lib/museum-rooms'
import { startRoute } from '@/features/tour-navigation/lib/live-route'
import { buildDirections } from '@/features/tour-navigation/lib/tour-directions'
import { generateMapNavMeshes } from '../../scripts/map-kit'
import { createMarrcMap } from '../../scripts/museum-maps/marrc'

/**
 * Which connector the floor step names (`buildDirections`): the one the
 * route boards. Regression: it looked for the connector nearest the last
 * point sampled on the floor left, which on a stair is near the top of its
 * run, so at the MArRC the walk from the main entrance up the Scala D-C, in
 * the Atrio, read "Take the lift to Livello C": the lift's doors were nearer
 * the stair's top than its foot was.
 */
describe('the connector named by a floor step', { timeout: 300_000 }, () => {
  const { map, levels } = createMarrcMap()
  const levelC = levelElevations(map.nodes).get(levels.levelC.id)!.baseY
  const { pedestrian } = generateMapNavMeshes(map)

  it('is the stair the route climbs', () => {
    const main: Vec3 = [12, 0.05, -1]
    const path = startRoute(pedestrian, main, [12, levelC + 0.05, 4])!.points
    const floor = buildDirections(path, museumRooms(map.nodes)).find(
      (step) => step.kind === 'floor',
    )
    expect(floor).toMatchObject({ via: 'stairs', direction: 'up', to: { name: 'Livello C' } })
  })
})
