/**
 * Seeds the catalog of real museums beside the Pinacoteca demo museum
 * (`scripts/catalog-data.ts`): their works with photos and Wikidata subjects,
 * the contents about them with pictures, one or more tours each with a cover,
 * the demo authors and their museum memberships. Called by the base seed
 * (`src/seed.ts`), which the deploy's boot runs on every start.
 *
 * Three cases per record, matched by its name or by a name an earlier seed
 * gave it (`legacyNames`, `legacyTitles`, so IDs and URLs survive):
 *
 * - missing: created;
 * - found, on the catalog's first run on this database (its newest museum,
 *   the MArRC, doesn't exist yet): rewritten from the data, which turns the
 *   old Italian placeholders and the example museum's "[DEV]" tours into the
 *   real catalog;
 * - found on any later run: left as the staff edited it. Only what is
 *   missing is filled in (`backfillCatalogMedia`): a photo never stored, a
 *   work not yet placed on its museum's map.
 *
 * Everything is read from the repository (`seed-assets/`), never the
 * network: the deploy's boot runs offline.
 */
import { convertHTMLToLexical, editorConfigFactory } from '@payloadcms/richtext-lexical'
import { type LevelNode, type ParsedBuildJson, validateBuildJson } from '@pascal-app/core'
import { JSDOM } from 'jsdom'
import { createLocalReq, type Payload } from 'payload'
import { MUSEUM_FUNCTION_CURATOR, MUSEUM_FUNCTION_DIRECTOR } from '../src/fields/MuseumFunction'
import { withoutObjectNodes } from '../src/features/object-models/lib/object-assets'
import { refreshVisitableStops } from '../src/features/tour-navigation/lib/visitable-stops'
import { must } from '../src/lib/must'
import { createRealisticMuseumMap } from '../src/mocks/museum-map.mock'
import { importWikidataSubjects } from '../src/tasks/importWikidataSubjects'
import {
  CATALOG_AUTHORS,
  CATALOG_MUSEUMS,
  CATALOG_TOURS,
  EXAMPLE_MUSEUM_NAME,
  type CatalogMuseum,
} from './catalog-data'
import { offlineWikidataFetch } from './offline-wikidata'
import { mapToWrite, placeObjects } from './catalog-map'
import { generateMapNavMeshes, placeWorkItems } from './map-kit'
import { createBorgheseMap } from './museum-maps/borghese'
import { createDucaleMap } from './museum-maps/ducale'
import { createGalileoMap } from './museum-maps/galileo'
import { createMannMap } from './museum-maps/mann'
import { createMarrcMap } from './museum-maps/marrc'
import { createNovecentoMap } from './museum-maps/novecento'
import { backfillCatalogMedia } from './seed-catalog-media'
import {
  contentPhotoName,
  findByNames,
  firstWorkOfTour,
  tourPhotoName,
  upsert,
} from './seed-catalog-shared'
import {
  mapMayBeReplaced,
  storedMapWrite,
  mapState,
  readSeedMapState,
  saveSeedMapState,
  workPlacements,
} from './seed-map-state'
import { seedAssetPath, seedPhoto } from './seed-media'

/** The demo authors' password (fictional accounts, like the specification's). */
const DEMO_PASSWORD = 'test-password'

const museumDescription = (museum: CatalogMuseum) =>
  `${museum.descriptionHTML}\n<p><em>${museum.photoCredit}</em></p>`

export type SeededCatalog = {
  userIdByEmail: Record<string, string>
  contentIdByTitle: Record<string, string>
  tourIdByTitle: Record<string, string>
  museumIdByKey: Record<string, string>
}

type CategoryIds = (slugs: string[]) => string[]

/** The demo authors, created or (on the first run) rewritten; ids by email. */
async function seedAuthors(payload: Payload, rewrite: boolean) {
  const userIdByEmail: Record<string, string> = {}
  for (const author of CATALOG_AUTHORS) {
    const profile = { name: author.name, bio: author.bio, description: author.bio }
    const found =
      (await findByNames(payload, 'users', 'email', [author.email])) ??
      (await findByNames(payload, 'users', 'username', [author.username]))
    if (found) {
      if (rewrite) {
        await payload.update({
          collection: 'users',
          id: found.id,
          depth: 0,
          overrideAccess: true,
          data: profile,
        })
      }
      userIdByEmail[author.email] = String(found.id)
      continue
    }
    const created = await payload.create({
      collection: 'users',
      depth: 0,
      overrideAccess: true,
      data: {
        ...profile,
        username: author.username,
        email: author.email,
        password: DEMO_PASSWORD,
      },
    })
    userIdByEmail[author.email] = String(created.id)
    console.log(`User "${author.username}" created`)
  }
  return userIdByEmail
}

