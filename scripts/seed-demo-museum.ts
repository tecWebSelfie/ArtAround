/**
 * Seeds the project's demo museum, the real Pinacoteca Nazionale di Bologna
 * the course specification asks for: a three-floor map of its own
 * (`scripts/museum-maps/pinacoteca.ts`) with 16 placed works, their contents
 * (one paid, some for children) written by the `autore1`/`autore2` accounts,
 * four tours with their logistic directions (three of at least ten works, one
 * with a quiz, and a family tour) and both navmeshes. Data lives in
 * `demo-museum-data.ts`; the required accounts in `src/seed-accounts.ts`.
 *
 *   pnpm seed:demo
 *
 * Idempotent: records are matched by name/title and updated in place, so IDs
 * (and URLs) survive re-runs; the map and navmeshes are rebuilt every time.
 * Unlike `seed-tour-navigation.ts` (the e2e fixture, kept minimal on
 * purpose), nothing tests depend on reads this museum.
 *
 * The navmeshes are built from the saved map by the seed map kit
 * (`map-kit.ts`: `mapNavigationMeshes`, both navcat profiles, then floor
 * connections), because Pascal's navigation geometry needs a rendered scene.
 * Saving the map in the editor replaces them with Pascal's
 * (`generateMuseumNavMeshesFromSceneRegistry`).
 */
import { convertHTMLToLexical, editorConfigFactory } from '@payloadcms/richtext-lexical'
import { config as loadEnv } from 'dotenv'
import { JSDOM } from 'jsdom'
import { mkdir, writeFile } from 'node:fs/promises'
import { createLocalReq, getPayload, type Payload } from 'payload'
import { ItemNode, LevelNode, validateBuildJson, type ParsedBuildJson } from '@pascal-app/core'
import type { NavMesh } from 'navcat'
import { createRealisticMuseumMap } from '../src/mocks/museum-map.mock'
import { placeableObjectAsset } from '../src/features/object-models/lib/object-assets'
import { PROJECT_ACCOUNTS } from '../src/seed-accounts'
import { importWikidataSubjects } from '../src/tasks/importWikidataSubjects'
import { demoMuseumMap } from './demo-museum-map'
import { routeLength } from './demo-museum-navigation'
import { generateMapNavMeshes } from './map-kit'
import {
  mapMayBeReplaced,
  mapState,
  readSeedMapState,
  saveSeedMapState,
  SEED_MAP_VERSION,
} from './seed-map-state'
import { offlineWikidataFetch } from './offline-wikidata'
import { MUSEUM, OBJECTS, SUBJECT_CONTENTS, TOURS, type DemoAuthor } from './demo-museum-data'
import { backfillDemoPhotos, backfillThumbnails, objectThumbnail } from './seed-demo-museum-media'
import { backfillDemoQuizExplanations } from './seed-demo-quiz'

export const MAP_KEY = 'demo_pinacoteca'
export { routeLength }

/** Updates the first match or creates it, keeping IDs stable across runs. */
async function upsert<T extends { id: string | number }>(
  payload: Payload,
  collection: 'objects' | 'contents' | 'tours' | 'museums',
  field: string,
  value: string,
  data: Record<string, unknown>,
): Promise<T> {
  const found = await payload.find({
    collection,
    where: { [field]: { equals: value } },
    locale: 'en',
    depth: 0,
    limit: 1,
  })
  // Demo objects have no 3D model: never queue Mint generation for them. The
  // Wikidata import runs below, right away, instead of as a queued job.
  const context = { skipMintModelGeneration: true, skipWikidataImport: true }
  const options = { collection, locale: 'en' as const, depth: 0, context, data: data as never }
  return (found.docs[0]
    ? await payload.update({ ...options, id: found.docs[0].id })
    : await payload.create(options)) as unknown as T
}

type DemoOrigin = (typeof OBJECTS)[number]
type Ids = Map<string, string>
type CategoryIds = (slugs: string[]) => (string | number)[]
type AuthorId = (username: DemoAuthor) => string

/**
 * The specification's accounts (created by the base seed too): the demo
 * contents are theirs, so the examiners can log in as their authors.
 */
