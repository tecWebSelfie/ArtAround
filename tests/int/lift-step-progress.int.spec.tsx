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
 * The step shown at a lift (`useRouteGuidance`). A lift ride is a vertical
 * segment, no metres on the plan, so the floor step ("Take the lift to …")
 * and the first step after it started at the same distance. Regression: a
 * wheelchair visitor on the MArRC's Livello B, at the lift doors on the way
 * to the toilets on Livello D, read "Continue into Corridoio", a corridor
 * of Livello D, instead of being told to take the lift.
 */
describe('progress at a lift', { timeout: 300_000 }, () => {
  const { map, levels } = createMarrcMap()
  const elevations = levelElevations(map.nodes)
  const levelB = elevations.get(levels.levelB.id)!.baseY
  const levelD = elevations.get(levels.levelD.id)!.baseY
  const { wheelchair: navMesh } = generateMapNavMeshes(map)
  const rooms = museumRooms(map.nodes)
  const fix = { latitude: 38.11, longitude: 15.65, accuracy: 4 }
  // From the corridor on Livello B to the toilets on Livello D.
  const points = startRoute(navMesh, [9, levelB + 0.05, 8.5], [12, levelD + 0.05, 14])!.points
  const boarding = points.findIndex(
    (point, index) => Math.abs((points[index + 1]?.[1] ?? point[1]) - point[1]) > 1,
  )
  const pin = points[0]!
  const route = {
    path: points,
    start: pin,
    end: points.at(-1)!,
    target: null,
    confirmed: true,
    position: pin,
  }
  // The fix of a visitor standing at plan point [x, z] (north is −z).
  const fixAt = ([x, , z]: Vec3) => moveFix(fix, x - pin[0], pin[2] - z)

  it('says to take the lift at its doors', () => {
    expect(boarding).toBeGreaterThan(0)
    const { result, rerender } = renderHook(
      ({ current }) => useRouteGuidance({ route, rooms, fix: current, navMesh }),
      { initialProps: { current: fix } },
    )
    expect(result.current.steps[result.current.current]).toMatchObject({ kind: 'start' })
    // Walked along Corridoio B to the lift's doors.
    rerender({ current: fixAt(points[boarding]!) })
    expect(result.current.steps[result.current.current]).toMatchObject({
      kind: 'floor',
      via: 'lift',
    })
  })
})
