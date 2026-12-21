// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react'
import type { Vec3 } from 'navcat'
import { describe, expect, it } from 'vitest'
import { levelElevations } from '@/features/map/lib/levels'
import { museumRooms } from '@/features/museums/lib/museum-rooms'
import { useRouteGuidance } from '@/features/tour-navigation/hooks/use-route-guidance'
import { snapToNavMesh, startRoute } from '@/features/tour-navigation/lib/live-route'
import { generateMapNavMeshes } from '../../scripts/map-kit'
import { createPinacotecaMap } from '../../scripts/museum-maps/pinacoteca'

/**
 * A ride the visitor confirmed outlives a change of destination
 * (`useRouteGuidance`). Regression: a visitor who came in at the Pinacoteca's
 * ground floor, climbed the stair (the simulator rides it by itself, others
 * tap "I'm on Primo piano") and then asked for the toilets or another work
 * was put back on the ground floor at the entrance, with directions from
 * there: the ride was kept per route, so a new destination dropped it.
 */
describe('a confirmed ride and a new destination', { timeout: 300_000 }, () => {
  const { map, levels } = createPinacotecaMap()
  const elevations = levelElevations(map.nodes)
  const ground = elevations.get(levels.ground.id)!.baseY
  const first = elevations.get(levels.first.id)!.baseY
  const { pedestrian: navMesh } = generateMapNavMeshes(map)
  const rooms = museumRooms(map.nodes)
  const at = (x: number, z: number, floor: number) =>
    snapToNavMesh(navMesh, [x, z], floor + 0.05) as Vec3
  // Pinned at the accessible entrance, on the ground floor.
  const pin = at(-1, 12, ground)
  const routeTo = (end: Vec3) => ({
    path: startRoute(navMesh, pin, end)!.points,
    start: pin,
    end,
    target: null,
    confirmed: true,
    position: pin,
  })
  const fix = { latitude: 44.5, longitude: 11.35, accuracy: 4 }

  it('keeps the visitor on the floor they rode to', () => {
    const toSala1 = routeTo(at(5, 8, first))
    const { result, rerender } = renderHook(
      ({ route }) => useRouteGuidance({ route, rooms, fix, navMesh }),
      { initialProps: { route: toSala1 } },
    )
    expect(result.current.ride).not.toBeNull()
    act(() => result.current.confirmFloor())
    expect(result.current.position?.[1]).toBeCloseTo(first + 0.05, 0)
    // Now somewhere else on the first floor: Sala 4.
    rerender({ route: routeTo(at(35, 5, first)) })
    expect(result.current.position?.[1]).toBeCloseTo(first + 0.05, 0)
    // The directions start where they are, not back at the entrance.
    expect(result.current.path?.[0]?.[1]).toBeCloseTo(first + 0.05, 0)
  })
})
