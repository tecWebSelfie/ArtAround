// @vitest-environment jsdom
import { renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { Floor } from '@/features/museums/lib/museum-rooms'
import { useShownFloor } from '@/features/tour-navigation/hooks/use-shown-floor'

// Which floor the map shows before it knows the visitor's (no position, no
// route start yet: the map still loading, or no entrance placed).
// Regression: it showed the lowest floor, the basement in a museum that has
// one (the Pinacoteca), so the 3D map hid the ground floor and its services
// while the route was being worked out.
describe('the floor shown without a position', () => {
  const basement: Floor = { id: 'basement', name: null, ordinal: -1, baseY: -3 }
  const ground: Floor = { id: 'ground', name: null, ordinal: 0, baseY: 0 }
  const first: Floor = { id: 'first', name: null, ordinal: 1, baseY: 4 }

  it('is the ground floor, not the basement below it', () => {
    const { result } = renderHook(() => useShownFloor([basement, ground, first], null))
    expect(result.current.shownId).toBe('ground')
  })

  it('is the lowest floor on a map without a ground floor', () => {
    const mezzanine: Floor = { id: 'mezzanine', name: null, ordinal: 1, baseY: 2 }
    const { result } = renderHook(() => useShownFloor([mezzanine, { ...first, ordinal: 2 }], null))
    expect(result.current.shownId).toBe('mezzanine')
  })

  it("is the visitor's floor once there is a position", () => {
    const { result } = renderHook(() => useShownFloor([basement, ground, first], [0, -3, 0]))
    expect(result.current.shownId).toBe('basement')
  })
})
