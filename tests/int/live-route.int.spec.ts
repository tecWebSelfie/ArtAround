import { describe, expect, it } from 'vitest'
import {
  followRoute,
  rideTo,
  startRoute,
  walkOnNavMesh,
} from '@/features/tour-navigation/lib/live-route'
import { createRouteMuseum } from '@/mocks/tour-navigation.mock'
import type { Vec3 } from 'navcat'

// The route story's museum: a 12 × 8 m floor split by a wall at x = 6 from
// z = 0 to z = 5, so West → East goes round through the opening at z 5–8.
const { navMesh } = createRouteMuseum('/models/route.glb')
const west: Vec3 = [2, 0, 2]
const east: Vec3 = [10, 0, 2]
const plan = (point: Vec3 | undefined) => [point?.[0], point?.[2]]

describe('following the route from the live position', () => {
  const route = startRoute(navMesh, west, east)!

  it('keeps the route while the visitor walks along it, drawing from where they are', () => {
    const live: Vec3 = [3, route.from[1], 4]
    const next = followRoute(navMesh, route, east, live)!
    expect(next.rerouted).toBe(false)
    // Same route, so the directions keep their steps.
    expect(next.route.points).toBe(route.points)
    expect(plan(next.ahead?.[0])[0]).toBeCloseTo(3)
    expect(plan(next.ahead?.[0])[1]).toBeCloseTo(4)
    expect(plan(next.ahead?.at(-1))[0]).toBeCloseTo(10, 0)
  })

  it('searches a new route when the live position is beyond a wall', () => {
    // A GPS jump across the dividing wall, into the East hall.
    const live: Vec3 = [8, route.from[1], 2]
    const next = followRoute(navMesh, route, east, live)!
    expect(next.rerouted).toBe(true)
    expect(plan(next.route.points[0])[0]).toBeCloseTo(8, 0)
  })

  it('stops the simulated walk at the wall instead of passing through it', () => {
    const walked = walkOnNavMesh(navMesh, [5, route.from[1], 2], 3, 0)
    expect(walked.east).toBeLessThan(1.5)
  })
})

// The floor step's "I'm on <floor>" button: the visitor may have arrowed
// ahead to a later floor step, whose floor is the one the button names.
// Regression: it always relayed to the first ride on the visitor's floor,
// so "I'm on Floor 2" put the avatar on floor 1's landing.
describe('the ride a floor confirmation takes', () => {
  const floors = [
    { id: 'ground', name: null, ordinal: 0, baseY: 0 },
    { id: 'one', name: null, ordinal: 1, baseY: 4 },
    { id: 'two', name: null, ordinal: 2, baseY: 8 },
  ]
  const points: [number, number, number][] = [
    [0, 0, 0],
    [2, 0, 0],
    [4, 4, 0], // floor 1's landing
    [4, 4, 4],
    [6, 8, 4], // floor 2's landing
    [6, 8, 8],
  ]

  it('is the one arriving on the floor the button names', () => {
    expect(rideTo(points, floors, 'two')?.end).toEqual([6, 8, 4])
    expect(rideTo(points, floors, 'one')?.end).toEqual([4, 4, 0])
  })

  it('is none when the route never reaches that floor', () => {
    expect(rideTo(points, floors, 'basement')).toBeNull()
  })
})
