import { museumMapKit } from '../map-kit'

/**
 * Museo Galileo's schematic map for the seed: the entrance hall and services
 * on the ground floor, the first-floor rooms (I–IX, Galileo's own room VII) and
 * the second-floor rooms (X–XVIII), joined by one stair and one lift, as the
 * real museum has (`reports/Supporto multipiano navigazione museo.md`). The
 * plan is credible, not surveyed.
 *
 * The entrance id `exitEntrance_galileo_main` is the one saved tours
 * reference: never rename it.
 */
export function createGalileoMap() {
  const kit = museumMapKit('galileo', {
    site: [
      [-5, -5],
      [25, -5],
      [25, 21],
      [-5, 21],
    ],
  })
  const ground = kit.level('Piano terra', 0, 3.6)
  const first = kit.level('Primo piano', 1, 3.4)
  const second = kit.level('Secondo piano', 2, 3.4)

  type DoorState = 'opening' | 'open' | 'closed'
  const partition = (
    level: ReturnType<typeof kit.level>,
    name: string,
    start: [number, number],
    end: [number, number],
    doors: { at: number; name: string; width?: number; state?: DoorState }[] = [],
  ) => {
    const host = kit.wall(level, name, start, end)
    for (const door of doors) kit.door(host, door.at, door.name, door.width, door.state)
    return host
  }

  const rooms = [
    { level: ground, prefix: 'G', names: ['Atrio', 'Corridoio', 'Servizi'] },
    { level: first, prefix: 'F', names: ['Sale I-IX', 'Corridoio superiore', 'Sala VII'] },
    { level: second, prefix: 'S', names: ['Sale X-XVIII', 'Corridoio alto', 'Terrazza'] },
  ] as const
  for (const { level, prefix, names } of rooms) {
    const label = String(level.name)
    kit.room(level, names[0]!, `${prefix}1`, [0, 0, 20, 8], kit.palette.ochre)
    kit.room(level, names[1]!, `${prefix}2`, [0, 8, 20, 4], kit.palette.stone)
    kit.room(level, names[2]!, `${prefix}3`, [0, 12, 20, 4], kit.palette.blue)
    partition(
      level,
      `Facciata sud ${label}`,
      [0, 0],
      [20, 0],
      level === ground
        ? [{ at: 10, name: 'Ingresso principale', width: 2.4, state: 'open' as DoorState }]
        : [],
    )
    partition(level, `Facciata ovest ${label}`, [0, 0], [0, 16])
    partition(level, `Facciata nord ${label}`, [0, 16], [20, 16])
    partition(
      level,
      `Facciata est ${label}`,
      [20, 0],
      [20, 16],
      level === ground
        ? [{ at: 10, name: 'Uscita di sicurezza', width: 1.1, state: 'closed' as DoorState }]
        : [],
    )
    partition(
      level,
      `Parete corridoio ${label}`,
      [0, 8],
      [20, 8],
      [
        { at: 5, name: `Passaggio ovest ${label}` },
        { at: 17, name: `Passaggio est ${label}` },
      ],
    )
    partition(
      level,
      `Parete sala ${label}`,
      [0, 12],
      [20, 12],
      [{ at: 10, name: `Passaggio sala ${label}` }],
    )
  }

  // Forecourt in front of the main entrance, flush with the ground floor.
  kit.slab(ground, 'Piazzale ingresso', [
    [8, -2],
    [12, -2],
    [12, 0],
    [8, 0],
  ])

  // One stair, offset between floors, and one lift serving all three.
  kit.stair({ from: ground, to: first, name: 'Scala primo piano', position: [2, 0, 1] })
  kit.stair({ from: first, to: second, name: 'Scala secondo piano', position: [18, 0, 1] })
  kit.lift({ from: ground, to: second, name: 'Ascensore', position: [14, 0, 10.5] })

  kit.service(ground, 'Biglietteria', 'infoPoint', [6, 0, 3])
  kit.service(ground, 'Bookshop', 'shop', [14, 0, 3])
  kit.service(ground, 'Bagni', 'bathrooms', [10, 0, 14])

  kit.entrance(ground, 'Ingresso principale', [10, 0.05, -1], {
    id: 'exitEntrance_galileo_main',
  })
  kit.entrance(ground, 'Uscita di sicurezza', [19.5, 0.05, 10], { direction: 'exit' })

  const levels = { ground, first, second }
  /** Where each catalog work stands: the room and its level-local plan point. */
  const spots: Record<string, { level: keyof typeof levels; position: [number, number] }> = {
    'cannocchiale-galileo': { level: 'first', position: [10, 4] },
    'sfera-armillare': { level: 'second', position: [10, 4] },
    'dito-galileo': { level: 'second', position: [6, 4] },
  }

  return { map: kit.map(), kit, levels, spots }
}