type CatalogContext = {
  payload: Payload
  rewrite: boolean
  categoryIds: CategoryIds
  userIdByEmail: Record<string, string>
}

/** One work's contents (with their pictures), then the work itself. */
async function seedWork(
  { payload, rewrite, categoryIds, userIdByEmail }: CatalogContext,
  object: CatalogMuseum['objects'][number],
  contentIdByTitle: Record<string, string>,
) {
  const contentIds: string[] = []
  for (const [index, content] of object.contents.entries()) {
    const { id, written } = await upsert(payload, {
      collection: 'contents',
      field: 'title',
      names: [content.title, ...(content.legacyTitles ?? [])],
      buildData: async () => ({
        title: content.title,
        bodyHTML: content.bodyHTML,
        difficulty: content.difficulty,
        audience: content.audience ?? 'everyone',
        price: content.price ?? null,
        sources: content.sources,
        categories: categoryIds(object.categories),
        author: userIdByEmail[content.author],
        images: [
          await seedPhoto(payload, {
            collection: 'contentImages',
            filename: contentPhotoName(object, index),
            source: seedAssetPath('objects', object.key),
            focalY: object.focalY,
            alt: `${object.name}, ${object.artist}`,
          }),
        ].filter(Boolean),
        objects: {},
      }),
      rewrite,
    })
    if (written) console.log(`Content "${content.title}" ready`)
    contentIds.push(id)
    contentIdByTitle[content.title] = id
  }
  const { id, written } = await upsert(payload, {
    collection: 'objects',
    field: 'name',
    names: [object.name, ...(object.legacyNames ?? [])],
    buildData: async () => ({
      name: object.name,
      wikidataId: object.wikidataId ?? null,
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
      thumbnail: await seedPhoto(payload, {
        collection: 'objectsThumbnails',
        filename: `${object.key}.jpg`,
        source: seedAssetPath('objects', object.key),
        focalY: object.focalY,
        alt: `${object.name}, ${object.artist}`,
      }),
    }),
    rewrite,
  })
  if (written) console.log(`Object "${object.name}" ready`)
  return { id, written }
}

/**
 * The example museum is the editor tests' fixture: the works an older seed
 * stood there as "[DEV]" stops now belong to the MArRC, so they leave its map.
 */
async function takeWorksOffExampleMap(payload: Payload, objectIds: string[]) {
  const example = await findByNames(payload, 'museums', 'name', [EXAMPLE_MUSEUM_NAME])
  const exampleMap = example && validateBuildJson(example.map).parsed
  if (!example || !exampleMap) return
  let map = exampleMap
  for (const id of objectIds) map = withoutObjectNodes(map, id)
  if (map === exampleMap) return
  await payload.update({
    collection: 'museums',
    id: example.id,
    depth: 0,
    overrideAccess: true,
    data: { map },
  })
  console.log(`Catalog works taken off the map of "${EXAMPLE_MUSEUM_NAME}"`)
}

/** The museum's fields as the catalog data states them (its photo is stored now). */
async function museumData(payload: Payload, museum: CatalogMuseum, categoryIds: CategoryIds) {
  return {
    name: museum.name,
    shortDescription: museum.shortDescription,
    descriptionHTML: museumDescription(museum),
    categories: categoryIds(museum.categories),
    phone: museum.phone,
    email: museum.email,
    accessibility: {
      isAccessible: true,
      stepFreeEntrance: true,
      accessibleBathrooms: true,
      audioGuides: true,
      serviceAnimals: true,
      ...museum.accessibility,
    },
    location: {
      address: museum.address,
      city: museum.city,
      region: museum.region,
      postalCode: museum.postalCode,
      country: 'IT',
      latlng: museum.latlng,
    },
    ticketInfo: { label: museum.ticketLabel, url: museum.website },
    openingHours: museum.openingHours,
    news: museum.news,
    thumbnails: [
      await seedPhoto(payload, {
        collection: 'museumThumbnails',
        filename: `museum-${museum.key}.jpg`,
        source: seedAssetPath('museums', museum.key),
        alt: `${museum.name}, ${museum.city}`,
      }),
    ].filter(Boolean),
  }
}

