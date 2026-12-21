import type { Vec3 } from 'navcat'
import { describe, expect, it } from 'vitest'
import { nearestBy } from '@/features/tour-navigation/lib/route-start'

/**
 * Which service or exit a button routes to (`resolveMuseumRoute`, through
 * `nearestBy`, the rule entrances share): the closest by route length,
 * which is Infinity where no route reaches.
 */
describe('the nearest service or exit', () => {
  const near: Vec3 = [1, 0, 0]
  const far: Vec3 = [9, 0, 0]

  it('is the one with the shortest route', () => {
    expect(nearestBy([far, near], ([x]) => x)).toBe(near)
  })

  it('is still a candidate when no route reaches any of them', () => {
    // The button must lead somewhere: the route then shows as unavailable
    // instead of the button doing nothing.
    expect(nearestBy([far, near], () => Number.POSITIVE_INFINITY)).toBe(far)
  })

  it('is null without candidates', () => {
    expect(nearestBy([], () => 0)).toBeNull()
  })
})
