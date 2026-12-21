import { ItemNode } from '@pascal-app/core'
import { describe, expect, it } from 'vitest'
import { outlinedWorks } from '@/features/tour-navigation/lib/work-outlines'
import { createTwoFloorMuseumMap } from '@/mocks/two-floor-museum.mock'

// The 3D map outlines every work so artworks stand apart from walls. On
// stacked floors Pascal hides the levels above the one shown, but the
// outline pass drew the hidden works' silhouettes anyway: a work upstairs
// floated as an outline over the ground floor.
describe('outlinedWorks', () => {
  const map = createTwoFloorMuseumMap()
  const nodes = map.nodes as Record<string, unknown>
  const ground = Object.values(nodes).find(
    (node) => (node as { type?: string; level?: number }).type === 'level',
  ) as { id: string }
  const work = (id: string, parentId: string) =>
    ItemNode.parse({
      id,
      parentId,
      position: [8, 0, 2],
      asset: {
        id: `object_${id}`,
        name: id,
        category: 'museum-objects',
        src: '/work.glb',
        thumbnail: '',
      },
    })
  const all = {
    ...nodes,
    item_down: work('item_down', ground.id),
    item_up: work('item_up', 'level_two_floor_upper'),
  }

  it('outlines only the works on the floor shown', () => {
    expect(outlinedWorks(all, { levelId: ground.id })).toEqual({
      plain: ['item_down'],
      focused: [],
    })
    expect(
      outlinedWorks(all, { levelId: 'level_two_floor_upper', opened: 'object_item_up' }),
    ).toEqual({ plain: [], focused: ['item_up'] })
  })

  it('outlines every work without a floor shown, the hovered one focused', () => {
    expect(outlinedWorks(all, { hovered: 'item_down' })).toEqual({
      plain: ['item_up'],
      focused: ['item_down'],
    })
  })
})