async function seedAccounts(payload: Payload): Promise<AuthorId> {
  const userIdByUsername = new Map<string, string>()
  for (const account of PROJECT_ACCOUNTS) {
    const found = await payload.find({
      collection: 'users',
      where: { username: { equals: account.username } },
      depth: 0,
      limit: 1,
    })
    const user = found.docs[0] ?? (await payload.create({ collection: 'users', data: account }))
    userIdByUsername.set(account.username, String(user.id))
  }
  return (username) => userIdByUsername.get(username)!
}

/** Contents first: an object needs at least one, and owns its contents. */
async function seedObjectsAndContents(
  payload: Payload,
  categoryIds: CategoryIds,
  authorId: AuthorId,
) {
  const contentIdByTitle: Ids = new Map()
  const objectIdByKey: Ids = new Map()
  const objectByContentTitle = new Map<string, DemoOrigin>()
  for (const object of OBJECTS) {
    const contentIds: string[] = []
    for (const content of object.contents) {
      const doc = await upsert<{ id: string }>(payload, 'contents', 'title', content.title, {
        title: content.title,
        bodyHTML: content.bodyHTML,
        difficulty: content.difficulty,
        audience: content.audience ?? 'everyone',
        price: content.price ?? null,
        sources: content.sources ?? [],
        categories: categoryIds(object.categories),
        author: authorId(content.author),
        objects: {},
      })
      contentIds.push(String(doc.id))
      contentIdByTitle.set(content.title, String(doc.id))
      objectByContentTitle.set(content.title, object)
    }
    const doc = await upsert<{ id: string }>(payload, 'objects', 'name', object.name, {
      name: object.name,
      wikidataId: object.wikidataId,
      inventoryNumber: object.inventoryNumber ?? null,
      artist: object.artist,
      dating: object.dating,
      description: object.description,
      provenance: object.provenance,
      condition: object.condition,
      creditLine: object.creditLine,
      rights: object.rights,
      categories: categoryIds(object.categories),
      contents: contentIds,
      thumbnail: await objectThumbnail(payload, object),
    })
    objectIdByKey.set(object.key, String(doc.id))
  }
  console.info(`${OBJECTS.length} objects and ${contentIdByTitle.size} contents ready.`)
  return { contentIdByTitle, objectIdByKey, objectByContentTitle }
}

/**
 * Authors, movements and events from each work's Wikidata item, read from
 * the recorded snapshot: the seed never calls Wikidata (offline boot), and a
 * live import would save each subject in every language at network speed.
 */
async function linkWikidataSubjects(payload: Payload, objectIdByKey: Ids) {
  const localReq = await createLocalReq({}, payload)
  const wikidata = await offlineWikidataFetch()
  let linkedSubjects = 0
  for (const [key, id] of objectIdByKey) {
    try {
      linkedSubjects += (await importWikidataSubjects(localReq, id, wikidata)).subjects
    } catch (error) {
      console.warn(`No Wikidata subjects for "${key}": ${String(error)}`)
    }
  }
  console.info(`${linkedSubjects} subject links from Wikidata.`)
}

/** Contents about a subject rather than a work (an item about an artist). */
async function seedSubjectContents(payload: Payload, authorId: AuthorId) {
  for (const subjectContent of SUBJECT_CONTENTS) {
    const subject = (
      await payload.find({
        collection: 'subjects',
        where: { wikidataId: { equals: subjectContent.wikidataId } },
        depth: 0,
        limit: 1,
      })
    ).docs[0]
    if (!subject) continue
    const doc = await upsert<{ id: string }>(payload, 'contents', 'title', subjectContent.title, {
      title: subjectContent.title,
      bodyHTML: subjectContent.bodyHTML,
      difficulty: subjectContent.difficulty,
      audience: 'everyone',
      sources: subjectContent.sources ?? [],
      author: authorId(subjectContent.author),
      objects: {},
    })
    const contents = new Set([...(subject.contents ?? []).map(String), String(doc.id)])
    await payload.update({
      collection: 'subjects',
      id: subject.id,
      depth: 0,
      data: { contents: [...contents] },
    })
  }
}

/**
 * Pascal's schema accepts plain http only on localhost, so any http origin
 * (e.g. a LAN address for phone testing) becomes localhost. An https one (a
 * deploy, run by the boot seed) is kept as it is: baking localhost there
 * would point visitors' browsers at their own machine.
 */
function localhostAsset(asset: ReturnType<typeof placeableObjectAsset>) {
  for (const field of ['src', 'thumbnail'] as const) {
    const url = new URL(asset[field] as string)
    if (url.protocol === 'http:') asset[field] = `http://localhost:3000${url.pathname}`
  }
  return asset
}

