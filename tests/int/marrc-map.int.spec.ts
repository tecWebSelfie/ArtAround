import { describe, expect, it } from 'vitest'
import { ExitEntranceNode } from '@/features/map-editor/museum-plugin/exit-entrance-node'
import { createMarrcMap } from '../../scripts/museum-maps/marrc'
import { placeCatalogWorks, seedMapFixture } from '../helpers/seed-map'

/**
 * The MArRC's seed map (`scripts/museum-maps/marrc.ts`): four floors joined
 * by three offset stairs for walkers and the lift for everyone, every catalog
 * work reachable from the main entrance.
 */
describe('the MArRC map', { timeout: 300_000 }, () => {
  const seed = createMarrcMap()
  placeCatalogWorks(seed, 'marrc')
  const { map, levels, spots } = seed
  const { at, meshes, reachable, withoutLift } = seedMapFixture(map, levels)
  const main = at('levelD', [12, -1])

  it('joins the four floors by three stairs and one lift', () => {
    expect(meshes.connections).toEqual({
      pedestrian: { lifts: 3, stairs: 3 },
      wheelchair: { lifts: 3, stairs: 0 },
    })
  })

  it('walks from the main entrance to every work, even avoiding the lift', () => {
    for (const spot of Object.values(spots)) {
      const point = at(spot.level, spot.position)
      expect(reachable(meshes.pedestrian, main, point)).toBe(true)
      expect(withoutLift(main, point)).toBe(true)
    }
  })

  it('takes wheelchairs to every work by lift', () => {
    for (const spot of Object.values(spots)) {
      expect(reachable(meshes.wheelchair, main, at(spot.level, spot.position))).toBe(true)
    }
  })

  it('places each catalog work as an item under its own floor', () => {
    const nodes = map.nodes as Record<string, { parentId?: string | null }>
    for (const [key, spot] of Object.entries(spots)) {
      expect(nodes[`item_seed_marrc_${key.replaceAll('-', '_')}`]?.parentId).toBe(
        levels[spot.level].id,
      )
    }
  })

  it('keeps the entrance id saved tours reference', () => {
    const ids = Object.values(map.nodes).flatMap((node) => {
      const entrance = ExitEntranceNode.safeParse(node)
      return entrance.success ? [entrance.data.id] : []
    })
    expect(ids).toContain('exitEntrance_marrc_main')
  })
})
