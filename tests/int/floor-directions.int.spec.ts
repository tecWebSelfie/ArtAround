import { describe, expect, it } from 'vitest'
import type { Floor, MuseumRooms } from '@/features/museums/lib/museum-rooms'
import { buildDirections, stepAtDistance } from '@/features/tour-navigation/lib/tour-directions'

type Vec3 = [number, number, number]

// Directions across a stair, built by hand: a hall on the ground floor and a
// gallery upstairs. The stair's foot is 4 m along the route, its head (where
// the navmesh lands upstairs) 3 m further in plan: one straight ride segment.
const ground: Floor = { id: 'ground', name: null, ordinal: 0, baseY: 0 }
const first: Floor = { id: 'first', name: null, ordinal: 1, baseY: 4 }
const square = (x0: number, z0: number, x1: number, z1: number) =>
  [
    [x0, z0],
    [x1, z0],
    [x1, z1],
    [x0, z1],
  ] as [number, number][]
const map = (upstairs: [number, number][]): MuseumRooms => ({
  rooms: [
    { id: 'hall', name: 'Hall', polygon: square(0, 0, 10, 10), levelId: 'ground' },
    { id: 'gallery', name: 'Gallery', polygon: upstairs, levelId: 'first' },
  ],
  doors: [],
  objects: [],
  floors: [ground, first],
  connectors: [],
})
const path: Vec3[] = [
  [1, 0, 1],
  [5, 0, 1], // the stair's foot
  [8, 4, 1], // its head, upstairs
  [8, 4, 9],
]

describe('directions across floors', () => {
  it('reach the floor step where the stair is boarded, not where it lands', () => {
    // Regression: the floor step began half a metre before the landing, but
    // GPS progress stops at the stair's foot (the stair is an obstacle on
    // the navmesh), so the step, and its "I'm on floor N" button, never came.
    const steps = buildDirections(path, map(square(0, 0, 10, 10)))
    expect(steps.map((step) => step.kind)).toEqual(['start', 'floor', 'enter', 'arrive'])
    expect(steps[stepAtDistance(steps, 4)]?.kind).toBe('floor')
    expect(steps[stepAtDistance(steps, 3)]?.kind).toBe('start')
  })

  it('never say "Continue into" a room that is not there', () => {
    // Regression: a landing outside every room (a corridor with no zone)
    // gave an "enter" step with an empty room name.
    const steps = buildDirections(path, map(square(20, 20, 30, 30)))
    expect(steps.some((step) => step.kind === 'enter' && !step.room)).toBe(false)
    expect(steps.map((step) => step.kind)).toEqual(['start', 'floor', 'arrive'])
  })
})
