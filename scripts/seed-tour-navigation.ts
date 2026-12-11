/** Idempotent local fixture: no paid generation, no changes to existing museum records. */
import { config as loadEnv } from 'dotenv'
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { getPayload } from 'payload'
import { extractID } from 'payload/shared'
import { ItemNode, LevelNode, SlabNode, ZoneNode } from '@pascal-app/core'
import { generateSoloNavMesh } from 'navcat/blocks'
import { getPositionsAndIndices } from 'navcat/three'
import { Mesh, PlaneGeometry } from 'three'
import { createMuseumMap } from '../src/mocks/museum.mock'
import { museumNavMeshOptions } from '../src/features/tour-navigation/lib/navmesh-options'

loadEnv({ path: ['.env.local', '.env'] })

const WEST_HALL_ID = 'zone_navigation_fixture_west'

/**
 * Two named rooms either side of x = 6, so route directions have rooms to
 * name and nearby suggestions have rooms to enter: Object 1 stands in the
 * West hall, Objects 2 and 3 in the East hall.
 */
function addFixtureRooms(nodes: Record<string, unknown>) {
  const level = Object.values(nodes).find((node) => LevelNode.safeParse(node).success) as
    { id: string; children?: string[] } | undefined
  if (!level) return
  const rooms = [
    { id: WEST_HALL_ID, name: 'West hall', x: 0 },
    { id: 'zone_navigation_fixture_east', name: 'East hall', x: 6 },
  ].map(({ id, name, x }) =>
    ZoneNode.parse({
      id,
      name,
      parentId: level.id,
      polygon: [
        [x, 0],
        [x + 6, 0],
        [x + 6, 8],
        [x, 8],
      ],
    }),
  )
  for (const room of rooms) nodes[room.id] = room
  level.children = [...(level.children ?? []), ...rooms.map(({ id }) => id)]
}
const { default: config } = await import('../src/payload.config')
const payload = await getPayload({ config })
console.info('Payload ready; creating or reusing the navigation fixture.')
const label = '[DEV] Tour navigation'
const existing = await payload.find({
  collection: 'museums',
  where: { name: { equals: label } },
  depth: 0,
  limit: 1,
})
let museum = existing.docs[0]

if (!museum) {
  const contents = await Promise.all(
    ['First stop', 'Second stop', 'Side discovery'].map(async (title) => {
      const found = await payload.find({
        collection: 'contents',
        where: { title: { equals: `${label}: ${title}` } },
        locale: 'en',
        limit: 1,
        depth: 0,
      })
      return (
        found.docs[0] ??
        payload.create({
          collection: 'contents',
          locale: 'en',
          data: {
            title: `${label}: ${title}`,
            difficulty: 'easy',
            objects: {},
            body: {
              root: {
                type: 'root',
                version: 1,
                direction: 'ltr',
                format: '',
                indent: 0,
                children: [
                  {
                    type: 'paragraph',
                    version: 1,
                    children: [
                      { type: 'text', version: 1, text: `Development fixture — ${title}.` },
                    ],
                  },
                ],
              },
            },
          },
        })
      )
    }),
  )
  const existingObject = await payload.find({
    collection: 'objects',
    where: { name: { equals: `${label}: Object 1` } },
    locale: 'en',
    depth: 0,
    limit: 1,
  })
  const existingModel = existingObject.docs[0]?.model
  const modelId = existingModel
    ? extractID(existingModel)
    : (
        await payload.create({
          collection: 'objectsModels',
          filePath: resolve('public/models/Avatar.glb'),
          data: { userGenerated: true },
        })
      ).id
  const objects = await Promise.all(
    contents.map(async (content, index) => {
      const found = await payload.find({
        collection: 'objects',
        where: { name: { equals: `${label}: Object ${index + 1}` } },
        locale: 'en',
        limit: 1,
        depth: 0,
      })
      return (
        found.docs[0] ??
        payload.create({
          collection: 'objects',
          context: { skipMintModelGeneration: true },
          locale: 'en',
          data: { name: `${label}: Object ${index + 1}`, contents: [content.id], model: modelId },
        })
      )
    }),
  )
  const map = createMuseumMap('navigation_fixture', { width: 12, depth: 8, partitions: [] })
  const level = LevelNode.parse(
    Object.values(map.nodes).find((node) => LevelNode.safeParse(node).success),
  )
  map.nodes[level.id] = level
  const slab = SlabNode.parse({
    parentId: level.id,
    polygon: [
      [0, 0],
      [12, 0],
      [12, 8],
      [0, 8],
    ],
    thickness: 0.2,
  })
  map.nodes[slab.id] = slab
  const positions: [number, number, number][] = [
    [2, 0, 2],
    [8, 0, 2],
    [8, 0, 6],
  ]
  const items = objects.map((object, index) =>
    ItemNode.parse({
      parentId: level.id,
      position: positions[index],
      asset: {
        id: object.id,
        name: object.name,
        category: 'museum-objects',
        src: 'http://localhost:3000/models/Avatar.glb',
        thumbnail: '',
      },
    }),
  )
  for (const item of items) map.nodes[item.id] = item
  level.children = [...(level.children ?? []), slab.id, ...items.map(({ id }) => id)]
  addFixtureRooms(map.nodes)
  const floor = new Mesh(new PlaneGeometry(12, 8).rotateX(-Math.PI / 2).translate(6, 0, 4))
  const [vertices, indices] = getPositionsAndIndices([floor])
  const { navMesh } = generateSoloNavMesh({ positions: vertices, indices }, museumNavMeshOptions)
  floor.geometry.dispose()
  museum = await payload.create({
    collection: 'museums',
    locale: 'en',
    data: {
      name: label,
      accessibility: { isAccessible: false },
      // The fixture museum's theme (DESIGN.md → The Museum Primary Rule): a
      // dark, non-reserved violet, so the dark-contrast spec can lock the
      // museum-mode invariants against a palette that is invisible on the
      // dark page when drawn with the filled step. Set only on creation, like
      // every other fixture field: an existing record is never touched.
      brandColor: '#4a2d8e',
      shortDescription: 'A local fixture for tour navigation testing.',
      ticketInfo: { label: 'Development fixture — free entry' },
      location: { address: 'Development fixture', city: 'Test', latlng: [9.19, 45.46] },
      // Placing the objects on the map is what makes the museum exhibit them
      // (`museums.objects` is derived on save).
      map,
      navMesh,
    },
  })
}

