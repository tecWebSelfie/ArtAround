import { describe, expect, it } from 'vitest'
import type { Vec3 } from 'navcat'
import type { Floor } from '@/features/museums/lib/museum-rooms'
import { shownFloorFocus } from '@/features/tour-navigation/hooks/use-shown-floor'

// Looking at another floor with the floor switch, the 3D camera must show
// that floor: the journey's stretch there, or the same view at its height.
describe('shownFloorFocus', () => {
  const floors: Floor[] = [
    { id: 'ground', name: 'Ground floor', ordinal: 0, baseY: 0 },
    { id: 'first', name: 'First floor', ordinal: 1, baseY: 3.8 },
  ]
  const start: Vec3 = [0, 0, 0]
  const upstairs: Vec3[] = [
    [5, 3.8, 0],
    [8, 3.8, 2],
  ]
  const route = { start, end: upstairs[1]!, path: [start, [3, 1.9, 0] as Vec3, ...upstairs] }

  it('keeps the usual framing on the start floor and without levels', () => {
    expect(shownFloorFocus(route, floors, 'ground')).toBeNull()
    expect(shownFloorFocus(route, [floors[0]!], 'first')).toBeNull()
  })

  it("frames the route's stretch and the destination on the floor shown", () => {
    expect(shownFloorFocus(route, floors, 'first')).toEqual([...upstairs, upstairs[1]])
  })

  it('frames the rooms of a floor the journey never reaches', () => {
    const downstairs = { start, end: [4, 0, 0] as Vec3, path: [start, [4, 0, 0] as Vec3] }
    const rooms = [
      {
        id: 'hall',
        name: 'Hall',
        levelId: 'ground',
        polygon: [
          [0, 0],
          [4, 0],
          [4, 4],
        ] as [number, number][],
      },
      {
        id: 'gallery',
        name: 'Gallery',
        levelId: 'first',
        polygon: [
          [1, 1],
          [9, 1],
          [9, 6],
        ] as [number, number][],
      },
    ]
    expect(shownFloorFocus(downstairs, floors, 'first', rooms)).toEqual([
      [1, 3.8, 1],
      [9, 3.8, 1],
      [9, 3.8, 6],
    ])
    // No rooms drawn on it: nothing to frame, the view stays.
    expect(shownFloorFocus(downstairs, floors, 'first')).toBeNull()
  })
})
