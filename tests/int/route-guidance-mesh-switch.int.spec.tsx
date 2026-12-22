// @vitest-environment jsdom
import { renderHook } from '@testing-library/react'
import type { Vec3 } from 'navcat'
import { describe, expect, it } from 'vitest'
import { museumRooms } from '@/features/museums/lib/museum-rooms'
import { useRouteGuidance } from '@/features/tour-navigation/hooks/use-route-guidance'
import { snapToNavMesh, startRoute } from '@/features/tour-navigation/lib/live-route'
import { generateMapNavMeshes } from '../../scripts/map-kit'
import { createMarrcMap } from '../../scripts/museum-maps/marrc'

/**
 * Switching to the wheelchair route mid-visit (`useRouteGuidance`). The
 * page hands the new navmesh over at once, the map's new route one render
 * later (it reports it from an effect). Regression: for that render the
 * followed route was the walking one, whose corridor the wheelchair navmesh
 * doesn't know, so every render searched it again from the live position,
 * got new points, rebuilt the directions and rendered again: "Too many
 * re-renders" took the whole page down at the MArRC.
 */
describe('a navmesh switched under the followed route', { timeout: 300_000 }, () => {
  const { map } = createMarrcMap()
  const { pedestrian, wheelchair } = generateMapNavMeshes(map)
  const rooms = museumRooms(map.nodes)
  // The MArRC's main entrance, on Livello D, to the lift's doors there.
  const start = snapToNavMesh(pedestrian, [12, -1], 0.05) as Vec3
  const end = snapToNavMesh(pedestrian, [12, 7.5], 0.05) as Vec3
  const route = {
    path: startRoute(pedestrian, start, end)!.points,
    start,
    end,
    target: null,
    confirmed: true,
    position: start,
  }
  const fix = { latitude: 38.11, longitude: 15.65, accuracy: 4 }

  it('follows the route on the new navmesh without looping', () => {
    const { result, rerender } = renderHook(
      ({ navMesh }) => useRouteGuidance({ route, rooms, fix, navMesh }),
      { initialProps: { navMesh: pedestrian } },
    )
    expect(result.current.path?.length).toBeGreaterThan(1)
    rerender({ navMesh: wheelchair })
    expect(result.current.path?.length).toBeGreaterThan(1)
    expect(result.current.steps.length).toBeGreaterThan(0)
  })
})
