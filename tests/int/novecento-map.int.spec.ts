import { describe, expect, it } from 'vitest'
import { ExitEntranceNode } from '@/features/map-editor/museum-plugin/exit-entrance-node'
import { createNovecentoMap } from '../../scripts/museum-maps/novecento'
import { placeCatalogWorks, seedMapFixture } from '../helpers/seed-map'

/**
 * The Novecento's seed map (`scripts/museum-maps/novecento.ts`): three floors
 * joined by two stairs for walkers and the lift for everyone (wheelchairs
 * cannot take a stair), every catalog work reachable from the main entrance.
 */
describe('the Novecento map', { timeout: 300_000 }, () => {
  const seed = createNovecentoMap()
  placeCatalogWorks(seed, 'novecento')
  const { map, levels, spots } = seed
  const { at, meshes, reachable, withoutLift } = seedMapFixture(map, levels)
  const main = at('ground', [12, -1])

  it('joins the three floors by two stairs and one lift', () => {
    expect(meshes.connections).toEqual({
      pedestrian: { lifts: 2, stairs: 2 },
      wheelchair: { lifts: 2, stairs: 0 },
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
      expect(nodes[`item_seed_novecento_${key.replaceAll('-', '_')}`]?.parentId).toBe(
        levels[spot.level].id,
      )
    }
  })

  it('keeps the entrance id saved tours reference', () => {
    const ids = Object.values(map.nodes).flatMap((node) => {
      const entrance = ExitEntranceNode.safeParse(node)
      return entrance.success ? [entrance.data.id] : []
    })
    expect(ids).toContain('exitEntrance_novecento_main')
  })
})
