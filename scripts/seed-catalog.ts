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
import {
  ItemNode,
  LevelNode,
  type ParsedBuildJson,
  validateBuildJson,
  ZoneNode,
} from '@pascal-app/core'
import { JSDOM } from 'jsdom'
import { createLocalReq, type Payload, type Where } from 'payload'
import { MUSEUM_FUNCTION_CURATOR, MUSEUM_FUNCTION_DIRECTOR } from '../src/fields/MuseumFunction'
import { placeableObjectAsset, withoutObjectNodes } from '../src/lib/pascal/object-assets'
import { placedObjectIds } from '../src/lib/tour-navigation'
import { refreshVisitableStops } from '../src/lib/visitable-stops'
import { createRealisticMuseumMap } from '../src/mocks/museum-map.mock'
import { importWikidataSubjects } from '../src/tasks/importWikidataSubjects'
import {
  CATALOG_AUTHORS,
  CATALOG_MUSEUMS,
  CATALOG_TOURS,
  EXAMPLE_MUSEUM_NAME,
  type CatalogMuseum,
  type CatalogObject,
} from './catalog-data'
import { generateMapNavMeshes, placeWorkItems } from './map-kit'
import { createBorgheseMap } from './museum-maps/borghese'
import { createDucaleMap } from './museum-maps/ducale'
import { createGalileoMap } from './museum-maps/galileo'
import { createMannMap } from './museum-maps/mann'
import { createMarrcMap } from './museum-maps/marrc'
import { createNovecentoMap } from './museum-maps/novecento'
import { offlineWikidataFetch } from './offline-wikidata'
import {
  mapMayBeReplaced,
  mapState,
  readSeedMapState,
  saveSeedMapState,
  workPlacements,
} from './seed-map-state'
import { seedAssetPath, seedPhoto, seedPhotoOnce } from './seed-media'

/** The demo authors' password (fictional accounts, like the specification's). */
const DEMO_PASSWORD = 'test-password'

/** Seeds never queue Mint models nor live Wikidata imports (offline boot). */
const CONTEXT = { skipMintModelGeneration: true, skipWikidataImport: true }

type Collection = 'users' | 'objects' | 'contents' | 'tours' | 'museums'

/** The first record whose `field` is one of `values` (current name first). */
async function findByNames(
  payload: Payload,
  collection: Collection,
  field: string,
  values: string[],
) {
  const where: Where = { [field]: { in: values } }
  const { docs } = await payload.find({
    collection,
    where,
    locale: 'en',
    depth: 0,
    limit: values.length,
    overrideAccess: true,
  })
  // Prefer the current name: a database could hold both.
  for (const value of values) {
    const doc = docs.find(
      (candidate) => (candidate as unknown as Record<string, unknown>)[field] === value,
    )
    if (doc) return doc as unknown as { id: string | number } & Record<string, unknown>
  }
  // A field the read leaves out (a user's email is visible to its owner only).
  return docs[0] as unknown as ({ id: string | number } & Record<string, unknown>) | undefined
}

/**
 * Creates the record, or rewrites it when `rewrite` is set; otherwise leaves
 * it as it is. Returns its id and whether this run wrote it. The data is built
 * only for a write: building it stores the record's photos, and a photo
 * stored but not attached would read as "removed by the staff" to the
 * backfill.
 */
async function upsert(
  payload: Payload,
  collection: Collection,
  field: string,
  names: string[],
  buildData: () => Promise<Record<string, unknown>>,
  rewrite: boolean,
) {
  const found = await findByNames(payload, collection, field, names)
  if (found && !rewrite) return { id: String(found.id), written: false, created: false }
  const options = {
    collection,
    locale: 'en' as const,
    depth: 0,
    overrideAccess: true,
    context: CONTEXT,
    data: (await buildData()) as never,
  }
  if (!found) {
    const created = await payload.create(options)
    return { id: String(created.id), written: true, created: true }
  }
  await payload.update({ ...options, id: found.id })
  return { id: String(found.id), written: true, created: false }
}

/**
 * Stands catalog works in the scene, one per room of the realistic map, so
 * the museum exhibits them: `museums.objects` is derived from the placed
 * `museum-objects` items when the museum is saved (`syncMuseumObjects`).
 * `firstRoom` skips the rooms the works already placed occupy.
 */
