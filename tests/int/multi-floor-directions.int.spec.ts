// Regressions from the PR #60 review on routes that change floor:
//  - after a ride into an area with no room zone, the directions said
//    "Continue into " with a blank room name (screen and voice);
//  - a route that visits a floor twice (down by lift to cross, up again) drew
//    only its first stretch there on the plan and the 3D map.
// Pure functions over hand-built floors: no navmesh needed.
import type { Vec3 } from 'navcat'
import { describe, expect, it } from 'vitest'
import type { Floor, MuseumRooms } from '@/features/museums/lib/museum-rooms'
import { buildDirections } from '@/features/tour-navigation/lib/tour-directions'
import { pathOnFloor } from '@/features/tour-navigation/hooks/use-shown-floor'

const floors: Floor[] = [
  { id: 'ground', name: null, ordinal: 0, baseY: 0 },
  { id: 'upper', name: null, ordinal: 1, baseY: 4 },
]

describe('directions across floors', () => {
  it('names no blank room after a ride into an unzoned area', () => {
    const map: MuseumRooms = {
      // Only the ground floor is zoned: the landing upstairs is in no room.
      rooms: [
        {
          id: 'hall',
          name: 'Hall',
          levelId: 'ground',
          polygon: [
            [0, 0],
            [10, 0],
            [10, 10],
            [0, 10],
          ],
        },
      ],
      doors: [],
      objects: [],
      floors,
      connectors: [{ via: 'stairs', ends: [{ levelId: 'ground', point: [5, 5] }] }],
    }
    const path: Vec3[] = [
      [1, 0, 5],
      [5, 0, 5],
      [5, 4, 5],
      [9, 4, 5],
    ]
    const steps = buildDirections(path, map)
    expect(steps.map((step) => step.kind)).toContain('floor')
    // No step may name a blank room: collect the rooms first so the expect is unconditional.
    const rooms = steps.flatMap((step) => (step.kind === 'enter' ? [step.room] : []))
    expect(rooms).not.toContain('')
  })
})

describe('the route on a floor', () => {
  it('keeps every stretch of a route that comes back to the floor', () => {
    // West on the upper floor, down by lift, across, up again to the east.
    const path: Vec3[] = [
      [0, 4, 0],
      [2, 4, 0],
      [2, 0, 0],
      [8, 0, 0],
      [8, 4, 0],
      [10, 4, 0],
    ]
    expect(pathOnFloor(path, floors, 'upper')).toEqual([
      [
        [0, 4, 0],
        [2, 4, 0],
      ],
      [
        [8, 4, 0],
        [10, 4, 0],
      ],
    ])
    expect(pathOnFloor(path, floors, 'ground')).toEqual([
      [
        [2, 0, 0],
        [8, 0, 0],
      ],
    ])
  })
})