/** The museums with a plan of their own; the others keep the shared fixture. */
const MAP_BUILDERS: Record<
  string,
  () => {
    map: ParsedBuildJson
    levels: Record<string, LevelNode>
    spots: Record<string, { level: string; position: [number, number] }>
  }
> = {
  borghese: createBorgheseMap,
  ducale: createDucaleMap,
  galileo: createGalileoMap,
  mann: createMannMap,
  marrc: createMarrcMap,
  novecento: createNovecentoMap,
}

/**
 * Both navmeshes of a map, measured: the boot's memory budget matters
 * (`reports/Guida Fase 2 builder mappe.md`, step 2).
 */
function navMeshesOf(museum: CatalogMuseum, map: ParsedBuildJson) {
  console.log(`Generating the navmeshes of "${museum.name}"…`)
  const started = performance.now()
  const rssBefore = process.memoryUsage().rss
  const { pedestrian, wheelchair } = generateMapNavMeshes(map)
  console.info(
    `Navmeshes of "${museum.name}": ${Math.round(performance.now() - started)} ms, ` +
      `RSS +${Math.round((process.memoryUsage().rss - rssBefore) / 2 ** 20)} MiB`,
  )
  return { navMesh: pedestrian, navMeshWheelchair: wheelchair }
}

/** Creates or updates one museum with its works stood on its map; returns its id. */
async function seedMuseum(
  { payload, rewrite, categoryIds }: CatalogContext,
  museum: CatalogMuseum,
  objectIdByKey: Record<string, string>,
) {
  const works = museum.objects.map((object) => ({
    key: object.key,
    id: objectIdByKey[object.key]!,
    name: object.name,
  }))
  const freshMap = () => {
    // Built museums get their own plan; the others keep the shared fixture
    // until their builder lands (`reports/Guida Fase 2 builder mappe.md`).
    const build = MAP_BUILDERS[museum.key]
    if (build) {
      const { map, levels, spots } = build()
      return placeWorkItems(map, levels, spots, works, `seed-${museum.key}`)
    }
    return placeObjects(createRealisticMuseumMap(`seed-${museum.key}`), works)
  }
  const found = await findByNames(payload, 'museums', 'name', [
    museum.name,
    ...(museum.legacyNames ?? []),
  ])
  if (!found) {
    const map = freshMap()
    const created = await payload.create({
      collection: 'museums',
      locale: 'en',
      depth: 0,
      overrideAccess: true,
      data: {
        ...(await museumData(payload, museum, categoryIds)),
        map,
        ...navMeshesOf(museum, map),
      } as never,
    })
    // The marker of what was written: later seed versions may replace it
    // only while it is intact (`scripts/seed-map-state.ts`).
    await saveSeedMapState(payload, museum.key, mapState(map))
    console.log(`Museum "${museum.name}" created`)
    return String(created.id)
  }
  // A map still exactly as an older seed wrote it is replaced by the current
  // builder; any other is staff work, only given the works it lacks
  // (`mapToWrite`).
  const existingMap = validateBuildJson(found.map).parsed
  const replace =
    existingMap &&
    mapMayBeReplaced({
      map: existingMap,
      marker: await readSeedMapState(payload, museum.key),
      // The layout the previous seed built: the frozen fixture with its works.
      legacy: () => {
        const legacyMap = placeObjects(
          createRealisticMuseumMap(`seed-${museum.key}`, {
            gardenEntrance: museum.key === 'borghese',
          }),
          works,
        )
        return { map: legacyMap, placements: workPlacements(legacyMap) }
      },
    })
  if (replace) console.log(`Museum "${museum.name}": its map is still the seed's, replacing it`)
  const { map, navMap, mark } = storedMapWrite({
    existing: existingMap ?? null,
    replace: Boolean(replace),
    fresh: freshMap,
    completed: () => mapToWrite(found.map, works, freshMap),
    navMeshesMissing: !found.navMesh || !found.navMeshWheelchair,
    rewrite,
  })
  if (rewrite || map || navMap) {
    // Through the Local API: its `syncMuseumObjects` hook derives
    // `museums.objects` from the map, which a raw write would leave stale.
    // Navmeshes are generated only for a map the seed writes whole (or to
    // fill missing ones), never on every boot: each costs seconds and memory,
    // and a staff map keeps the ones the editor saved (`storedMapWrite`).
    await payload.update({
      collection: 'museums',
      id: found.id,
      locale: 'en',
      depth: 0,
      overrideAccess: true,
      data: {
        ...(rewrite ? await museumData(payload, museum, categoryIds) : {}),
        ...(map ? { map } : {}),
        ...(navMap ? navMeshesOf(museum, navMap) : {}),
      } as never,
    })
    if (mark && map) await saveSeedMapState(payload, museum.key, mapState(map))
    console.log(`Museum "${museum.name}" updated`)
  }
  return String(found.id)
}

