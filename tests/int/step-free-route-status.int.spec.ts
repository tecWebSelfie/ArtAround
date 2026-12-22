import { describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))
import { directionsStatus } from '@/features/tour-navigation/hooks/use-tour-navigation'

/**
 * Regression: with the wheelchair route on, a place only stairs lead to was
 * reported as "No route available between these objects", as if nobody could
 * get there; the visitor couldn't tell the wheelchair route was the reason.
 */
const noRoute = {
  complete: false,
  positioned: true,
  atDestination: false,
  routeUnavailable: true,
  hasDestination: true,
  hasSteps: false,
}

describe('a destination no route reaches', () => {
  it('names the step-free route when that is the one missing', () => {
    expect(directionsStatus({ ...noRoute, stepFree: true })).toBe('no-step-free-route')
    expect(directionsStatus({ ...noRoute, stepFree: true, positioned: false })).toBe(
      'no-step-free-route',
    )
  })

  it('says there is no route at all on the usual one', () => {
    expect(directionsStatus({ ...noRoute, stepFree: false })).toBe('unavailable')
  })
})
