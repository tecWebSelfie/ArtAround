import { describe, expect, it } from 'vitest'
import type { NavMesh, Vec3 } from 'navcat'
import { isRouteUnavailable, walkableNavMesh } from '@/features/tour-navigation/lib/museum-route'
import type { MuseumRoute } from '@/features/tour-navigation/components/MuseumMap'

/**
 * Whether the map tells the visitor there is no route (`isRouteUnavailable`,
 * read by `MuseumMap` for the directions strip). Regression: a museum whose
 * map has no saved navmesh (the seed's older museums, or a first save whose
 * build is still queued) computed no route at all, so the strip said
 * "Finding your route" for ever, with nothing on the map.
 */
const navMesh = {} as NavMesh
const point: Vec3 = [0, 0, 0]
const route = (path: Vec3[] | null): MuseumRoute => ({
  start: point,
  end: point,
  target: null,
  confirmed: true,
  startEntranceId: null,
  position: point,
  path,
})

/**
 * Regression: works and an entrance placed on a map with no floor drawn give a
 * navmesh with no polygon. Tapping the entrance did nothing and the map went
 * on asking "Where are you starting from?".
 */
describe('walkableNavMesh', () => {
  it('counts a mesh with nowhere to walk as none', () => {
    expect(walkableNavMesh({ nodes: [], tiles: {} } as unknown as NavMesh)).toBeNull()
    expect(walkableNavMesh(null)).toBeNull()
    const mesh = { nodes: [{}] } as unknown as NavMesh
    expect(walkableNavMesh(mesh)).toBe(mesh)
  })
})

describe('isRouteUnavailable', () => {
  it('is true for a destination on a map with no navmesh to route on', () => {
    expect(
      isRouteUnavailable({ ready: true, navMesh: null, hasDestination: true, route: null }),
    ).toBe(true)
  })

  it('is true when the navmesh holds no way to the destination', () => {
    expect(
      isRouteUnavailable({ ready: true, navMesh, hasDestination: true, route: route(null) }),
    ).toBe(true)
  })

  it('is false with a way, with nothing to route to, or before the map is ready', () => {
    expect(
      isRouteUnavailable({ ready: true, navMesh, hasDestination: true, route: route([point]) }),
    ).toBe(false)
    expect(
      isRouteUnavailable({ ready: true, navMesh: null, hasDestination: false, route: null }),
    ).toBe(false)
    expect(
      isRouteUnavailable({ ready: false, navMesh: null, hasDestination: true, route: null }),
    ).toBe(false)
  })
})