/** A fixture stop's document, found by its English title. */
const stopByTitle = async (title: string) =>
  (
    await payload.find({
      collection: 'contents',
      where: { title: { equals: `${label}: ${title}` } },
      locale: 'en',
      limit: 1,
      depth: 0,
    })
  ).docs[0]

// Tours own their museum link (`tours.museum`), so they come after the
// museum — and outside the block above: a fixture museum from an earlier
// seed can outlive its tour (a test may delete it), and the spec fixture
// needs the tour back.
const existingTour = await payload.find({
  collection: 'tours',
  where: { title: { equals: label } },
  limit: 1,
  depth: 0,
})
if (!existingTour.docs[0]) {
  // One lookup per title, in visiting order: an `in` query returns its docs
  // in any order, and the tour's step 0 must stay Object 1's First stop —
  // the QR spec scans that content into the step 0 `/open` modal.
  const firstStop = await stopByTitle('First stop')
  const secondStop = await stopByTitle('Second stop')
  if (!firstStop || !secondStop) {
    throw new Error('The fixture stops are gone: seed the base data again (`pnpm seed:e2e`).')
  }
  await payload.create({
    collection: 'tours',
    data: { title: label, contents: [firstStop.id, secondStop.id], museum: museum.id },
  })
}
// Fixtures seeded before route directions existed get their rooms added once.
const savedMap = museum.map as { nodes?: Record<string, unknown> } | null | undefined
if (savedMap?.nodes && !(WEST_HALL_ID in savedMap.nodes)) {
  addFixtureRooms(savedMap.nodes)
  museum = await payload.update({
    collection: 'museums',
    id: museum.id,
    locale: 'en',
    data: { map: savedMap },
  })
  console.info('Added West/East hall rooms to the existing fixture map.')
}
const fixtureObjects = await payload.find({
  collection: 'objects',
  where: { name: { like: `${label}: Object` } },
  locale: 'en',
  depth: 0,
  sort: 'name',
  limit: 3,
})
// Found by title: tours seeded before `tours.museum` existed have no museum
// link, so they are linked here (the navigation route needs it).
const fixtureTour = await payload.find({
  collection: 'tours',
  where: { title: { equals: label } },
  limit: 1,
  depth: 0,
})
const fixtureTourDoc = fixtureTour.docs[0]
const tourId = fixtureTourDoc?.id
// Also when it points elsewhere: a fixture museum deleted and recreated
// (e.g. to reset its map) leaves the tour linked to the old id.
const linkedMuseum = fixtureTour.docs[0]?.museum
const linkedMuseumId = typeof linkedMuseum === 'object' ? linkedMuseum?.id : linkedMuseum
if (tourId && linkedMuseumId !== museum.id) {
  await payload.update({ collection: 'tours', id: tourId, data: { museum: museum.id }, depth: 0 })
  console.info('Linked the fixture tour to its museum.')
}
// A short end-of-tour quiz, so the quiz and the group quiz can be tested.
// Tour-owned questions (no `relatedTo`): they live and die with this tour.
if (tourId && !fixtureTourDoc?.quiz?.questions?.length) {
  const questions = await Promise.all(
    [
      {
        prompt: 'Which hall is Object 1 in?',
        correctAnswer: 'West hall',
        wrong: ['East hall', 'North hall', 'The garden'],
      },
      {
        prompt: 'How many stops does this tour have?',
        correctAnswer: 'Two',
        wrong: ['One', 'Three', 'Five'],
      },
    ].map(({ prompt, correctAnswer, wrong }) =>
      payload.create({
        collection: 'quizQuestions',
        data: {
          prompt,
          correctAnswer,
          wrongAnswers: wrong.map((text) => ({ text })),
          difficulty: 'medium',
        },
        locale: 'en',
        depth: 0,
      }),
    ),
  )
  await payload.update({
    collection: 'tours',
    id: tourId,
    data: { quiz: { questions: questions.map(({ id }) => id) } },
    depth: 0,
  })
  console.info('Added a two-question quiz to the fixture tour.')
}
// A second tour with a stop nobody can visit: its content is about no object
// (like a work taken off the map), between the two real stops. Navigation must
// drop it before the visitor sees anything: "Stop 1 of 2", no placeholder in the
// stepper (tests/e2e/tour-navigation.e2e.spec.ts). Found by title, so re-runs
// reuse it.
const gapTourTitle = `${label}: with an unavailable stop`
let gapTourId: string | undefined
let emptyTourId: string | undefined
const first = await stopByTitle('First stop')
const second = await stopByTitle('Second stop')
if (first && second) {
  const gap =
    (await stopByTitle('Unavailable stop')) ??
    (await payload.create({
      collection: 'contents',
      locale: 'en',
      data: {
        title: `${label}: Unavailable stop`,
        difficulty: 'easy',
        objects: {},
        body: {
          root: {
            type: 'root',
            version: 1,
            direction: 'ltr',
            format: '',
            indent: 0,
            children: [
              {
                type: 'paragraph',
                version: 1,
                children: [{ type: 'text', version: 1, text: 'Development fixture: no object.' }],
              },
            ],
          },
        },
      },
    }))
  const existingGapTour = await payload.find({
    collection: 'tours',
    where: { title: { equals: gapTourTitle } },
    limit: 1,
    depth: 0,
  })
  const gapContents = [first.id, gap.id, second.id]
  const gapTour = existingGapTour.docs[0]
  gapTourId = (
    gapTour ??
    (await payload.create({
      collection: 'tours',
      data: { title: gapTourTitle, contents: gapContents, museum: museum.id },
    }))
  ).id
  // A third tour whose every stop is unavailable (two contents about no
  // object): it has no visitable stop, so no list offers it, its page has no
  // "Start tour" and its link keeps working (tests/e2e/tour-page.e2e.spec.ts).
  const emptyTourTitle = `${label}: with no visitable stop`
  const secondGap =
    (await stopByTitle('Unavailable stop 2')) ??
    (await payload.create({
      collection: 'contents',
      locale: 'en',
      data: {
        title: `${label}: Unavailable stop 2`,
        difficulty: 'easy',
        objects: {},
        body: gap.body,
      },
    }))
  const existingEmpty = await payload.find({
    collection: 'tours',
    where: { title: { equals: emptyTourTitle } },
    limit: 1,
    depth: 0,
  })
  emptyTourId = (
    existingEmpty.docs[0] ??
    (await payload.create({
      collection: 'tours',
      data: { title: emptyTourTitle, contents: [gap.id, secondGap.id], museum: museum.id },
    }))
  ).id
  // A reused tour keeps its stops in this exact order, whatever earlier runs left.
  const kept = (gapTour?.contents ?? []).map((stop) => (typeof stop === 'string' ? stop : stop.id))
  if (gapTour && kept.join() !== gapContents.join()) {
    await payload.update({
      collection: 'tours',
      id: gapTour.id,
      data: { contents: gapContents },
      depth: 0,
    })
  }
}
// Not under test-results/: Playwright empties that folder when a run starts.
await mkdir('.e2e-fixtures', { recursive: true })
await writeFile(
  '.e2e-fixtures/tour-navigation-fixture.json',
  JSON.stringify(
    {
      museumId: museum.id,
      tourId,
      // The tour with an unavailable stop between its two real ones.
      unavailableTourId: gapTourId,
      // A tour whose every stop is unavailable: listed nowhere, no "Start tour".
      emptyTourId,
      // Object 1 is in the West hall; Objects 2 and 3 are in the East hall.
      objectIds: fixtureObjects.docs.map(({ id }) => id),
      // Tours open inside their museum's navigation (tourNavigationPath).
      url: `http://localhost:3000/en/museum/${museum.id}/navigation/tour/${tourId}/0`,
    },
    null,
    2,
  ),
)
console.info(
  `Tour fixture: http://localhost:3000/en/museum/${museum.id}/navigation/tour/${tourId}/0`,
)
await payload.destroy()
process.exit(0)
