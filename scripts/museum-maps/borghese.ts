import { museumMapKit } from '../map-kit'

/**
 * Galleria Borghese's schematic map for the seed: the sculpture rooms on the
 * ground floor, the picture gallery upstairs, and the ticket desk, shop, café
 * and toilets in the basement, reached by the lift. The casino's main entrance
 * is up three steps; the garden entrance at the back is step-free, which is
 * the one wheelchairs use. The plan is credible, not surveyed
 * (`reports/Supporto multipiano navigazione museo.md`).
 *
 * The entrance ids `exitEntrance_borghese_main` and `..._garden` are the ones
 * saved tours reference: never rename them.
 */
export function createBorgheseMap() {
  const kit = museumMapKit('borghese', {
    site: [
      [-6, -6],
      [36, -6],
      [36, 26],
      [-6, 26],
    ],
  })
  const basement = kit.level('Piano interrato', -1, 3)
  const ground = kit.level('Piano terra', 0, 4)
  const first = kit.level('Primo piano', 1, 3.6)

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

  // Ground floor: the sculpture gallery, the corridor with the lift, the
  // loggia to the garden.
  kit.room(ground, 'Salone delle sculture', 'G1', [0, 0, 30, 12], kit.palette.stone)
  kit.room(ground, 'Corridoio', 'G2', [0, 12, 30, 4], kit.palette.stone)
  kit.room(ground, 'Loggia del giardino', 'G3', [0, 16, 30, 4], kit.palette.garden)
  partition(
    ground,
    'Facciata sud',
    [0, 0],
    [30, 0],
    [{ at: 15, name: 'Ingresso principale', width: 2, state: 'open' }],
  )
  partition(ground, 'Facciata ovest', [0, 0], [0, 20])
  partition(
    ground,
    'Facciata nord',
    [0, 20],
    [30, 20],
    [{ at: 8, name: 'Ingresso del giardino', width: 2, state: 'open' }],
  )
  partition(
    ground,
    'Facciata est',
    [30, 0],
    [30, 20],
    [{ at: 10, name: 'Uscita di sicurezza', width: 1.1, state: 'closed' }],
  )
  partition(
    ground,
    'Parete corridoio sud',
    [0, 12],
    [30, 12],
    [
      { at: 3, name: 'Passaggio scalone' },
      { at: 15, name: 'Passaggio salone' },
      { at: 25, name: 'Passaggio deposito' },
    ],
  )
  partition(
    ground,
    'Parete loggia',
    [0, 16],
    [30, 16],
    [
      { at: 10, name: 'Passaggio loggia' },
      { at: 24, name: 'Passaggio caffetteria' },
    ],
  )

  // The main entrance's three steps: a walker climbs them, a wheelchair uses
  // the garden door instead.
  kit.slab(
    ground,
    'Piazzale ingresso',
    [
      [12, -4],
      [18, -4],
      [18, -3],
      [12, -3],
    ],
    { elevation: -0.45 },
  )
  for (const [index, top] of [-0.3, -0.15, 0].entries()) {
    kit.block(
      ground,
      `Gradino ingresso ${index + 1}`,
      [15, -0.45, -2.5 + index],
      [6, top + 0.45, 1],
      kit.palette.stone,
    )
  }
  kit.slab(ground, 'Piazzale giardino', [
    [6, 20],
    [10, 20],
    [10, 22],
    [6, 22],
  ])

  // First floor: the picture gallery and its two wings.
  kit.room(first, 'Galleria', 'F1', [0, 0, 30, 12], kit.palette.blue)
  kit.room(first, 'Corridoio superiore', 'F2', [0, 12, 30, 4], kit.palette.stone)
  kit.room(first, 'Sala del paesaggio', 'F3', [0, 16, 30, 4], kit.palette.rose)
  partition(first, 'Facciata sud primo piano', [0, 0], [30, 0])
  partition(first, 'Facciata ovest primo piano', [0, 0], [0, 20])
  partition(first, 'Facciata nord primo piano', [0, 20], [30, 20])
  partition(first, 'Facciata est primo piano', [30, 0], [30, 20])
  partition(
    first,
    'Parete corridoio sud primo piano',
    [0, 12],
    [30, 12],
    [
      { at: 5, name: 'Passaggio galleria ovest' },
      { at: 15, name: 'Passaggio galleria' },
      { at: 25, name: 'Passaggio galleria est' },
    ],
  )
  partition(first, 'Parete paesaggio', [0, 16], [30, 16], [{ at: 15, name: 'Passaggio paesaggio' }])

  // Basement: the services, reached by lift (no stair goes down).
  kit.room(basement, 'Corridoio interrato', 'B1', [0, 12, 30, 4], kit.palette.stone)
  kit.room(basement, 'Servizi', 'B2', [6, 16, 18, 4], kit.palette.stone)
  partition(basement, 'Facciata sud interrato', [0, 0], [30, 0])
  partition(basement, 'Facciata ovest interrato', [0, 0], [0, 20])
  partition(basement, 'Facciata nord interrato', [0, 20], [30, 20])
  partition(basement, 'Facciata est interrato', [30, 0], [30, 20])
  partition(basement, 'Parete corridoio sud interrato', [0, 12], [30, 12])
  partition(basement, 'Parete servizi', [0, 16], [30, 16], [{ at: 15, name: 'Passaggio servizi' }])
  partition(basement, 'Parete servizi ovest', [6, 16], [6, 20])
  partition(basement, 'Parete servizi est', [24, 16], [24, 20])

  // One grand stair to the gallery, one lift serving every floor.
  kit.stair({ from: ground, to: first, name: 'Scalone', position: [2, 0, 1] })
  kit.lift({ from: basement, to: first, name: 'Ascensore', position: [22, 0, 14] })

  kit.service(basement, 'Biglietteria', 'infoPoint', [9, 0, 18])
  kit.service(basement, 'Bookshop', 'shop', [13, 0, 18])
  kit.service(basement, 'Caffetteria', 'food', [17, 0, 18])
  kit.service(basement, 'Bagni', 'bathrooms', [21, 0, 18])

  const entrances = {
    main: kit.entrance(ground, 'Ingresso principale', [15, -0.45, -3.5], {
      id: 'exitEntrance_borghese_main',
    }),
    garden: kit.entrance(ground, 'Ingresso del giardino', [8, 0.05, 21], {
      id: 'exitEntrance_borghese_garden',
    }),
  }
  kit.entrance(ground, 'Uscita di sicurezza', [29.5, 0.05, 10], { direction: 'exit' })

  const levels = { basement, ground, first }
  /** Where each catalog work stands: the room and its level-local plan point. */
  const spots: Record<string, { level: keyof typeof levels; position: [number, number] }> = {
    'ratto-proserpina': { level: 'ground', position: [8, 6] },
    'apollo-dafne': { level: 'ground', position: [15, 6] },
    'paolina-borghese': { level: 'ground', position: [22, 6] },
    'canestra-frutta': { level: 'first', position: [15, 6] },
  }

  return { map: kit.map(), kit, levels, entrances, spots }
}
