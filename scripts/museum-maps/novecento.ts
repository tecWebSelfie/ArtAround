import { museumMapKit } from '../map-kit'

/**
 * Museo del Novecento's schematic map for the seed: the entrance hall with the
 * reception on the ground floor, the Futurist and painting rooms above it, up
 * to the top floor with the sculptures and the terrace. The real museum climbs
 * by a spiral ramp, escalators and lifts; the plan is credible, not surveyed
 * (`reports/Supporto multipiano navigazione museo.md`), so the ramp becomes
 * two straight stairs (walkers) and the lift serves every floor.
 *
 * The entrance id `exitEntrance_novecento_main` is the one saved tours
 * reference: never rename it.
 */
export function createNovecentoMap() {
  const kit = museumMapKit('novecento', {
    site: [
      [-6, -6],
      [30, -6],
      [30, 24],
      [-6, 24],
    ],
  })
  const ground = kit.level('Piano terra', 0, 3.8)
  const first = kit.level('Primo piano', 1, 3.6)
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
    { level: ground, prefix: 'G', names: ['Atrio', 'Corridoio', 'Sala Fontana'] },
    {
      level: first,
      prefix: 'F',
      names: ['Sala del Quarto Stato', 'Corridoio superiore', 'Sala dei futuristi'],
    },
    {
      level: second,
      prefix: 'S',
      names: ['Sala delle forme uniche', 'Corridoio alto', 'Terrazza'],
    },
  ] as const
  for (const { level, prefix, names } of rooms) {
    const label = String(level.name)
    kit.room(level, names[0]!, `${prefix}1`, [0, 0, 24, 10], kit.palette.blue)
    kit.room(level, names[1]!, `${prefix}2`, [0, 10, 24, 4], kit.palette.stone)
    kit.room(level, names[2]!, `${prefix}3`, [0, 14, 24, 4], kit.palette.rose)
    partition(
      level,
      `Facciata sud ${label}`,
      [0, 0],
      [24, 0],
      level === ground
        ? [{ at: 12, name: 'Ingresso principale', width: 2.4, state: 'open' as DoorState }]
        : [],
    )
    partition(level, `Facciata ovest ${label}`, [0, 0], [0, 18])
    partition(level, `Facciata nord ${label}`, [0, 18], [24, 18])
    partition(
      level,
      `Facciata est ${label}`,
      [24, 0],
      [24, 18],
      level === ground
        ? [{ at: 12, name: 'Uscita di sicurezza', width: 1.1, state: 'closed' as DoorState }]
        : [],
    )
    partition(
      level,
      `Parete corridoio ${label}`,
      [0, 10],
      [24, 10],
      [
        { at: 6, name: `Passaggio ovest ${label}` },
        { at: 18, name: `Passaggio est ${label}` },
      ],
    )
    partition(
      level,
      `Parete sala ${label}`,
      [0, 14],
      [24, 14],
      [{ at: 12, name: `Passaggio sala ${label}` }],
    )
  }

  // Forecourt in front of the main entrance, flush with the ground floor.
  kit.slab(ground, 'Piazzale ingresso', [
    [10, -2],
    [14, -2],
    [14, 0],
    [10, 0],
  ])

  // Two straight stairs, offset so their wells do not sit on each other, and
  // one lift serving all three floors.
  kit.stair({ from: ground, to: first, name: 'Scala primo piano', position: [2, 0, 1] })
  kit.stair({ from: first, to: second, name: 'Scala secondo piano', position: [20, 0, 1] })
  kit.lift({ from: ground, to: second, name: 'Ascensore', position: [12, 0, 12] })

  kit.service(ground, 'Biglietteria', 'infoPoint', [12, 0, 3])
  kit.service(ground, 'Bagni', 'bathrooms', [20, 0, 3])

  const entrances = {
    main: kit.entrance(ground, 'Ingresso principale', [12, 0.05, -1], {
      id: 'exitEntrance_novecento_main',
    }),
  }
  kit.entrance(ground, 'Uscita di sicurezza', [23.5, 0.05, 12], { direction: 'exit' })

  const levels = { ground, first, second }
  /** Where each catalog work stands: the room and its level-local plan point. */
  const spots: Record<string, { level: keyof typeof levels; position: [number, number] }> = {
    'quarto-stato': { level: 'first', position: [12, 5] },
    'forme-uniche': { level: 'second', position: [12, 5] },
    elasticita: { level: 'second', position: [8, 5] },
  }

  return { map: kit.map(), kit, levels, entrances, spots }
}