/**
 * Authors, movements and events of the works, from the recorded Wikidata
 * snapshot: the boot never calls Wikidata.
 */
async function importCatalogSubjects(payload: Payload, objectIds: string[]) {
  if (!objectIds.length) return
  const localReq = await createLocalReq({}, payload)
  const wikidata = await offlineWikidataFetch()
  let linked = 0
  for (const id of objectIds) {
    try {
      linked += (await importWikidataSubjects(localReq, id, wikidata)).subjects
    } catch (error) {
      console.warn(`No Wikidata subjects for object ${id}: ${String(error)}`)
    }
  }
  console.log(`Catalog: ${linked} subject links from Wikidata`)
}

/** One tour, its stops being the contents seeded before; returns its id. */
async function seedTour(
  { payload, rewrite, categoryIds, userIdByEmail }: CatalogContext,
  tour: (typeof CATALOG_TOURS)[number],
  refs: {
    contentIdByTitle: Record<string, string>
    museumIdByKey: Record<string, string>
    editorConfig: Awaited<ReturnType<typeof editorConfigFactory.default>>
  },
) {
  const stops = tour.stops.map((title) => {
    const id = refs.contentIdByTitle[title]
    if (!id) throw new Error(`Tour "${tour.title}": no content titled "${title}"`)
    return id
  })
  const firstWork = firstWorkOfTour(tour)
  const { id, written } = await upsert(payload, {
    collection: 'tours',
    field: 'title',
    names: [tour.title, ...(tour.legacyTitles ?? [])],
    buildData: async () => ({
      title: tour.title,
      description: tour.description,
      // Tours have no `bodyHTML` input (contents and museums do).
      body: convertHTMLToLexical({ editorConfig: refs.editorConfig, JSDOM, html: tour.bodyHTML }),
      logistics: tour.logistics,
      contents: stops,
      museum: refs.museumIdByKey[tour.museumKey],
      author: userIdByEmail[tour.author],
      categories: categoryIds(tour.categories),
      durationMinutes: tour.durationMinutes,
      distanceMeters: tour.distanceMeters,
      wheelchairAccessible: tour.wheelchairAccessible,
      thumbnail: await seedPhoto(payload, {
        collection: 'toursThumbnails',
        filename: tourPhotoName(tour.title),
        source: seedAssetPath('objects', firstWork.key),
        focalY: firstWork.focalY,
        alt: `${firstWork.name}, ${firstWork.artist}`,
      }),
    }),
    rewrite,
  })
  if (written) console.log(`Tour "${tour.title}" ready`)
  // Saved before the visitable-stops fields existed? Fill them (a no-op
  // otherwise); every later change keeps them up to date (hooks).
  else await refreshVisitableStops({ payload, where: { id: { equals: id } } })
  return id
}

/**
 * One membership per museum: its demo author, alternating Director and
 * Curator. The unique (user, museum) index keeps re-seeds idempotent.
 */
