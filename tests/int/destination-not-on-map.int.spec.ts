import { describe, expect, it } from 'vitest'
import { destinationOnMap, isRouteUnavailable } from '@/features/tour-navigation/lib/museum-route'
import type { MuseumRoute } from '@/features/tour-navigation/components/MuseumMap'

/**
 * A destination this map doesn't hold (`destinationOnMap`). Regression: a
 * shared or stale link whose `to` is a work of another museum, or one taken
 * off the map since, resolved to no point, so the route had no end and the
 * directions strip said "Finding your route" for ever, offering "I'm here"
 * for a place that isn't there.
 */
const onMap = {
  objectIds: new Set(['giotto']),
  services: [
    { id: 'svc-wc', service: 'bathrooms', placed: true },
    { id: 'svc-shop', service: 'shop', placed: false },
  ],
  exits: [{ id: 'exit-east', placed: true }],
}

describe('destinationOnMap', () => {
  it('finds works, placed services and exits that are on the map', () => {
    expect(destinationOnMap({ kind: 'object', id: 'giotto' }, onMap)).toBe(true)
    expect(destinationOnMap({ kind: 'service', target: 'bathrooms' }, onMap)).toBe(true)
    expect(destinationOnMap({ kind: 'service', target: 'svc-wc' }, onMap)).toBe(true)
    expect(destinationOnMap({ kind: 'exit', target: 'nearest' }, onMap)).toBe(true)
  })

  it('misses works of another museum and services nobody placed', () => {
    expect(destinationOnMap({ kind: 'object', id: 'riace-bronze' }, onMap)).toBe(false)
    expect(destinationOnMap({ kind: 'service', target: 'shop' }, onMap)).toBe(false)
    expect(destinationOnMap({ kind: 'service', target: 'cafe' }, onMap)).toBe(false)
    expect(destinationOnMap({ kind: 'exit', target: 'nearest' }, { ...onMap, exits: [] })).toBe(
      false,
    )
  })
})

describe('isRouteUnavailable for a destination not on the map', () => {
  it('says there is no route instead of searching for ever', () => {
    const route: MuseumRoute = {
      start: [0, 0, 0],
      end: null,
      target: null,
      confirmed: true,
      startEntranceId: null,
      position: [0, 0, 0],
      path: null,
      destinationMissing: true,
    }
    expect(
      isRouteUnavailable({ ready: true, navMesh: {} as never, hasDestination: true, route }),
    ).toBe(true)
  })
})
