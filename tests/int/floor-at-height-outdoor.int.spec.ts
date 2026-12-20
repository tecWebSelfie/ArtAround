import { describe, expect, it } from 'vitest'
import { floorAtHeight, type Floor } from '@/features/museums/lib/museum-rooms'

/**
 * Which floor a world height is on (`floorAtHeight`), for points the navmesh
 * holds outside the building. Regression: the Pinacoteca's main entrance
 * stands at the top of an outdoor ramp 0.55 m below the ground floor's
 * plane, so the visitor who chose it was put in the basement: the map showed
 * the basement, with no avatar and no route on it.
 */
const floors: Floor[] = [
  { id: 'basement', name: 'Basement', ordinal: -1, baseY: 0 },
  { id: 'ground', name: 'Ground floor', ordinal: 0, baseY: 3 },
  { id: 'first', name: 'First floor', ordinal: 1, baseY: 6.8 },
]

describe('floorAtHeight', () => {
  it('keeps every point standing on a floor on that floor', () => {
    expect(floorAtHeight(floors, 0.05)?.id).toBe('basement')
    expect(floorAtHeight(floors, 3.05)?.id).toBe('ground')
    expect(floorAtHeight(floors, 6.85)?.id).toBe('first')
    // Below the lowest floor: the lowest.
    expect(floorAtHeight(floors, -0.4)?.id).toBe('basement')
  })

  it('puts an outdoor ramp just below the ground floor on the ground floor, not in the basement', () => {
    // 2.46 m: 0.54 m under the ground floor, with no room to stand in the
    // basement beneath its slab.
    expect(floorAtHeight(floors, 2.46)?.id).toBe('ground')
  })

  it('still leaves a point well below the next floor on the floor under it', () => {
    expect(floorAtHeight(floors, 1)?.id).toBe('basement')
    expect(floorAtHeight(floors, 4.9)?.id).toBe('ground')
  })
})