export function placeObjects(
  map: ParsedBuildJson,
  objects: { id: string; name: string }[],
  firstRoom = 0,
) {
  const nodes = map.nodes as Record<string, unknown>
  const level = Object.values(nodes).find((node) => LevelNode.safeParse(node).success) as
    { id: string; children?: string[] } | undefined
  const rooms = Object.values(nodes).flatMap((node) => {
    const zone = ZoneNode.safeParse(node)
    return zone.success && zone.data.spaceRole === 'room' ? [zone.data] : []
  })
  if (!level || !rooms.length) return map
  objects.forEach((object, index) => {
    const polygon = rooms[(firstRoom + index) % rooms.length]!.polygon
    const x = polygon.reduce((sum, [px]) => sum + px, 0) / polygon.length
    const z = polygon.reduce((sum, [, pz]) => sum + pz, 0) / polygon.length
    const item = ItemNode.parse({
      parentId: level.id,
      position: [x, 0, z],
      // Catalog works have no Mint model yet: the default standee, as the
      // editor places it, made absolute on the deploy's public URL (Pascal
      // resolves relative paths against its own CDN). The Museums hook swaps
      // in the real model once one is generated (`upgradeDefaultModelNode`).
      asset: placeableObjectAsset({ id: object.id, name: object.name }),
    })
    nodes[item.id] = item
    level.children = [...(level.children ?? []), item.id]
  })
  return map
}

/** Stable stored names of the catalog's photos (see `seed-media.ts`). */
const contentPhotoName = (object: CatalogObject, index: number) =>
  `content-${object.key}-${index + 1}.jpg`
const tourPhotoName = (title: string) => {
  const tour = CATALOG_TOURS.find((candidate) => candidate.title === title)!
  const index = CATALOG_TOURS.filter((t) => t.museumKey === tour.museumKey).indexOf(tour)
  return `tour-${tour.museumKey}-${index + 1}.jpg`
}

const museumDescription = (museum: CatalogMuseum) =>
  `${museum.descriptionHTML}\n<p><em>${museum.photoCredit}</em></p>`

