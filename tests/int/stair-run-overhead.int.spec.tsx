// @vitest-environment jsdom
import { renderHook } from '@testing-library/react'
import type { Vec3 } from 'navcat'
import { describe, expect, it } from 'vitest'
import { levelElevations } from '@/features/map/lib/levels'
import { museumRooms } from '@/features/museums/lib/museum-rooms'
import { useRouteGuidance } from '@/features/tour-navigation/hooks/use-route-guidance'
import { moveFix } from '@/features/tour-navigation/lib/gps'
import { startRoute } from '@/features/tour-navigation/lib/live-route'
import { generateMapNavMeshes } from '../../scripts/map-kit'
import { createMarrcMap } from '../../scripts/museum-maps/marrc'

/**
 * Progress under a stair (`useRouteGuidance`). A stair's run is sampled on
 * the floor it leaves, so on the plan it lies over that floor. Regression:
 * at the MArRC, a visitor just in from the main entrance, on the way west to
 * the foot of the Scala D-C, stood under the top of its run and read "Climb
 * the stairs to Livello C" eight metres before reaching them.
 */
describe('progress under a stair', { timeout: 300_000 }, () => {
  const { map, levels } = createMarrcMap()
  const levelC = levelElevations(map.nodes).get(levels.levelC.id)!.baseY
  const { pedestrian: navMesh } = generateMapNavMeshes(map)
  const rooms = museumRooms(map.nodes)
  const pin: Vec3 = [12, 0.05, -1]
  const path = startRoute(navMesh, pin, [12, levelC + 0.05, 4])!.points
  const route = {
    path,
    start: pin,
    end: path.at(-1)!,
    target: null,
    confirmed: true,
    position: pin,
  }
  const fix = { latitude: 38.11, longitude: 15.65, accuracy: 4 }
  const fixAt = (x: number, z: number) => moveFix(fix, x - pin[0], pin[2] - z)

  it('stays on the walk until the stair', () => {
    const { result, rerender } = renderHook(
      ({ current }) => useRouteGuidance({ route, rooms, fix: current, navMesh }),
      { initialProps: { current: fix } },
    )
    // In through the entrance, under the top of the stair's run.
    for (const [x, z] of [
      [11.3, -0.7],
      [11.3, 0.3],
      [11.3, 1.3],
      [10.3, 1.3],
      [9.5, 1.3],
    ] as const) {
      rerender({ current: fixAt(x, z) })
    }
    expect(result.current.steps[result.current.current]).toMatchObject({ kind: 'start' })
    // At its foot.
    rerender({ current: fixAt(2, 1) })
    expect(result.current.steps[result.current.current]).toMatchObject({
      kind: 'floor',
      via: 'stairs',
    })
  })
})
