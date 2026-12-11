import { museumMapKit } from '../map-kit'

/**
 * The Pinacoteca Nazionale di Bologna's schematic map for the seed: three
 * floors (basement services, ground entrance, first-floor galleries), a
 * straight main stair and a lift serving all of them, two entrances -- the
 * main one up a flight of steps, the step-free one from Via Belle Arti 48 --
 * emergency exits stored closed, a raised bookshop behind two steps, and a
 * closed gallery door that turns the direct way into a detour.
 *
 * The plan is credible, not surveyed (the room numbering of the real museum
 * is uncertain): the structure follows the published accessibility notes
 * (`reports/Supporto multipiano navigazione museo.md`). Works are placed by
 * the seed in these rooms, by hand; the rooms are numbered across the whole
 * museum (G, F, B prefixes) so the kit's ids stay unique.
 *
 * Still to add: the ramp between the first floor's sub-levels (Pascal has no
 * ramp node; it is a wedge block, and `map-nav-geometry.ts` reads blocks as
 * bounding boxes today).
 */
export function createPinacotecaMap() {
  const kit = museumMapKit('pinacoteca', {
    site: [
      [-5, -5],
      [45, -5],
      [45, 29],
      [-5, 29],
    ],
  })
  const basement = kit.level('Piano interrato', -1, 3)
  const ground = kit.level('Piano terra', 0, 3.8)
  const first = kit.level('Primo piano', 1, 3.6)

  type DoorState = 'opening' | 'open' | 'closed'
  /** A wall and the doors in it, one call per partition. */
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

  // Ground floor: the entrance hall, the ticket office, the bookshop (two
  // steps up), the corridor with the lift, the court and the two wings.
  kit.room(ground, 'Scalone', 'G1', [0, 0, 6, 10], kit.palette.stone)
  kit.room(ground, 'Atrio', 'G2', [6, 0, 16, 10], kit.palette.stone)
  kit.room(ground, 'Biglietteria', 'G3', [22, 0, 12, 10], kit.palette.wood)
  kit.room(ground, 'Bookshop', 'G4', [34, 0, 6, 10], kit.palette.wood, {
    elevation: 0.35,
    // The steps rise through this well, clear of the raised floor above them.
    holes: [
      [
        [34, 4],
        [36, 4],
        [36, 6],
        [34, 6],
      ],
    ],
  })
  kit.room(ground, 'Corridoio', 'G5', [0, 10, 40, 6], kit.palette.stone)
  kit.room(ground, 'Ala ovest', 'G6', [0, 16, 12, 8], kit.palette.blue)
  kit.room(ground, 'Cortile', 'G7', [12, 16, 16, 8], kit.palette.garden)
  kit.room(ground, 'Ala est', 'G8', [28, 16, 12, 8], kit.palette.blue)

  partition(
    ground,
    'Facciata sud',
    [0, 0],
    [40, 0],
    [{ at: 20, name: 'Ingresso principale', width: 2.4, state: 'open' }],
  )
  partition(
    ground,
    'Facciata ovest',
    [0, 0],
    [0, 24],
    [{ at: 12, name: 'Ingresso accessibile', width: 1.6, state: 'open' }],
  )
  partition(
    ground,
    'Facciata nord',
    [0, 24],
    [40, 24],
    [
      { at: 10, name: 'Uscita di sicurezza ovest', width: 1.1, state: 'closed' },
      { at: 30, name: 'Uscita di sicurezza est', width: 1.1, state: 'closed' },
    ],
  )
  partition(ground, 'Facciata est', [40, 0], [40, 24])
  partition(
    ground,
    'Parete corridoio sud',
    [0, 10],
    [40, 10],
    [
      { at: 3, name: 'Passaggio scalone' },
      { at: 14, name: 'Passaggio atrio' },
      { at: 28, name: 'Passaggio biglietteria' },
    ],
  )
  partition(
    ground,
    'Parete corridoio nord',
    [0, 16],
    [40, 16],
    [
      { at: 6, name: 'Passaggio ala ovest' },
      { at: 20, name: 'Passaggio cortile' },
      { at: 34, name: 'Passaggio ala est' },
    ],
  )
  partition(ground, 'Parete scalone', [6, 0], [6, 10], [{ at: 5, name: 'Atrio e scalone' }])
  partition(
    ground,
    'Parete biglietteria',
    [22, 0],
    [22, 10],
    [{ at: 5, name: 'Atrio e biglietteria' }],
  )
  partition(
    ground,
    'Parete bookshop',
    [34, 0],
    [34, 10],
    [{ at: 5, name: 'Biglietteria e bookshop' }],
  )
  partition(
    ground,
    'Parete ala ovest',
    [12, 16],
    [12, 24],
    [{ at: 4, name: 'Ala ovest e cortile' }],
  )
  partition(ground, 'Parete ala est', [28, 16], [28, 24], [{ at: 4, name: 'Cortile e ala est' }])

  // The bookshop's two steps: a walker climbs them, a wheelchair stays out.
  kit.block(ground, 'Gradino bookshop 1', [34.5, 0, 5], [1, 0.15, 2], kit.palette.stone)
  kit.block(ground, 'Gradino bookshop 2', [35.5, 0, 5], [1, 0.3, 2], kit.palette.stone)

  // The step-free entrance's forecourt, flush with the ground floor.
  kit.slab(ground, 'Piazzale accessibile', [
    [-2, 10],
    [0, 10],
    [0, 14],
    [-2, 14],
  ])

  // Four steps up to the main entrance from the forecourt: 15 cm risers are
  // under a walker's climb (17 cm) and far over a wheelchair's (2 cm).
  kit.slab(
    ground,
    'Piazzale ingresso',
    [
      [18, -5],
      [22, -5],
      [22, -4],
      [18, -4],
    ],
    { elevation: -0.55 },
  )
  for (const [index, top] of [-0.4, -0.25, -0.1, 0.05].entries()) {
    kit.block(
      ground,
      `Gradino ingresso ${index + 1}`,
      [20, -0.55, -3.5 + index],
      [4, top + 0.55, 1],
      kit.palette.stone,
    )
  }

  // First floor: the galleries, a corridor, a court open to the ground (no
  // slab), and a closed door between two rooms that both open on the corridor.
  kit.room(first, 'Sala 1', 'F1', [0, 0, 10, 10], kit.palette.blue)
  kit.room(first, 'Sala 2', 'F2', [10, 0, 10, 10], kit.palette.blue)
  kit.room(first, 'Sala 3', 'F3', [20, 0, 10, 10], kit.palette.blue)
  kit.room(first, 'Sala 4', 'F4', [30, 0, 10, 10], kit.palette.blue)
  kit.room(first, 'Corridoio superiore', 'F5', [0, 10, 40, 6], kit.palette.stone)
  kit.room(first, 'Sala 5', 'F6', [0, 16, 12, 8], kit.palette.rose)
  kit.room(first, 'Sala 6', 'F7', [28, 16, 12, 8], kit.palette.rose)

  partition(first, 'Facciata sud primo piano', [0, 0], [40, 0])
  partition(first, 'Facciata ovest primo piano', [0, 0], [0, 24])
  partition(first, 'Facciata nord primo piano', [0, 24], [40, 24])
  partition(first, 'Facciata est primo piano', [40, 0], [40, 24])
  partition(
    first,
    'Parete corridoio sud primo piano',
    [0, 10],
    [40, 10],
    [
      { at: 5, name: 'Passaggio sala 1' },
      { at: 15, name: 'Passaggio sala 2', state: 'open' },
      { at: 25, name: 'Passaggio sala 3' },
      { at: 35, name: 'Passaggio sala 4' },
    ],
  )
  partition(
    first,
    'Parete corridoio nord ovest',
    [0, 16],
    [12, 16],
    [{ at: 6, name: 'Passaggio sala 5' }],
  )
  partition(first, 'Parete cortile', [12, 16], [28, 16])
  partition(
    first,
    'Parete corridoio nord est',
    [28, 16],
    [40, 16],
    [{ at: 6, name: 'Passaggio sala 6' }],
  )
  partition(
    first,
    'Parete sala 1 e 2',
    [10, 0],
    [10, 10],
    [{ at: 5, name: 'Sala 1 e 2', state: 'open' }],
  )
  partition(
    first,
    'Parete sala 2 e 3',
    [20, 0],
    [20, 10],
    [{ at: 5, name: 'Sala 2 e 3', state: 'closed' }],
  )
  partition(first, 'Parete sala 3 e 4', [30, 0], [30, 10], [{ at: 5, name: 'Sala 3 e 4' }])
  partition(first, 'Parete cortile ovest', [12, 16], [12, 24])
  partition(first, 'Parete cortile est', [28, 16], [28, 24])

  // Basement: services only, reached by lift (no stair goes down).
  kit.room(basement, 'Corridoio interrato', 'B1', [0, 10, 40, 6], kit.palette.stone)
  kit.room(basement, 'Bagni', 'B2', [8, 16, 10, 8], kit.palette.stone)
  kit.room(basement, 'Deposito', 'B3', [24, 16, 8, 8], kit.palette.dark)
  partition(basement, 'Facciata sud interrato', [0, 0], [40, 0])
  partition(basement, 'Facciata ovest interrato', [0, 0], [0, 24])
  partition(basement, 'Facciata nord interrato', [0, 24], [40, 24])
  partition(basement, 'Facciata est interrato', [40, 0], [40, 24])
  partition(basement, 'Parete corridoio sud interrato', [0, 10], [40, 10])
  partition(
    basement,
    'Parete corridoio nord interrato',
    [0, 16],
    [40, 16],
    [
      { at: 12, name: 'Passaggio bagni' },
      { at: 28, name: 'Passaggio deposito', state: 'closed' },
    ],
  )
  partition(basement, 'Parete bagni ovest', [8, 16], [8, 24])
  partition(basement, 'Parete bagni est', [18, 16], [18, 24])
  partition(basement, 'Parete deposito ovest', [24, 16], [24, 24])
  partition(basement, 'Parete deposito est', [32, 16], [32, 24])

  // The only vertical circulation: the stair (walkers) and the lift (all).
  kit.stair({ from: ground, to: first, name: 'Scalone principale', position: [1.5, 0, 1] })
  kit.lift({ from: basement, to: first, name: 'Ascensore', position: [22, 0, 13] })

  kit.service(basement, 'Bagni', 'bathrooms', [13, 0, 20])
  kit.service(ground, 'Bookshop', 'shop', [37, 0.35, 5])
  kit.service(ground, 'Biglietteria e informazioni', 'infoPoint', [27, 0, 5])

  const entrances = {
    main: kit.entrance(ground, 'Ingresso principale', [20, -0.55, -4.5]),
    accessible: kit.entrance(ground, 'Ingresso accessibile', [-1, 0.05, 12]),
  }
  kit.entrance(ground, 'Uscita di sicurezza ovest', [10, 0.05, 23.5], { direction: 'exit' })
  kit.entrance(ground, 'Uscita di sicurezza est', [30, 0.05, 23.5], { direction: 'exit' })

  return { map: kit.map(), kit, levels: { basement, ground, first }, entrances }
}