/** The works' plan points the single-floor demo map was seeded with (map v1). */
const LEGACY_WORK_POINTS: Record<string, [number, number]> = {
  giotto: [2.5, 11.3],
  vitale: [5.5, 11.3],
  cossa: [8.5, 11.3],
  francia: [3, 18.7],
  perugino: [8, 18.7],
  raphael: [9.8, 22.8],
  parmigianino: [12.6, 22.6],
  titian: [15, 19.6],
  ludovico: [15, 11.6],
  agostino: [12.6, 14.4],
  annibale: [20.8, 11],
  'reni-innocents': [28.8, 10.8],
  'reni-plague': [28.8, 13.4],
  'reni-mother': [28.8, 18],
  domenichino: [28.8, 21],
  guercino: [21, 22.8],
}

/**
 * The demo map with its works placed and both navmeshes: what the seed saves,
 * and what the protected-seed branch rebuilds. `objectIdByKey` are the
 * Payload object ids the items point at.
 */
export function buildDemoMuseumMap(objectIdByKey: Map<string, string>) {
  // The map is the Pinacoteca builder's (`scripts/museum-maps/pinacoteca.ts`)
  // and each work's stored point is level-local, as Pascal stores it.
  const { map, levels, at, entrance, accessibleEntrance } = demoMuseumMap()
  for (const object of OBJECTS) {
    const id = objectIdByKey.get(object.key)!
    // Demo objects have no Mint model: the default info standee stands in.
    const asset = localhostAsset(
      placeableObjectAsset({ id, name: object.name, model: null, thumbnail: null }),
    )
    const level = levels[object.level]
    const item = ItemNode.parse({
      id: `item_${MAP_KEY}_${object.key.replace(/-/g, '_')}`,
      parentId: level.id,
      position: [object.position[0], 0, object.position[1]],
      asset,
    })
    ;(map.nodes as Record<string, unknown>)[item.id] = item
    level.children = [...level.children, item.id] as typeof level.children
  }

  // Both navmeshes from the saved map, with a measurement for the boot's
  // memory budget (`reports/Guida Fase 2 builder mappe.md`, step 2).
  console.info('Generating the walking and wheelchair navmeshes…')
  const started = performance.now()
  const rssBefore = process.memoryUsage().rss
  const {
    pedestrian: navMesh,
    wheelchair: navMeshWheelchair,
    connections,
  } = generateMapNavMeshes(map)
  const rssAfter = process.memoryUsage().rss
  console.info(
    `Navmeshes of ${MAP_KEY}: ${Math.round(performance.now() - started)} ms, ` +
      `RSS +${Math.round((rssAfter - rssBefore) / 2 ** 20)} MiB, ` +
      `${connections.pedestrian.lifts} lift and ${connections.pedestrian.stairs} stair links`,
  )
  return { map, navMesh, navMeshWheelchair, at, entrance, accessibleEntrance }
}

/**
 * Replaces the demo museum's map when it is still exactly what an older seed
 * wrote (`scripts/seed-map-state.ts`), with only what derives from the map:
 * works, navmeshes and tour lengths. Contents and tour texts stay the staff's.
 * Returns whether it replaced it.
 *
 * First adoption has no marker yet: the stored map is compared with the
 * single-floor fixture and the works' old points. A map seeded by an even
 * older layout will not match and is left alone, as any staff edit would be.
 */