async function seedMemberships(
  payload: Payload,
  userIdByEmail: Record<string, string>,
  museumIdByKey: Record<string, string>,
) {
  for (const [index, museum] of CATALOG_MUSEUMS.entries()) {
    const membership = {
      user: userIdByEmail[museum.staff]!,
      museum: museumIdByKey[museum.key]!,
      role: index % 2 === 0 ? MUSEUM_FUNCTION_DIRECTOR : MUSEUM_FUNCTION_CURATOR,
    }
    const existing = await payload.count({
      collection: 'user-museum-memberships',
      where: {
        and: [{ user: { equals: membership.user } }, { museum: { equals: membership.museum } }],
      },
    })
    if (!existing.totalDocs) {
      await payload.create({ collection: 'user-museum-memberships', data: membership })
    }
  }
}

export async function seedCatalog(
  payload: Payload,
  { categoryIdBySlug }: { categoryIdBySlug: Record<string, string> },
): Promise<SeededCatalog> {
  const newest = CATALOG_MUSEUMS.at(-1)!
  const marker = await payload.count({
    collection: 'museums',
    where: { name: { equals: newest.name } },
  })
  // The catalog's first run on this database rewrites the records an older
  // seed left (see the header); later runs only fill gaps.
  const rewrite = marker.totalDocs === 0
  if (rewrite) console.log('Catalog: first run, older demo records are rewritten in place')
  const categoryIds = (slugs: string[]) => slugs.flatMap((slug) => categoryIdBySlug[slug] ?? [])
  const editorConfig = await editorConfigFactory.default({ config: payload.config })

  const userIdByEmail = await seedAuthors(payload, rewrite)
  const ctx: CatalogContext = { payload, rewrite, categoryIds, userIdByEmail }

  // Works and their contents, museum by museum.
  const contentIdByTitle: Record<string, string> = {}
  const objectIdByKey: Record<string, string> = {}
  const writtenObjects: string[] = []
  for (const object of CATALOG_MUSEUMS.flatMap((museum) => museum.objects)) {
    const { id, written } = await seedWork(ctx, object, contentIdByTitle)
    if (written) writtenObjects.push(id)
    objectIdByKey[object.key] = id
  }

  await takeWorksOffExampleMap(payload, Object.values(objectIdByKey))

  // Museums, with their works stood on their maps.
  const museumIdByKey: Record<string, string> = {}
  for (const museum of CATALOG_MUSEUMS) {
    museumIdByKey[museum.key] = await seedMuseum(ctx, museum, objectIdByKey)
  }

  await importCatalogSubjects(payload, writtenObjects)

  const tourIdByTitle: Record<string, string> = {}
  for (const tour of CATALOG_TOURS) {
    tourIdByTitle[tour.title] = await seedTour(ctx, tour, {
      contentIdByTitle,
      museumIdByKey,
      editorConfig,
    })
  }

  await seedMemberships(payload, userIdByEmail, museumIdByKey)

  // Every run: the first run rewrote these records in English only, so a
  // translation stored under their old identity could outlive it.
  let dropped = 0
  for (const tour of CATALOG_TOURS) {
    const id = tourIdByTitle[tour.title]
    if (id) dropped += await dropLegacyTitleTranslations(payload, 'tours', id, tour.legacyTitles)
  }
  for (const content of CATALOG_MUSEUMS.flatMap((museum) => museum.objects).flatMap(
    (object) => object.contents,
  )) {
    const id = contentIdByTitle[content.title]
    if (id)
      dropped += await dropLegacyTitleTranslations(payload, 'contents', id, content.legacyTitles)
  }
  if (dropped) console.log(`Catalog: ${dropped} translations of old titles dropped`)

  const bios = await dropPlaceholderBios(payload)
  if (bios) console.log(`Users: ${bios} placeholder bios dropped`)
  const alts = await dropPlaceholderThumbnailAlts(payload)
  if (alts) console.log(`Museum pictures: ${alts} placeholder alt translations dropped`)

  await backfillCatalogMedia(payload, {
    objectIdByKey,
    contentIdByTitle,
    tourIdByTitle,
    museumIdByKey,
  })
  return { userIdByEmail, contentIdByTitle, tourIdByTitle, museumIdByKey }
}

/** The default every account used to store as its bio (`users.bio`). */
const PLACEHOLDER_BIO = 'This user has not added a bio yet.'

