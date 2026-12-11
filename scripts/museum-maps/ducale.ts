import { museumMapKit } from '../map-kit'

/**
 * Palazzo Ducale's schematic map for the seed: the Porta del Frumento, the
 * courtyard and the café on the ground floor, the first noble floor above and
 * the institutional rooms on top, with the Museum Store by the exit. The Scala
 * d'Oro is two straight flights and the lift serves every floor; the real
 * visit climbs and descends between floors
 * (`reports/Supporto multipiano navigazione museo.md`). The plan is credible,
 * not surveyed.
 *
 * The entrance id `exitEntrance_ducale_main` is the one saved tours reference:
 * never rename it.
 */
export function createDucaleMap() {
  const kit = museumMapKit('ducale', {
    site: [
      [-6, -6],
      [36, -6],
      [36, 28],
      [-6, 28],
    ],
  })
  const ground = kit.level('Piano terra', 0, 4)
  const first = kit.level('Primo piano nobile', 1, 3.8)
  const second = kit.level('Secondo piano', 2, 3.6)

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
    { level: ground, prefix: 'G', names: ['Porta del Frumento', 'Cortile', 'Caffetteria'] },
    {
      level: first,
      prefix: 'F',
      names: ['Primo piano nobile', 'Corridoio nobile', 'Sala dello Scrutinio'],
    },
    { level: second, prefix: 'S', names: ['Sale istituzionali', 'Corridoio alto', 'Museum Store'] },
  ] as const
  for (const { level, prefix, names } of rooms) {
    const label = String(level.name)
    kit.room(level, names[0]!, `${prefix}1`, [0, 0, 30, 8], kit.palette.stone)
    kit.room(level, names[1]!, `${prefix}2`, [0, 8, 30, 8], kit.palette.stone)
    kit.room(level, names[2]!, `${prefix}3`, [0, 16, 30, 6], kit.palette.rose)
    partition(
      level,
      `Facciata sud ${label}`,
      [0, 0],
      [30, 0],
      level === ground
        ? [{ at: 15, name: 'Ingresso principale', width: 2.4, state: 'open' as DoorState }]
        : [],
    )
    partition(level, `Facciata ovest ${label}`, [0, 0], [0, 22])
    partition(level, `Facciata nord ${label}`, [0, 22], [30, 22])
    partition(
      level,
      `Facciata est ${label}`,
      [30, 0],
      [30, 22],
      level === ground
        ? [{ at: 12, name: 'Uscita del Museum Store', width: 2, state: 'open' as DoorState }]
        : [],
    )
    partition(
      level,
      `Parete cortile ${label}`,
      [0, 8],
      [30, 8],
      [
        { at: 8, name: `Passaggio ovest ${label}` },
        { at: 22, name: `Passaggio est ${label}` },
      ],
    )
    partition(
      level,
      `Parete sala ${label}`,
      [0, 16],
      [30, 16],
      [{ at: 15, name: `Passaggio sala ${label}` }],
    )
  }

  // Forecourt in front of the Porta del Frumento, flush with the ground floor.
  kit.slab(ground, 'Piazzale ingresso', [
    [13, -2],
    [17, -2],
    [17, 0],
    [13, 0],
  ])

  // The Scala d'Oro, two offset flights, and one lift serving every floor.
  kit.stair({ from: ground, to: first, name: 'Scala d’Oro primo tratto', position: [2, 0, 1] })
  kit.stair({ from: first, to: second, name: 'Scala d’Oro secondo tratto', position: [28, 0, 1] })
  kit.lift({ from: ground, to: second, name: 'Ascensore', position: [15, 0, 10] })

  kit.service(ground, 'Caffetteria', 'food', [15, 0, 19])
  kit.service(ground, 'Bookshop', 'shop', [25, 0, 19])
  kit.service(ground, 'Bagni', 'bathrooms', [8, 0, 19])
  kit.service(ground, 'Biglietteria', 'infoPoint', [20, 0, 3])

  kit.entrance(ground, 'Ingresso principale', [15, 0.05, -1], {
    id: 'exitEntrance_ducale_main',
  })
  kit.entrance(ground, 'Uscita del Museum Store', [29.5, 0.05, 12], { direction: 'exit' })

  const levels = { ground, first, second }
  /** Where each catalog work stands: the room and its level-local plan point. */
  const spots: Record<string, { level: keyof typeof levels; position: [number, number] }> = {
    'leone-carpaccio': { level: 'first', position: [8, 4] },
    'paradiso-tintoretto': { level: 'first', position: [22, 4] },
    'trionfo-venezia': { level: 'second', position: [15, 4] },
  }

  return { map: kit.map(), kit, levels, spots }
}