export type SeededCatalog = {
  userIdByEmail: Record<string, string>
  contentIdByTitle: Record<string, string>
  tourIdByTitle: Record<string, string>
  museumIdByKey: Record<string, string>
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

  // Works and their contents, museum by museum.
  const contentIdByTitle: Record<string, string> = {}
  const objectIdByKey: Record<string, string> = {}
  const writtenObjects: string[] = []
  for (const museum of CATALOG_MUSEUMS) {
    for (const object of museum.objects) {
      const contentIds: string[] = []
      for (const [index, content] of object.contents.entries()) {
        const { id, written } = await upsert(
          payload,
          'contents',
          'title',
          [content.title, ...(content.legacyTitles ?? [])],
          async () => ({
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
        )
        if (written) console.log(`Content "${content.title}" ready`)
        contentIds.push(id)
        contentIdByTitle[content.title] = id
      }
      const { id, written } = await upsert(
        payload,
        'objects',
        'name',
        [object.name, ...(object.legacyNames ?? [])],
        async () => ({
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
      )
      if (written) {
        console.log(`Object "${object.name}" ready`)
        writtenObjects.push(id)
      }
      objectIdByKey[object.key] = id
    }
  }

  // The example museum is the editor tests' fixture: the works an older seed
  // stood there as "[DEV]" stops now belong to the MArRC, so they leave its map.
  const example = await findByNames(payload, 'museums', 'name', [EXAMPLE_MUSEUM_NAME])
  const exampleMap = example && validateBuildJson(example.map).parsed
  if (example && exampleMap) {
    let map = exampleMap
    for (const id of Object.values(objectIdByKey)) map = withoutObjectNodes(map, id)
    if (map !== exampleMap) {
      await payload.update({
        collection: 'museums',
        id: example.id,
        depth: 0,
        overrideAccess: true,
        data: { map },
      })
      console.log(`Catalog works taken off the map of "${EXAMPLE_MUSEUM_NAME}"`)
    }
  }

  // Museums, with their works stood on their maps.
  const museumIdByKey: Record<string, string> = {}
  for (const museum of CATALOG_MUSEUMS) {
    const works = museum.objects.map((object) => ({
      key: object.key,
      id: objectIdByKey[object.key]!,
      name: object.name,
    }))
    const freshMap = () => {
      // Built museums get their own plan; the others keep the shared fixture
      // until their builder lands (`reports/Guida Fase 2 builder mappe.md`).
      const builders: Record<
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
      const build = builders[museum.key]
      if (build) {
        const { map, levels, spots } = build()
        return placeWorkItems(map, levels, spots, works, `seed-${museum.key}`)
      }
      return placeObjects(createRealisticMuseumMap(`seed-${museum.key}`), works)
    }
    /**
     * Both navmeshes of a map, measured: the boot's memory budget matters
     * (`reports/Guida Fase 2 builder mappe.md`, step 2).
     */
    const navMeshesOf = (map: ParsedBuildJson) => {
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
    const museumData = async () => ({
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
    })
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
        data: { ...(await museumData()), map, ...navMeshesOf(map) } as never,
      })
      museumIdByKey[museum.key] = String(created.id)
      // The marker of what was written: later seed versions may replace it
      // only while it is intact (`scripts/seed-map-state.ts`).
      await saveSeedMapState(payload, museum.key, mapState(map))
      console.log(`Museum "${museum.name}" created`)
      continue
    }
    museumIdByKey[museum.key] = String(found.id)
    // A map edited in the editor is staff work: never replaced, only given
    // the works it lacks (in the rooms after the ones already used). A
    // museum saved before maps existed gets the whole scene. A map still
    // exactly as an older seed wrote it is replaced by the current builder.
    const existingMap = validateBuildJson(found.map).parsed
    const marker = await readSeedMapState(payload, museum.key)
    // The layout the previous seed built: the frozen fixture with its works.
    const legacyMap = placeObjects(
      createRealisticMuseumMap(`seed-${museum.key}`, {
        gardenEntrance: museum.key === 'borghese',
      }),
      works,
    )
    let map: ParsedBuildJson | undefined
    if (!existingMap) {
      map = freshMap()
    } else if (
      mapMayBeReplaced({
        map: existingMap,
        marker,
        legacy: { map: legacyMap, placements: workPlacements(legacyMap) },
      })
    ) {
      console.log(`Museum "${museum.name}": its map is still the seed's, replacing it`)
      map = freshMap()
    } else {
      const placed = placedObjectIds(existingMap)
      const missing = works.filter((work) => !placed.has(work.id))
      if (missing.length) map = placeObjects(existingMap, missing, placed.size)
    }
    if (rewrite || map) {
      // Through the Local API: its `syncMuseumObjects` hook derives
      // `museums.objects` from the map, which a raw write would leave stale.
      // Navmeshes are generated only when a map is written (or the first run
      // fills old ones), never on every boot: each costs seconds and memory.
      const navMap =
        map ?? (rewrite && (!found.navMesh || !found.navMeshWheelchair) ? existingMap : undefined)
      await payload.update({
        collection: 'museums',
        id: found.id,
        locale: 'en',
        depth: 0,
        overrideAccess: true,
        data: {
          ...(rewrite ? await museumData() : {}),
          ...(map ? { map } : {}),
          ...(navMap ? navMeshesOf(navMap) : {}),
        } as never,
      })
      if (map) await saveSeedMapState(payload, museum.key, mapState(map))
      console.log(`Museum "${museum.name}" updated`)
    }
  }

  // Authors, movements and events of the works, from the recorded Wikidata
  // snapshot: the boot never calls Wikidata.
  if (writtenObjects.length) {
    const localReq = await createLocalReq({}, payload)
    const wikidata = await offlineWikidataFetch()
    let linked = 0
    for (const id of writtenObjects) {
      try {
        linked += (await importWikidataSubjects(localReq, id, wikidata)).subjects
      } catch (error) {
        console.warn(`No Wikidata subjects for object ${id}: ${String(error)}`)
      }
    }
    console.log(`Catalog: ${linked} subject links from Wikidata`)
  }

  const tourIdByTitle: Record<string, string> = {}
  for (const tour of CATALOG_TOURS) {
    const stops = tour.stops.map((title) => {
      const id = contentIdByTitle[title]
      if (!id) throw new Error(`Tour "${tour.title}": no content titled "${title}"`)
      return id
    })
    const firstWork = CATALOG_MUSEUMS.flatMap((museum) => museum.objects).find((object) =>
      object.contents.some((content) => content.title === tour.stops[0]),
    )!
    const { id, written } = await upsert(
      payload,
      'tours',
      'title',
      [tour.title, ...(tour.legacyTitles ?? [])],
      async () => ({
        title: tour.title,
        description: tour.description,
        // Tours have no `bodyHTML` input (contents and museums do).
        body: convertHTMLToLexical({ editorConfig, JSDOM, html: tour.bodyHTML }),
        logistics: tour.logistics,
        contents: stops,
        museum: museumIdByKey[tour.museumKey],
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
    )
    tourIdByTitle[tour.title] = id
    if (written) console.log(`Tour "${tour.title}" ready`)
    // Saved before the visitable-stops fields existed? Fill them (a no-op
    // otherwise); every later change keeps them up to date (hooks).
    else await refreshVisitableStops({ payload, where: { id: { equals: id } } })
  }

  // One membership per museum: its demo author, alternating Director and
  // Curator. The unique (user, museum) index keeps re-seeds idempotent.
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

  await backfillCatalogMedia(payload, {
    objectIdByKey,
    contentIdByTitle,
    tourIdByTitle,
    museumIdByKey,
  })
  return { userIdByEmail, contentIdByTitle, tourIdByTitle, museumIdByKey }
}

/**
 * Gives every catalog record the photo it is missing and was never given: a
 * deploy whose earlier seed could not save files (an upload folder the
 * container could not write), or records an older seed created without
 * photos, get them on the next boot. A photo stored once and then removed
 * from its record stays removed (`seedPhotoOnce`).
 */
async function backfillCatalogMedia(
  payload: Payload,
  ids: {
    objectIdByKey: Record<string, string>
    contentIdByTitle: Record<string, string>
    tourIdByTitle: Record<string, string>
    museumIdByKey: Record<string, string>
  },
) {
  const update = (collection: Collection, id: string, data: Record<string, unknown>) =>
    payload.update({
      collection,
      id,
      depth: 0,
      overrideAccess: true,
      context: CONTEXT,
      data: data as never,
    })
  let added = 0
  for (const museum of CATALOG_MUSEUMS) {
    for (const object of museum.objects) {
      const alt = `${object.name}, ${object.artist}`
      const source = seedAssetPath('objects', object.key)
      const objectId = ids.objectIdByKey[object.key]!
      const work = await payload.findByID({
        collection: 'objects',
        id: objectId,
        depth: 0,
        overrideAccess: true,
        select: { thumbnail: true },
      })
      if (!work.thumbnail) {
        const filename = `${object.key}.jpg`
        const photo = await seedPhotoOnce(payload, {
          collection: 'objectsThumbnails',
          filename,
          source,
          alt,
          focalY: object.focalY,
        })
        if (photo) {
          await update('objects', objectId, { thumbnail: photo })
          added++
        }
      }
      for (const [index, content] of object.contents.entries()) {
        const contentId = ids.contentIdByTitle[content.title]!
        const doc = await payload.findByID({
          collection: 'contents',
          id: contentId,
          depth: 0,
          overrideAccess: true,
          select: { images: true },
        })
        if (doc.images?.length) continue
        const filename = contentPhotoName(object, index)
        const photo = await seedPhotoOnce(payload, {
          collection: 'contentImages',
          filename,
          source,
          alt,
          focalY: object.focalY,
        })
        if (photo) {
          await update('contents', contentId, { images: [photo] })
          added++
        }
      }
    }
    const museumId = ids.museumIdByKey[museum.key]!
    const doc = await payload.findByID({
      collection: 'museums',
      id: museumId,
      depth: 0,
      overrideAccess: true,
      select: { thumbnails: true },
    })
    if (!doc.thumbnails?.length) {
      const photo = await seedPhotoOnce(payload, {
        collection: 'museumThumbnails',
        filename: `museum-${museum.key}.jpg`,
        source: seedAssetPath('museums', museum.key),
        alt: `${museum.name}, ${museum.city}`,
      })
      if (photo) {
        await update('museums', museumId, { thumbnails: [photo] })
        added++
      }
    }
  }
  for (const tour of CATALOG_TOURS) {
    const tourId = ids.tourIdByTitle[tour.title]!
    const doc = await payload.findByID({
      collection: 'tours',
      id: tourId,
      depth: 0,
      overrideAccess: true,
      select: { thumbnail: true },
    })
    if (doc.thumbnail) continue
    const work = CATALOG_MUSEUMS.flatMap((museum) => museum.objects).find((object) =>
      object.contents.some((content) => content.title === tour.stops[0]),
    )!
    const photo = await seedPhotoOnce(payload, {
      collection: 'toursThumbnails',
      filename: tourPhotoName(tour.title),
      source: seedAssetPath('objects', work.key),
      focalY: work.focalY,
      alt: `${work.name}, ${work.artist}`,
    })
    if (photo) {
      await update('tours', tourId, { thumbnail: photo })
      added++
    }
  }
  if (added) console.log(`Catalog: ${added} missing photos added`)
}
