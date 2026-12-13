import { describe, expect, it } from 'vitest'
import { validateBuildJson, ItemNode, LevelNode } from '@pascal-app/core'
import { museumRooms, roomAt } from '@/features/museums/lib/museum-rooms'
import { placeableObjectAsset } from '@/features/object-models/lib/object-assets'
import { createRealisticMuseumMap } from '@/mocks/museum-map.mock'
import { exhibitionRooms, placeObjects, worksSeededInServiceRooms } from '../../scripts/catalog-map'

/**
 * Where the catalog seed stands the works on a museum's map
 * (`scripts/seed-catalog.ts`). Regression: it went round every room, so on
 * the deployed site Bernini's Proserpina stood in the Borghese bookshop and
 * Caravaggio's basket in its café (the visit planner read those rooms out),
 * other works in the accessible toilets, and works sharing a room stood on
 * one point.
 */
const SERVICE_ROOMS = ['Bookshop', 'Foyer e biglietteria', 'Servizi accessibili', 'Caffetteria']
const works = (count: number) =>
  Array.from({ length: count }, (_, index) => ({
    id: `0000000000000000000000${String(index).padStart(2, '0')}`,
    name: `Work ${index}`,
  }))
const freshMap = () => validateBuildJson(createRealisticMuseumMap('placement-spec')).parsed!

describe('catalog works on a museum map', () => {
  it('stand in exhibition rooms only, never the services', () => {
    const map = placeObjects(freshMap(), works(16))
    const { rooms, objects } = museumRooms(map.nodes)
    expect(objects).toHaveLength(16)
    for (const { point } of objects) {
      expect(SERVICE_ROOMS).not.toContain(roomAt(rooms, point)?.name)
    }
    expect(exhibitionRooms(map.nodes).map((room) => room.name)).not.toContain('Caffetteria')
  })

  it('never share a point when they share a room', () => {
    const { objects } = museumRooms(placeObjects(freshMap(), works(16)).nodes)
    const points = new Set(objects.map(({ point }) => point.join()))
    expect(points.size).toBe(objects.length)
  })

  it('are moved out of a service room an earlier seed put them in', () => {
    const map = freshMap()
    const nodes = map.nodes as Record<string, unknown>
    const level = Object.values(nodes).find((node) => LevelNode.safeParse(node).success) as {
      id: string
      children?: string[]
    }
    // The old seed's signature: the centre of the café (x 26–30, z 0–6).
    const [work] = works(1)
    const item = ItemNode.parse({
      parentId: level.id,
      position: [28, 0, 3],
      asset: placeableObjectAsset(work!),
    })
    nodes[item.id] = item
    level.children = [...(level.children ?? []), item.id]
    expect(worksSeededInServiceRooms(map, new Set([work!.id]))).toEqual([work!.id])
    // A work standing elsewhere in a service room is staff's choice.
    ;(nodes[item.id] as { position: number[] }).position = [27, 0, 2]
    expect(worksSeededInServiceRooms(map, new Set([work!.id]))).toEqual([])
  })
})
