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
import path from 'node:path'
import { createLocalReq, getPayload, type Payload } from 'payload'
import { ItemNode, LevelNode, validateBuildJson } from '@pascal-app/core'
import type { NavMesh, Vec3 } from 'navcat'
import { createRealisticMuseumMap } from '../src/mocks/museum-map.mock'
import { museumNavigationPath } from '../src/lib/pascal/navigation'
import { placeableObjectAsset } from '../src/lib/pascal/object-assets'
import { generateMapNavMeshes } from './map-kit'
import { mapMayBeReplaced, mapState, readSeedMapState, saveSeedMapState } from './seed-map-state'
import { PROJECT_ACCOUNTS } from '../src/seed-accounts'
import { importWikidataSubjects } from '../src/tasks/importWikidataSubjects'
import { offlineWikidataFetch } from './offline-wikidata'
import { MUSEUM, OBJECTS, SUBJECT_CONTENTS, TOURS, type DemoAuthor } from './demo-museum-data'
import { demoMuseumMap } from './demo-museum-map'
import { seedAssetPath, seedPhotoOnce, type PhotoCollection } from './seed-media'

export const MAP_KEY = 'demo_pinacoteca'

/** Route length in metres from `start` through every stop, or the leg that fails. */
export function routeLength(mesh: NavMesh, stops: Vec3[], start: Vec3) {
  let total = 0
  const points = [start, ...stops]
  for (let index = 1; index < points.length; index++) {
    // Two items on the same work: the visitor doesn't move.
    if (points[index - 1]!.every((value, axis) => value === points[index]![axis])) continue
    const path = museumNavigationPath(mesh, points[index - 1]!, points[index]!)
    if (!path) return { failedLeg: index }
    for (let step = 1; step < path.length; step++) {
      const [a, b] = [path[step - 1]!, path[step]!]
      total += Math.hypot(b[0] - a[0], b[2] - a[2])
    }
  }
  return { metres: Math.round(total) }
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
    const asset = placeableObjectAsset({ id, name: object.name, model: null, thumbnail: null })
    // Pascal's schema accepts plain http only on localhost, so any http
    // origin (e.g. a LAN address for phone testing) becomes localhost. An
    // https one (a deploy, run by the boot seed) is kept as it is: baking
    // localhost there would point visitors' browsers at their own machine.
    for (const field of ['src', 'thumbnail'] as const) {
      const url = new URL(asset[field] as string)
      if (url.protocol === 'http:') asset[field] = `http://localhost:3000${url.pathname}`
    }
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
  const found = await payload.find({
    collection: 'museums',
    where: { name: { equals: MUSEUM.name } },
    limit: 1,
    depth: 0,
    overrideAccess: true,
  })
  const museum = found.docs[0]
  if (!museum) return false
  const existingMap = validateBuildJson(museum.map).parsed
  if (!existingMap) return false
  const marker = await readSeedMapState(payload, MAP_KEY)

  const legacyMap = createRealisticMuseumMap(MAP_KEY)
  const legacyLevel = Object.values(legacyMap.nodes).find(
    (node) => LevelNode.safeParse(node).success,
  ) as { id: string }
  const objectDocs = await payload.find({
    collection: 'objects',
    where: { name: { in: OBJECTS.map((object) => object.name) } },
    locale: 'en',
    limit: 100,
    depth: 0,
    overrideAccess: true,
  })
  const idByName = new Map(objectDocs.docs.map((doc) => [doc.name, String(doc.id)]))
  const placements = OBJECTS.flatMap((object) => {
    const objectId = idByName.get(object.name)
    const point = LEGACY_WORK_POINTS[object.key]
    return objectId && point ? [{ objectId, levelId: legacyLevel.id, point }] : []
  })
  // Not every work resolved: this database is not the demo's, leave it alone.
  if (placements.length !== OBJECTS.length) return false
  if (!mapMayBeReplaced({ map: existingMap, marker, legacy: { map: legacyMap, placements } })) {
    return false
  }

  const objectIdByKey = new Map(OBJECTS.map((object) => [object.key, idByName.get(object.name)!]))
  const { map, navMesh, navMeshWheelchair, at, entrance } = buildDemoMuseumMap(objectIdByKey)
  await payload.update({
    collection: 'museums',
    id: museum.id,
    depth: 0,
    overrideAccess: true,
    data: { map, navMesh, navMeshWheelchair } as never,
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

/**
 * The work's photo, uploaded once as its thumbnail: a Wikimedia Commons image
 * (`object.image`) saved in the repository at 800 px (`seed-assets/objects/`,
 * copied next to the standalone build by scripts/copy-standalone-assets.mjs),
 * so the seed never needs the network. Relative to the working directory: the
 * repository root, or the standalone root the boot script runs in.
 */
async function objectThumbnail(payload: Payload, object: (typeof OBJECTS)[number]) {
  const filename = `${object.key}.jpg`
  const existing = await payload.find({
    collection: 'objectsThumbnails',
    where: { filename: { equals: filename } },
    depth: 0,
    limit: 1,
  })
  if (existing.docs[0]) return existing.docs[0].id
  try {
    const doc = await payload.create({
      collection: 'objectsThumbnails',
      locale: 'en',
      depth: 0,
      data: { alt: object.name },
      filePath: path.resolve('seed-assets/objects', filename),
    })
    return doc.id
  } catch (error) {
    console.warn(`No photo for "${object.name}": ${String(error)}`)
    return undefined
  }
}

/**
 * Gives the demo works whose photo was never saved their photo: a deploy
 * whose first seed could not save files (an upload folder the container
 * could not write) gets them on the next boot. Never fails the boot.
 */
async function backfillThumbnails(payload: Payload) {
  // One query on every boot; uploads only when something is missing.
  const { docs } = await payload.find({
    collection: 'objects',
    where: {
      and: [
        { name: { in: OBJECTS.map((object) => object.name) } },
        { thumbnail: { exists: false } },
      ],
    },
    locale: 'en',
    depth: 0,
    pagination: false,
    overrideAccess: true,
  })
  let added = 0
  for (const work of docs) {
    const object = OBJECTS.find((candidate) => candidate.name === work.name)
    if (!object) continue
    // Only a photo that was never saved: one already uploaded means the staff
    // removed it from the work on purpose.
    const uploaded = await payload.count({
      collection: 'objectsThumbnails',
      where: { filename: { equals: `${object.key}.jpg` } },
    })
    if (uploaded.totalDocs) continue
    try {
      const thumbnail = await objectThumbnail(payload, object)
      if (!thumbnail) continue
      await payload.update({
        collection: 'objects',
        id: work.id,
        data: { thumbnail },
        depth: 0,
        overrideAccess: true,
        context: { skipMintModelGeneration: true },
      })
      added += 1
    } catch (error) {
      console.warn(`No photo added to "${object.name}": ${String(error)}`)
    }
  }
  if (added) console.info(`${added} demo work photos added.`)
}

/**
 * Covers for the demo museum's tours, contents and museum card, which older
 * seeds left without a picture: a content shows its work's photo, a tour the
 * photo of its first stop's work, the museum its building (`seed-assets/`).
 * Fills only what is missing and was never stored (`seedPhotoOnce`), so a
 * cover the staff changed or removed stays as they left it. Never fails the
 * boot.
 */
async function backfillDemoPhotos(payload: Payload) {
  let added = 0
  const fill = async (
    collection: 'contents' | 'tours' | 'museums',
    title: string,
    field: 'images' | 'thumbnail' | 'thumbnails',
    photo: { collection: PhotoCollection; filename: string; source: string; alt: string },
  ) => {
    try {
      const key = collection === 'museums' ? 'name' : 'title'
      const { docs } = await payload.find({
        collection,
        where: { [key]: { equals: title } },
        locale: 'en',
        depth: 0,
        limit: 1,
        overrideAccess: true,
      })
      const doc = docs[0] as { id: string; [field: string]: unknown } | undefined
      const current = doc?.[field]
      if (!doc || (Array.isArray(current) ? current.length : current)) return
      const id = await seedPhotoOnce(payload, photo)
      if (!id) return
      await payload.update({
        collection,
        id: doc.id,
        depth: 0,
        overrideAccess: true,
        context: { skipMintModelGeneration: true },
        data: { [field]: field === 'thumbnail' ? id : [id] } as never,
      })
      added += 1
    } catch (error) {
      console.warn(`No cover added to "${title}": ${String(error)}`)
    }
  }
  for (const object of OBJECTS) {
    for (const [index, content] of object.contents.entries()) {
      await fill('contents', content.title, 'images', {
        collection: 'contentImages',
        filename: `content-${object.key}-${index + 1}.jpg`,
        source: seedAssetPath('objects', object.key),
        alt: `${object.name}, ${object.artist}`,
      })
    }
  }
  for (const subjectContent of SUBJECT_CONTENTS) {
    const work = OBJECTS.find((object) => object.key === subjectContent.photo)
    if (!work) continue
    await fill('contents', subjectContent.title, 'images', {
      collection: 'contentImages',
      filename: `content-subject-${subjectContent.wikidataId}.jpg`,
      source: seedAssetPath('objects', work.key),
      alt: `${work.name}, ${work.artist}`,
    })
  }
  for (const [index, tour] of TOURS.entries()) {
    const work = OBJECTS.find((object) =>
      object.contents.some((content) => content.title === tour.stops[0]),
    )
    if (!work) continue
    await fill('tours', tour.title, 'thumbnail', {
      collection: 'toursThumbnails',
      filename: `tour-pinacoteca-${index + 1}.jpg`,
      source: seedAssetPath('objects', work.key),
      alt: `${work.name}, ${work.artist}`,
    })
  }
  await fill('museums', MUSEUM.name, 'thumbnails', {
    collection: 'museumThumbnails',
    filename: 'museum-pinacoteca.jpg',
    source: seedAssetPath('museums', 'pinacoteca'),
    alt: `${MUSEUM.name}, ${MUSEUM.city}`,
  })
  if (added) console.info(`${added} demo museum covers added.`)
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

  // The specification's accounts (created by the base seed too): the demo
  // contents are theirs, so the examiners can log in as their authors.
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
  const authorId = (username: DemoAuthor) => userIdByUsername.get(username)!

  // Contents first: an object needs at least one, and owns its contents.
  const contentIdByTitle = new Map<string, string>()
  const objectIdByKey = new Map<string, string>()
  const objectByContentTitle = new Map<string, (typeof OBJECTS)[number]>()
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

  // Authors, movements and events from each work's Wikidata item, read from
  // the recorded snapshot: the seed never calls Wikidata (offline boot), and a
  // live import would save each subject in every language at network speed.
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

  // Contents about a subject rather than a work (an item about an artist).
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

  const { map, navMesh, navMeshWheelchair, at, entrance, accessibleEntrance } =
    buildDemoMuseumMap(objectIdByKey)

  const museum = await upsert<{ id: string }>(payload, 'museums', 'name', MUSEUM.name, {
    name: MUSEUM.name,
    shortDescription: MUSEUM.shortDescription,
    descriptionHTML: `${MUSEUM.descriptionHTML}
<p><em>${MUSEUM.photoCredit}</em></p>`,
    categories: categoryIds(MUSEUM.categories),
    email: MUSEUM.email,
    phone: MUSEUM.phone,
    accessibility: {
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
    },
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
  console.info(`Museum ready: ${museum.id}`)

  const tours: { id: string; title: string; url: string; metres?: number }[] = []
  for (const tour of TOURS) {
    const stops = tour.stops.map((title) => {
      const object = objectByContentTitle.get(title)
      if (!object) throw new Error(`Tour "${tour.title}": no content titled "${title}"`)
      return at(object.level, object.position)
    })
    const walking = routeLength(navMesh, stops, entrance)
    // Wheelchairs come in from the step-free entrance and change floor by lift.
    const wheelchair = routeLength(navMeshWheelchair, stops, accessibleEntrance)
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
        body: convertHTMLToLexical({ editorConfig, JSDOM, html: tour.bodyHTML }),
        contents: tour.stops.map((title) => contentIdByTitle.get(title)!),
        // Logistic directions: the visit's practical information, and how to
        // reach each stop (`src/lib/tour-logistics.ts`).
        logistics: tour.logistics,
        directions: Object.entries(tour.directions).map(([title, text]) => ({
          content: contentIdByTitle.get(title)!,
          text,
        })),
        museum: museum.id,
        // Tours are curated by the first author account.
        author: authorId('autore1'),
        durationMinutes: tour.durationMinutes,
        distanceMeters: walking.metres,
        wheelchairAccessible: tour.wheelchairAccessible,
        categories: categoryIds(tour.categories),
      },
    )
    // Tour-owned questions (no `relatedTo`), added once: they live and die with the tour.
    if (tour.quiz.length && !doc.quiz?.questions?.length) {
      const questions = []
      for (const { prompt, correctAnswer, wrong } of tour.quiz) {
        questions.push(
          await payload.create({
            collection: 'quizQuestions',
            locale: 'en',
            depth: 0,
            data: {
              prompt,
              correctAnswer,
              wrongAnswers: wrong.map((text) => ({ text })),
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
    // Tours open inside their museum's navigation (tourNavigationPath).
    const url = `http://localhost:3000/en/museum/${museum.id}/navigation/tour/${doc.id}/0`
    tours.push({ id: String(doc.id), title: tour.title, url, metres: walking.metres })
    console.info(`${tour.title}: ${tour.stops.length} stops, ${walking.metres} m → ${url}`)
  }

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
  await mkdir('.e2e-fixtures', { recursive: true })
  await writeFile('.e2e-fixtures/demo-museum.json', JSON.stringify(fixture, null, 2))
  await payload.destroy()
  process.exit(0)
}
