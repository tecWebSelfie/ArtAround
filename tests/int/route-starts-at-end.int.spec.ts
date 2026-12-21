import { describe, expect, it } from 'vitest'
import type { Vec3 } from 'navcat'
import { startsAtEnd } from '@/features/tour-navigation/lib/museum-route'
import type { MuseumRoute } from '@/features/tour-navigation/components/MuseumMap'

/**
 * A route that ends where it starts (`startsAtEnd`): the page then says
 * "You are at …" instead of searching. Regression: a visitor standing at
 * the Pinacoteca's main entrance who asked for the nearest exit (entrances
 * are ways out too) got a route of no length, so no directions, and the
 * strip said "Finding your route" for ever; only a work could be "here".
 */
const route = (start: Vec3 | null, end: Vec3 | null): MuseumRoute => ({
  start,
  end,
  target: null,
  confirmed: true,
  startEntranceId: null,
  position: start,
  path: start && end ? [start, end] : null,
})

describe('startsAtEnd', () => {
  it('is true when the destination is where the visitor stands', () => {
    expect(startsAtEnd(route([20, 2.46, -4.5], [20, 2.46, -4.5]))).toBe(true)
    expect(startsAtEnd(route([20, 3, 2], [20.8, 3, 2.6]))).toBe(true)
  })

  it('is false a few steps away, on another floor, or without both ends', () => {
    expect(startsAtEnd(route([20, 3, 2], [24, 3, 2]))).toBe(false)
    // Straight above: a floor away, not here.
    expect(startsAtEnd(route([20, 3, 2], [20, 6.8, 2]))).toBe(false)
    expect(startsAtEnd(route([20, 3, 2], null))).toBe(false)
    expect(startsAtEnd(null)).toBe(false)
  })
})
