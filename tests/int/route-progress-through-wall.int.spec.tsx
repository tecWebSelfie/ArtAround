// @vitest-environment jsdom
import { renderHook } from '@testing-library/react'
import type { Vec3 } from 'navcat'
import { describe, expect, it } from 'vitest'
import { levelElevations } from '@/features/map/lib/levels'
import { museumRooms } from '@/features/museums/lib/museum-rooms'
import { useRouteGuidance } from '@/features/tour-navigation/hooks/use-route-guidance'
import { moveFix } from '@/features/tour-navigation/lib/gps'
import { snapToNavMesh, startRoute } from '@/features/tour-navigation/lib/live-route'
import { generateMapNavMeshes } from '../../scripts/map-kit'
import { createPinacotecaMap } from '../../scripts/museum-maps/pinacoteca'

/**
 * Which step the live position is on (`useRouteGuidance`). The Pinacoteca's
 * Sala 2 and Sala 3 share a closed door, so the route between them goes out
 * through the corridor and back in. Regression: a visitor who reached the
 * work in Sala 3 and stepped back towards that door was matched to the route
 * in Sala 2, a metre away behind the wall, and read "Turn left through
 * Passaggio sala 2 into Corridoio superiore, about 10 m" while the line on
 * the map led them four metres straight to the work.
 */
describe('progress along a route that goes round a wall', { timeout: 300_000 }, () => {
  const { map, levels } = createPinacotecaMap()
  const first = levelElevations(map.nodes).get(levels.first.id)!.baseY
  const { pedestrian: navMesh } = generateMapNavMeshes(map)
  const rooms = museumRooms(map.nodes)
  const at = (x: number, z: number) => snapToNavMesh(navMesh, [x, z], first + 0.05) as Vec3
  const start = at(5, 8)
  const end = at(24.6, 8)
  const path = startRoute(navMesh, start, end)!.points
  const route = { path, start, end, target: null, confirmed: true, position: start }
  const anchor = { latitude: 44.5, longitude: 11.35, accuracy: 4 }
  // The fix of a visitor standing at plan point [x, z] (north is −z).
  const fixAt = (x: number, z: number) => moveFix(anchor, x - start[0], start[2] - z)

  it('stays on the last stretch, in the room the visitor is in', () => {
    const { result, rerender } = renderHook(
      ({ fix }) => useRouteGuidance({ route, rooms, fix, navMesh }),
      { initialProps: { fix: anchor } },
    )
    // Walk the route to the work, a corner at a time, then a few steps back west.
    for (const [x, , z] of path) rerender({ fix: fixAt(x, z) })
    for (const x of [23.5, 22.5, 21.5, 20.6]) rerender({ fix: fixAt(x, 8) })
    const { steps, current, position } = result.current
    expect(position?.[0]).toBeGreaterThan(20)
    const intoSala3 = steps.findIndex((step) => step.kind === 'enter' && step.room === 'Sala 3')
    expect(intoSala3).toBeGreaterThan(0)
    expect(current).toBeGreaterThanOrEqual(intoSala3)
  })
})