export async function seedDemoMapIfIntact(payload: Payload): Promise<boolean> {
  // The marker first: on the usual boot this seed version already wrote the
  // map and there is nothing to judge, so the museum is never read.
  const marker = await readSeedMapState(payload, MAP_KEY)
  if (marker && marker.mapVersion >= SEED_MAP_VERSION) return false
  // Only the map is judged (and the id written back): not the two navmeshes.
  const found = await payload.find({
    collection: 'museums',
    where: { name: { equals: MUSEUM.name } },
    select: { map: true },
    limit: 1,
    depth: 0,
    overrideAccess: true,
  })
  const museum = found.docs[0]
  if (!museum) return false
  const existingMap = validateBuildJson(museum.map).parsed
  if (!existingMap) return false

  const objectDocs = await payload.find({
    collection: 'objects',
    where: { name: { in: OBJECTS.map((object) => object.name) } },
    locale: 'en',
    limit: 100,
    depth: 0,
    overrideAccess: true,
  })
  const idByName = new Map(objectDocs.docs.map((doc) => [doc.name, String(doc.id)]))
  // Not every work resolved: this database is not the demo's, leave it alone.
  if (OBJECTS.some((object) => !idByName.has(object.name))) return false
  const legacy = () => {
    const legacyMap = createRealisticMuseumMap(MAP_KEY)
    const legacyLevel = Object.values(legacyMap.nodes).find(
      (node) => LevelNode.safeParse(node).success,
    ) as { id: string }
    const placements = OBJECTS.flatMap((object) => {
      const objectId = idByName.get(object.name)
      const point = LEGACY_WORK_POINTS[object.key]
      return objectId && point ? [{ objectId, levelId: legacyLevel.id, point }] : []
    })
    // A work with no old point: not the layout the previous seed built.
    return placements.length === OBJECTS.length ? { map: legacyMap, placements } : null
  }
  if (!mapMayBeReplaced({ map: existingMap, marker, legacy })) return false

  const objectIdByKey = new Map(OBJECTS.map((object) => [object.key, idByName.get(object.name)!]))
  const { map, navMesh, navMeshWheelchair, at, entrance } = buildDemoMuseumMap(objectIdByKey)
  await payload.update({
    collection: 'museums',
    id: museum.id,
    depth: 0,
    overrideAccess: true,
    data: demoMapUpdate({ map, navMesh, navMeshWheelchair }) as never,
  })
  await saveSeedMapState(payload, MAP_KEY, mapState(map))
  // Lengths follow the new map; the tours' texts stay as the staff has them.
  for (const tour of TOURS) {
    const tourDoc = await payload.find({
      collection: 'tours',
      where: { title: { equals: tour.title } },
      limit: 1,
      depth: 0,
      overrideAccess: true,
    })
    const doc = tourDoc.docs[0]
    if (!doc) continue
    const stops = tour.stops.map((title) => {
      const object = OBJECTS.find((candidate) =>
        candidate.contents.some((content) => content.title === title),
      )!
      return at(object.level, object.position)
    })
    const { metres } = routeLength(navMesh, stops, entrance)
    if (metres !== undefined) {
      await payload.update({ collection: 'tours', id: doc.id, data: { distanceMeters: metres } })
    }
  }
  console.info(`Demo museum "${MUSEUM.name}": map replaced by the current seed's`)
  return true
}

/** Tour-owned questions (no `relatedTo`), added once: they live and die with the tour. */
async function seedTourQuiz(
  payload: Payload,
  tour: (typeof TOURS)[number],
  doc: { id: string; quiz?: { questions?: unknown[] | null } },
) {
  if (!tour.quiz.length || doc.quiz?.questions?.length) return
  const questions = []
  for (const { prompt, correctAnswer, wrong, explanation } of tour.quiz) {
    questions.push(
      await payload.create({
        collection: 'quizQuestions',
        locale: 'en',
        depth: 0,
        data: {
          prompt,
          correctAnswer,
          wrongAnswers: wrong.map((text) => ({ text })),
          explanation,
          difficulty: 'medium',
        },
      }),
    )
  }
  await payload.update({
    collection: 'tours',
    id: doc.id,
    depth: 0,
    data: { quiz: { questions: questions.map(({ id }) => id) } },
  })
}

type TourContext = {
  payload: Payload
  editorConfig: Awaited<ReturnType<typeof editorConfigFactory.default>>
  museumId: string
  contentIdByTitle: Ids
  objectByContentTitle: Map<string, DemoOrigin>
  categoryIds: CategoryIds
  authorId: AuthorId
  navMesh: NavMesh
  navMeshWheelchair: NavMesh
  /** World point of a work's level-local plan point (`demoMuseumMap`). */
  at: ReturnType<typeof demoMuseumMap>['at']
  entrance: ReturnType<typeof demoMuseumMap>['entrance']
  accessibleEntrance: ReturnType<typeof demoMuseumMap>['entrance']
}

/** The stops' positions, so the tour's route can be measured. */
function stopPositions(tour: (typeof TOURS)[number], ctx: TourContext) {
  return tour.stops.map((title) => {
    const object = ctx.objectByContentTitle.get(title)
    if (!object) throw new Error(`Tour "${tour.title}": no content titled "${title}"`)
    return ctx.at(object.level, object.position)
  })
}

