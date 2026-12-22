import { describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))
import { directionsStatus } from '@/features/tour-navigation/hooks/use-tour-navigation'

/**
 * Regression: once the tour was over, choosing the nearest exit or the toilets
 * drew the route on the map but the directions strip kept saying "Tour
 * completed", with no step to follow, exactly when a visitor looks for the
 * way out.
 */
const over = { complete: true, positioned: true, atDestination: false, routeUnavailable: false }

describe('the directions of a completed tour', () => {
  it('guides to the place the visitor chose', () => {
    expect(directionsStatus({ ...over, hasDestination: true, hasSteps: true })).toBeNull()
    expect(directionsStatus({ ...over, hasDestination: true, hasSteps: false })).toBe('loading')
  })

  it('says the tour is completed while no place is chosen', () => {
    expect(directionsStatus({ ...over, hasDestination: false, hasSteps: false })).toBe('complete')
  })
})
