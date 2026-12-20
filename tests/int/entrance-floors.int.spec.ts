import { describe, expect, it } from 'vitest'
import { entranceFloors } from '@/features/tour-navigation/components/EntrancePins'
import { museumMapKit } from '../../scripts/map-kit'

/**
 * The landing's entrances on other floors (`entranceFloors`): named with the
 * floor the map gives them, the name directions use too.
 */
describe('entrances on other floors', () => {
  it('carry the map’s own floor name', () => {
    const kit = museumMapKit('floors')
    const ground = kit.level('Piano terra', 0, 3.8)
    const first = kit.level('Piano nobile', 1, 3.8)
    const main = kit.entrance(ground, 'Ingresso', [1, 0, 0])
    const upper = kit.entrance(first, 'Ponte', [5, 0, 0])
    const { others } = entranceFloors(
      kit.map().nodes,
      [
        { id: main.id, name: 'Ingresso' },
        { id: upper.id, name: 'Ponte' },
      ],
      main.id,
    )
    expect(others).toEqual([
      { id: upper.id, name: 'Ponte', floor: 1, floorName: 'Piano nobile', above: true },
    ])
  })
})
