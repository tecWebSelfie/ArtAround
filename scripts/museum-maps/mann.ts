import { museumMapKit } from '../map-kit'

/**
 * MANN's schematic map for the seed: the Egyptian and epigraphic rooms below
 * ground, the Farnese collection on the ground floor, the mosaics on the
 * mezzanine (a storey of its own, lower than the others, not a shared ordinal
 * with an offset) and the Salone della Meridiana on top. The Scalone d'onore
 * is two straight stairs, and the lifts serve every floor
 * (`reports/Supporto multipiano navigazione museo.md`). The plan is credible,
 * not surveyed.
 *
 * The entrance id `exitEntrance_mann_main` is the one saved tours reference:
 * never rename it.
 */
export function createMannMap() {
  const kit = museumMapKit('mann', {
    site: [
      [-6, -6],
      [32, -6],
      [32, 24],
      [-6, 24],
    ],
  })
  const basement = kit.level('Piano interrato', -1, 3)
  const ground = kit.level('Piano terra', 0, 4.2)
  const mezzanine = kit.level('Ammezzato', 1, 2.2)
  const first = kit.level('Primo piano', 2, 3.6)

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
    {
      level: basement,
      prefix: 'B',
      names: ['Anticamera egizia', 'Corridoio interrato', 'Sala egizia'],
    },
    { level: ground, prefix: 'G', names: ['Atrio', 'Corridoio', 'Sala Farnese'] },
    {
      level: mezzanine,
      prefix: 'M',
      names: ['Galleria dei mosaici', 'Corridoio ammezzato', 'Sala dei mosaici'],
    },
    {
      level: first,
      prefix: 'F',
      names: ['Antisala', 'Corridoio nobile', 'Salone della Meridiana'],
    },
  ] as const
  for (const { level, prefix, names } of rooms) {
    const label = String(level.name)
    kit.room(level, names[0]!, `${prefix}1`, [0, 0, 26, 8], kit.palette.stone)
    kit.room(level, names[1]!, `${prefix}2`, [0, 8, 26, 4], kit.palette.stone)
    kit.room(level, names[2]!, `${prefix}3`, [0, 12, 26, 6], kit.palette.ochre)
    partition(
      level,
      `Facciata sud ${label}`,
      [0, 0],
      [26, 0],
      level === ground
        ? [{ at: 13, name: 'Ingresso principale', width: 2.4, state: 'open' as DoorState }]
        : [],
    )
    partition(level, `Facciata ovest ${label}`, [0, 0], [0, 18])
    partition(level, `Facciata nord ${label}`, [0, 18], [26, 18])
    partition(
      level,
      `Facciata est ${label}`,
      [26, 0],
      [26, 18],
      level === ground
        ? [{ at: 10, name: 'Uscita di sicurezza', width: 1.1, state: 'closed' as DoorState }]
        : [],
    )
    partition(
      level,
      `Parete corridoio ${label}`,
      [0, 8],
      [26, 8],
      [
        { at: 5, name: `Passaggio ovest ${label}` },
        { at: 21, name: `Passaggio est ${label}` },
      ],
    )
    partition(
      level,
      `Parete sala ${label}`,
      [0, 12],
      [26, 12],
      [{ at: 13, name: `Passaggio sala ${label}` }],
    )
  }

  // Forecourt in front of the main entrance, flush with the ground floor.
  kit.slab(ground, 'Piazzale ingresso', [
    [11, -2],
    [15, -2],
    [15, 0],
    [11, 0],
  ])

  // The Scalone d'onore: ground to the mezzanine, then on to the first floor,
  // the flights offset so the wells do not sit on each other. Lifts serve all.
  kit.stair({ from: ground, to: mezzanine, name: 'Scalone primo tratto', position: [2, 0, 1] })
  kit.stair({ from: mezzanine, to: first, name: 'Scalone secondo tratto', position: [24, 0, 1] })
  kit.lift({ from: basement, to: first, name: 'Ascensore', position: [20, 0, 10] })

  kit.service(ground, 'Biglietteria', 'infoPoint', [6, 0, 3])
  kit.service(ground, 'Bookshop', 'shop', [20, 0, 3])
  kit.service(ground, 'Caffetteria', 'food', [16, 0, 3])
  kit.service(basement, 'Bagni', 'bathrooms', [13, 0, 14])

  kit.entrance(ground, 'Ingresso principale', [13, 0.05, -1], {
    id: 'exitEntrance_mann_main',
  })
  kit.entrance(ground, 'Uscita di sicurezza', [25.5, 0.05, 10], { direction: 'exit' })

  const levels = { basement, ground, mezzanine, first }
  /** Where each catalog work stands: the room and its level-local plan point. */
  const spots: Record<string, { level: keyof typeof levels; position: [number, number] }> = {
    'ercole-farnese': { level: 'ground', position: [8, 14] },
    'toro-farnese': { level: 'ground', position: [18, 14] },
    'mosaico-alessandro': { level: 'mezzanine', position: [13, 14] },
  }

  return { map: kit.map(), kit, levels, spots }
}