/**
 * Drops the placeholder bio every account used to get: `users.bio` defaulted
 * to an English sentence, so each new account stored it and every profile
 * showed it (in English on every language) as if the person had written it,
 * and the edit form came pre-filled with it. A bio someone wrote is kept.
 * Runs at every seed, so the deployed accounts are repaired at the next boot.
 * Returns how many locale values were dropped.
 */
export async function dropPlaceholderBios(payload: Payload) {
  const model = must(payload.db.collections.users, 'the users model')
  let dropped = 0
  for (const locale of payload.config.localization ? payload.config.localization.localeCodes : []) {
    const result = await model.updateMany(
      { [`bio.${locale}`]: PLACEHOLDER_BIO },
      { $unset: { [`bio.${locale}`]: '' } },
    )
    dropped += result.modifiedCount
  }
  return dropped
}

/** The default museum pictures' `alt` used to have (`MuseumThumbnails`). */
const PLACEHOLDER_THUMBNAIL_ALT = 'Museum thumbnail image'

/**
 * Drops the museum pictures' translated `alt` values that are the old
 * placeholder. It was the field's default when their translations were
 * written, so the deployed Italian and German museum pages named the cover
 * "Museum thumbnail image" while the English alt names the museum. The
 * translator receipts of those languages go too, so the next visit queues a
 * real translation of the English alt. Returns how many values were dropped.
 */
export async function dropPlaceholderThumbnailAlts(payload: Payload) {
  const model = must(payload.db.collections.museumThumbnails, 'the museumThumbnails model')
  const locales = payload.config.localization
    ? payload.config.localization.localeCodes.filter((locale) => locale !== 'en')
    : []
  let dropped = 0
  for (const locale of locales) {
    const stale = (await model
      .find({ [`alt.${locale}`]: PLACEHOLDER_THUMBNAIL_ALT }, { _id: 1 })
      .lean()) as { _id: unknown }[]
    if (stale.length === 0) continue
    const ids = stale.map(({ _id }) => String(_id))
    await model.updateMany(
      { _id: { $in: stale.map(({ _id }) => _id) } },
      { $unset: { [`alt.${locale}`]: '' } },
    )
    await payload.delete({
      collection: 'translator-provenance',
      where: {
        and: [
          { collectionSlug: { equals: 'museumThumbnails' } },
          { documentId: { in: ids } },
          { targetLocale: { equals: locale } },
        ],
      },
      overrideAccess: true,
    })
    dropped += ids.length
  }
  return dropped
}

/**
 * Drops the translations of a record's title that are one of the titles an
 * earlier seed gave it (`legacyTitles`). The catalog's first run rewrote those
 * records in English only, so on the deployed site the Riace tours kept their
 * old Italian titles ("[DEV] Capolavori del museo civico" over "The Riace
 * Bronzes and Magna Graecia") on every Italian page. The stale value is
 * unset in the database (Payload's update can't remove a required field's
 * locale) and the translator's receipts for those locales are deleted, so the
 * next visit in that language reads a clean miss and queues a fresh
 * translation of the current English title. Returns how many it dropped.
 */
export async function dropLegacyTitleTranslations(
  payload: Payload,
  collection: 'tours' | 'contents',
  id: string,
  legacyTitles: string[] | undefined,
) {
  if (!legacyTitles?.length) return 0
  const model = must(payload.db.collections[collection], `the ${collection} model`)
  const raw = (await model.findById(id, { title: 1 }).lean()) as {
    title?: Record<string, unknown> | string
  } | null
  const titles = raw?.title
  if (!titles || typeof titles !== 'object') return 0
  const stale = Object.entries(titles)
    .filter(([locale, value]) => locale !== 'en' && legacyTitles.includes(value as string))
    .map(([locale]) => locale)
  if (stale.length === 0) return 0
  await model.updateOne(
    { _id: id },
    { $unset: Object.fromEntries(stale.map((locale) => [`title.${locale}`, ''])) },
  )
  await payload.delete({
    collection: 'translator-provenance',
    where: {
      and: [
        { collectionSlug: { equals: collection } },
        { documentId: { equals: id } },
        { targetLocale: { in: stale } },
      ],
    },
    overrideAccess: true,
  })
  return stale.length
}
