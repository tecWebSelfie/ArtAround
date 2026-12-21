import type { Vec3 } from 'navcat'
import { describe, expect, it } from 'vitest'
import { levelElevations } from '@/features/map/lib/levels'
import { museumRooms } from '@/features/museums/lib/museum-rooms'
import { buildDirections } from '@/features/tour-navigation/lib/tour-directions'
import { nextRide, startRoute } from '@/features/tour-navigation/lib/live-route'
import { generateMapNavMeshes, placeWorkItems } from '../../scripts/map-kit'
import { createMarrcMap } from '../../scripts/museum-maps/marrc'

/**
 * A lift ride past a floor (`buildDirections`, `nextRide`). The lift is one
 * off-mesh connection per pair of consecutive floors, so a route from the
 * MArRC's Livello D to Livello B rides D→C, then C→B. Regression: the
 * wheelchair directions said "Take the lift to Livello C", "Continue into
 * Corridoio C, about 1 m", "Take the lift to Livello B", and the visitor had
 * to confirm Livello C before the map would take them on: one ride, told
 * and confirmed as two.
 */
describe('a lift ride past a floor', { timeout: 300_000 }, () => {
  const { map, levels, spots } = createMarrcMap()
  const works = Object.keys(spots).map((key) => ({ key, id: `object-${key}`, name: key }))
  placeWorkItems(map, levels, spots, works, 'seed-marrc')
  const elevations = levelElevations(map.nodes)
  const at = (level: keyof typeof levels, [x, z]: [number, number], y = 0.05): Vec3 => [
    x,
    (elevations.get(levels[level].id)?.baseY ?? 0) + y,
    z,
  ]
  const main = at('levelD', [12, -1])
  const dioscuri = at('levelB', spots['dioscuri-locri']!.position)
  const { wheelchair } = generateMapNavMeshes(map)
  const route = startRoute(wheelchair, main, dioscuri)!

  it('is told as one ride, straight to the floor it leaves the lift on', () => {
    const steps = buildDirections(route.points, museumRooms(map.nodes))
    const floors = steps.filter((step) => step.kind === 'floor')
    expect(floors).toHaveLength(1)
    expect(floors[0]).toMatchObject({ via: 'lift', direction: 'up', to: { name: 'Livello B' } })
    // Nothing is walked on Livello C.
    expect(steps.some((step) => step.kind === 'enter' && /\bC\b/.test(step.room))).toBe(false)
  })

  it('is confirmed once, arriving on the last floor of the ride', () => {
    const ride = nextRide(route.points, main)!
    expect(ride.end[1]).toBeCloseTo(dioscuri[1], 0)
  })
})
