import { describe, expect, it } from 'vitest'
import { ExitEntranceNode } from '@/features/map-editor/museum-plugin/exit-entrance-node'
import { createBorgheseMap } from '../../scripts/museum-maps/borghese'
import { placeCatalogWorks, seedMapFixture } from '../helpers/seed-map'

/**
 * The Borghese's seed map (`scripts/museum-maps/borghese.ts`): the three
 * floors are joined for walkers by the stair or the lift and for wheelchairs
 * by the lift only, every catalog work is reachable from the main entrance on
 * foot (and from the step-free garden door in a wheelchair), and the main
 * entrance's steps stay out of a wheelchair route.
 */
describe('the Borghese map', { timeout: 300_000 }, () => {
  const seed = createBorgheseMap()
  placeCatalogWorks(seed, 'borghese')
  const { map, levels, spots } = seed
  const { at, meshes, reachable } = seedMapFixture(map, levels)
  const main = at('ground', [15, -3.5], -0.45)
  const garden = at('ground', [8, 21])
  const services = at('basement', [15, 18])

  it('joins the three floors by stair and lift', () => {
    expect(meshes.connections).toEqual({
      pedestrian: { lifts: 2, stairs: 1 },
      wheelchair: { lifts: 2, stairs: 0 },
    })
  })

  it('walks from the main entrance to every work and down to the services', () => {
    for (const spot of Object.values(spots)) {
      expect(reachable(meshes.pedestrian, main, at(spot.level, spot.position))).toBe(true)
    }
    expect(reachable(meshes.pedestrian, main, services)).toBe(true)
  })

  it('takes wheelchairs in from the garden door and up by lift', () => {
    for (const spot of Object.values(spots)) {
      expect(reachable(meshes.wheelchair, garden, at(spot.level, spot.position))).toBe(true)
    }
    expect(reachable(meshes.wheelchair, garden, services)).toBe(true)
    // Three 15 cm steps at the main entrance: a climb a wheelchair refuses.
    expect(reachable(meshes.wheelchair, main, at('ground', [15, 3]))).toBe(false)
  })

  it('places each catalog work as an item under its own floor', () => {
    const nodes = map.nodes as Record<string, { parentId?: string | null }>
    for (const [key, spot] of Object.entries(spots)) {
      const item = nodes[`item_seed_borghese_${key.replaceAll('-', '_')}`]
      expect(item?.parentId).toBe(levels[spot.level].id)
    }
  })

  it('keeps the entrance ids saved tours reference', () => {
    const ids = Object.values(map.nodes).flatMap((node) => {
      const entrance = ExitEntranceNode.safeParse(node)
      return entrance.success ? [entrance.data.id] : []
    })
    expect(ids).toEqual(
      expect.arrayContaining(['exitEntrance_borghese_main', 'exitEntrance_borghese_garden']),
    )
  })
})
