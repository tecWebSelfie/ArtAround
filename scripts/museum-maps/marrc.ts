import { museumMapKit } from '../map-kit'

/**
 * MArRC's schematic map for the seed: level D at the ground floor with the
 * Bronzes, levels C, B and A above it (the real museum numbers its levels
 * A–E and the visit descends through them), the terrace on top, and the
 * bookshop and services at the entrance. One stair between each pair of
 * floors, offset so the wells do not stack, and one lift serving all four
 * (`reports/Supporto multipiano navigazione museo.md`). The plan is credible,
 * not surveyed.
 *
 * The entrance id `exitEntrance_marrc_main` is the one saved tours reference:
 * never rename it.
 */
export function createMarrcMap() {
  const kit = museumMapKit('marrc', {
    site: [
      [-6, -6],
      [30, -6],
      [30, 24],
      [-6, 24],
    ],
  })
  const levelD = kit.level('Livello D', 0, 4)
  const levelC = kit.level('Livello C', 1, 3.6)
  const levelB = kit.level('Livello B', 2, 3.6)
  const levelA = kit.level('Livello A', 3, 3.6)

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
    { level: levelD, prefix: 'D', names: ['Atrio', 'Corridoio', 'Sala dei Bronzi'] },
    { level: levelC, prefix: 'C', names: ['Sala C', 'Corridoio C', 'Sala C est'] },
    { level: levelB, prefix: 'B', names: ['Sala B', 'Corridoio B', 'Sala B est'] },
    { level: levelA, prefix: 'A', names: ['Sala A', 'Corridoio A', 'Terrazza'] },
  ] as const
  for (const { level, prefix, names } of rooms) {
    const label = String(level.name)
    kit.room(level, names[0]!, `${prefix}1`, [0, 0, 24, 8], kit.palette.ochre)
    kit.room(level, names[1]!, `${prefix}2`, [0, 8, 24, 4], kit.palette.stone)
    kit.room(level, names[2]!, `${prefix}3`, [0, 12, 24, 6], kit.palette.ochre)
    partition(
      level,
      `Facciata sud ${label}`,
      [0, 0],
      [24, 0],
      level === levelD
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
      level === levelD
        ? [{ at: 10, name: 'Uscita di sicurezza', width: 1.1, state: 'closed' as DoorState }]
        : [],
    )
    partition(
      level,
      `Parete corridoio ${label}`,
      [0, 8],
      [24, 8],
      [
        { at: 5, name: `Passaggio ovest ${label}` },
        { at: 21, name: `Passaggio est ${label}` },
      ],
    )
    partition(
      level,
      `Parete sala ${label}`,
      [0, 12],
      [24, 12],
      [{ at: 12, name: `Passaggio sala ${label}` }],
    )
  }

  // Forecourt in front of the main entrance, flush with the ground floor.
  kit.slab(levelD, 'Piazzale ingresso', [
    [10, -2],
    [14, -2],
    [14, 0],
    [10, 0],
  ])

  // One stair between each pair of floors, at a different x each time, and
  // one lift serving all four.
  kit.stair({ from: levelD, to: levelC, name: 'Scala D-C', position: [2, 0, 1] })
  kit.stair({ from: levelC, to: levelB, name: 'Scala C-B', position: [22, 0, 1] })
  kit.stair({ from: levelB, to: levelA, name: 'Scala B-A', position: [14, 0, 1] })
  kit.lift({ from: levelD, to: levelA, name: 'Ascensore', position: [12, 0, 10] })

  kit.service(levelD, 'Biglietteria', 'infoPoint', [6, 0, 3])
  kit.service(levelD, 'Bookshop', 'shop', [18, 0, 3])
  kit.service(levelD, 'Bagni', 'bathrooms', [12, 0, 14])

  kit.entrance(levelD, 'Ingresso principale', [12, 0.05, -1], {
    id: 'exitEntrance_marrc_main',
  })
  kit.entrance(levelD, 'Uscita di sicurezza', [23.5, 0.05, 10], { direction: 'exit' })

  const levels = { levelD, levelC, levelB, levelA }
  /** Where each catalog work stands: the room and its level-local plan point. */
  const spots: Record<string, { level: keyof typeof levels; position: [number, number] }> = {
    'bronzo-a': { level: 'levelD', position: [8, 14] },
    'bronzo-b': { level: 'levelD', position: [16, 14] },
    'testa-filosofo': { level: 'levelC', position: [12, 4] },
    'dioscuri-locri': { level: 'levelB', position: [12, 4] },
  }

  return { map: kit.map(), kit, levels, spots }
}