/** Measures the tour's routes (failing the seed when one is broken) and saves it. */
async function seedTour(ctx: TourContext, tour: (typeof TOURS)[number]) {
  const { payload, contentIdByTitle } = ctx
  const stops = stopPositions(tour, ctx)
  const walking = routeLength(ctx.navMesh, stops, ctx.entrance)
  // Wheelchairs come in from the step-free entrance and change floor by lift.
  const wheelchair = routeLength(ctx.navMeshWheelchair, stops, ctx.accessibleEntrance)
  if (walking.failedLeg)
    throw new Error(`"${tour.title}": no walking route to stop ${walking.failedLeg}`)
  if (tour.wheelchairAccessible && wheelchair.failedLeg) {
    throw new Error(`"${tour.title}": no wheelchair route to stop ${wheelchair.failedLeg}`)
  }
  const doc = await upsert<{ id: string; quiz?: { questions?: unknown[] | null } }>(
    payload,
    'tours',
    'title',
    tour.title,
    {
      title: tour.title,
      description: tour.description,
      // Tours have no `bodyHTML` input (contents and museums do).
      body: convertHTMLToLexical({ editorConfig: ctx.editorConfig, JSDOM, html: tour.bodyHTML }),
      contents: tour.stops.map((title) => contentIdByTitle.get(title)!),
      // Logistic directions: the visit's practical information, and how to
      // reach each stop (`src/features/tour-navigation/lib/tour-logistics.ts`).
      logistics: tour.logistics,
      directions: Object.entries(tour.directions).map(([title, text]) => ({
        content: contentIdByTitle.get(title)!,
        text,
      })),
      museum: ctx.museumId,
      // Tours are curated by the first author account.
      author: ctx.authorId('autore1'),
      durationMinutes: tour.durationMinutes,
      distanceMeters: walking.metres,
      wheelchairAccessible: tour.wheelchairAccessible,
      categories: ctx.categoryIds(tour.categories),
    },
  )
  await seedTourQuiz(payload, tour, doc)
  // Tours open inside their museum's navigation (tourNavigationPath).
  const url = `http://localhost:3000/en/museum/${ctx.museumId}/navigation/tour/${doc.id}/0`
  console.info(`${tour.title}: ${tour.stops.length} stops, ${walking.metres} m → ${url}`)
  return { id: String(doc.id), title: tour.title, url, metres: walking.metres }
}

/**
 * The demo museum's accessibility: it follows the map (galleries upstairs and
 * toilets downstairs, by lift), so it is written wherever the map is.
 */
const DEMO_ACCESSIBILITY = {
  isAccessible: true,
  stepFreeEntrance: true,
  elevator: true,
  accessibleBathrooms: true,
  tactilePaths: false,
  audioGuides: true,
  signLanguage: false,
  serviceAnimals: true,
  notes:
    'The main entrance has four steps; the step-free entrance is at Via Belle Arti 48, on the west side. The galleries are on the first floor, reached by stair or lift; the accessible toilets are in the basement, by lift. Wheelchairs are available at the ticket office.',
}

/** What replacing the demo's intact map writes (`seedDemoMapIfIntact`). */
export function demoMapUpdate(built: {
  map: ParsedBuildJson
  navMesh: NavMesh
  navMeshWheelchair: NavMesh
}) {
  const { map, navMesh, navMeshWheelchair } = built
  return { map, navMesh, navMeshWheelchair, accessibility: DEMO_ACCESSIBILITY }
}

/** The demo museum record: description, accessibility, location, map and navmeshes. */
function seedMuseumRecord(
  payload: Payload,
  categoryIds: CategoryIds,
  built: { map: ParsedBuildJson; navMesh: NavMesh; navMeshWheelchair: NavMesh },
) {
  const { map, navMesh, navMeshWheelchair } = built
  return upsert<{ id: string }>(payload, 'museums', 'name', MUSEUM.name, {
    name: MUSEUM.name,
    shortDescription: MUSEUM.shortDescription,
    descriptionHTML: `${MUSEUM.descriptionHTML}
<p><em>${MUSEUM.photoCredit}</em></p>`,
    categories: categoryIds(MUSEUM.categories),
    email: MUSEUM.email,
    phone: MUSEUM.phone,
    accessibility: DEMO_ACCESSIBILITY,
    location: {
      address: MUSEUM.address,
      city: MUSEUM.city,
      region: MUSEUM.region,
      postalCode: MUSEUM.postalCode,
      country: 'IT',
      latlng: MUSEUM.latlng,
    },
    ticketInfo: { label: MUSEUM.ticketLabel, url: MUSEUM.ticketUrl },
    news: MUSEUM.news,
    map,
    navMesh,
    navMeshWheelchair,
  })
}

/**
 * Creates (or, with `onlyIfMissing: false`, rebuilds in place) the demo
 * museum. The base seed (`src/seed.ts`, also run by the deploy's boot) calls
 * it with `onlyIfMissing: true`: one seed fills the database the demo needs,
 * and a restart never overwrites what the staff edited since (the map, the
 * contents, the tours). `pnpm seed:demo` rebuilds it on purpose.
 *
 * Returns what the e2e fixture records, or null when it was left as it was.
 */
export async function seedDemoMuseum(payload: Payload, { onlyIfMissing = false } = {}) {
  if (onlyIfMissing) {
    const existing = await payload.count({
      collection: 'museums',
      where: { name: { equals: MUSEUM.name } },
    })
    if (existing.totalDocs) {
      console.info(`Demo museum "${MUSEUM.name}" already exists, skipping`)
      // The map alone may still be an older seed's: replace it if intact.
      await seedDemoMapIfIntact(payload)
      await backfillThumbnails(payload)
      await backfillDemoPhotos(payload)
      return null
    }
  }
  const editorConfig = await editorConfigFactory.default({ config: payload.config })

  const categories = await payload.find({ collection: 'museumCategories', depth: 0, limit: 100 })
  const categoryId = (slug: string) => categories.docs.find((doc) => doc.slug === slug)?.id
  const categoryIds = (slugs: string[]) => slugs.flatMap((slug) => categoryId(slug) ?? [])

  const authorId = await seedAccounts(payload)
  const { contentIdByTitle, objectIdByKey, objectByContentTitle } = await seedObjectsAndContents(
    payload,
    categoryIds,
    authorId,
  )
  await linkWikidataSubjects(payload, objectIdByKey)
  await seedSubjectContents(payload, authorId)

  const { map, navMesh, navMeshWheelchair, at, entrance, accessibleEntrance } =
    buildDemoMuseumMap(objectIdByKey)
  const museum = await seedMuseumRecord(payload, categoryIds, { map, navMesh, navMeshWheelchair })
  console.info(`Museum ready: ${museum.id}`)
  // Marks the map as the seed's, so a later seed may replace it while intact.
  await saveSeedMapState(payload, MAP_KEY, mapState(map))

  const tourContext: TourContext = {
    payload,
    editorConfig,
    museumId: String(museum.id),
    contentIdByTitle,
    objectByContentTitle,
    categoryIds,
    authorId,
    navMesh,
    navMeshWheelchair,
    at,
    entrance,
    accessibleEntrance,
  }
  const tours = []
  for (const tour of TOURS) tours.push(await seedTour(tourContext, tour))

  await backfillDemoPhotos(payload)

  return {
    museumId: museum.id,
    museumUrl: `http://localhost:3000/en/museum/${museum.id}`,
    tours,
    objects: Object.fromEntries(objectIdByKey),
  }
}

// `pnpm seed:demo` (tsx): rebuild the demo museum and write the e2e fixture.
// Imported by `src/seed.ts`, the module only defines `seedDemoMuseum`.
// Matched by name, not by `import.meta.url`: bundled into the boot's seed,
// this module shares the bundle's URL and would otherwise run (and exit) there.
if ((process.argv[1] ?? '').endsWith('seed-demo-museum.ts')) {
  loadEnv({ path: ['.env.local', '.env'] })
  const { default: config } = await import('../src/payload.config')
  const payload = await getPayload({ config })
  const fixture = await seedDemoMuseum(payload)
  // An existing quiz keeps its questions (`seedTourQuiz`): fill their empty explanations.
  await backfillDemoQuizExplanations(payload)
  await mkdir('.e2e-fixtures', { recursive: true })
  await writeFile('.e2e-fixtures/demo-museum.json', JSON.stringify(fixture, null, 2))
  await payload.destroy()
  process.exit(0)
}
