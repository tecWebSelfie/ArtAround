/**
 * The photo backfill of the catalog seed (`seed-catalog.ts`): fills the photos
 * its records are missing and were never given.
 */
import type { Payload } from 'payload'
import {
  CATALOG_MUSEUMS,
  CATALOG_TOURS,
  type CatalogMuseum,
  type CatalogObject,
} from './catalog-data'
import {
  CONTEXT,
  contentPhotoName,
  firstWorkOfTour,
  tourPhotoName,
  type Collection,
} from './seed-catalog-shared'
import { seedAssetPath, seedPhotoOnce } from './seed-media'

type Ids = {
  objectIdByKey: Record<string, string>
  contentIdByTitle: Record<string, string>
  tourIdByTitle: Record<string, string>
  museumIdByKey: Record<string, string>
}

/** Saves the photo on the record; returns 1, the count of photos added. */
async function attach(
  payload: Payload,
  collection: Collection,
  id: string,
  data: Record<string, unknown>,
) {
  await payload.update({
    collection,
    id,
    depth: 0,
    overrideAccess: true,
    context: CONTEXT,
    data: data as never,
  })
  return 1
}

/** A work's thumbnail and its contents' pictures; returns how many photos were added. */
async function backfillObject(payload: Payload, object: CatalogObject, ids: Ids) {
  let added = 0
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
    const thumbnail = await seedPhotoOnce(payload, {
      collection: 'objectsThumbnails',
      filename: `${object.key}.jpg`,
      source,
      alt,
      focalY: object.focalY,
    })
    if (thumbnail) added += await attach(payload, 'objects', objectId, { thumbnail })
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
    const photo = await seedPhotoOnce(payload, {
      collection: 'contentImages',
      filename: contentPhotoName(object, index),
      source,
      alt,
      focalY: object.focalY,
    })
    if (photo) added += await attach(payload, 'contents', contentId, { images: [photo] })
  }
  return added
}

/** The museum's thumbnail; returns how many photos were added. */
async function backfillMuseum(payload: Payload, museum: CatalogMuseum, museumId: string) {
  const doc = await payload.findByID({
    collection: 'museums',
    id: museumId,
    depth: 0,
    overrideAccess: true,
    select: { thumbnails: true },
  })
  if (doc.thumbnails?.length) return 0
  const photo = await seedPhotoOnce(payload, {
    collection: 'museumThumbnails',
    filename: `museum-${museum.key}.jpg`,
    source: seedAssetPath('museums', museum.key),
    alt: `${museum.name}, ${museum.city}`,
  })
  return photo ? attach(payload, 'museums', museumId, { thumbnails: [photo] }) : 0
}

/** The tour's cover, its first work's photo; returns how many photos were added. */
async function backfillTour(
  payload: Payload,
  tour: (typeof CATALOG_TOURS)[number],
  tourId: string,
) {
  const doc = await payload.findByID({
    collection: 'tours',
    id: tourId,
    depth: 0,
    overrideAccess: true,
    select: { thumbnail: true },
  })
  if (doc.thumbnail) return 0
  const work = firstWorkOfTour(tour)
  const photo = await seedPhotoOnce(payload, {
    collection: 'toursThumbnails',
    filename: tourPhotoName(tour.title),
    source: seedAssetPath('objects', work.key),
    focalY: work.focalY,
    alt: `${work.name}, ${work.artist}`,
  })
  return photo ? attach(payload, 'tours', tourId, { thumbnail: photo }) : 0
}

/**
 * Gives every catalog record the photo it is missing and was never given: a
 * deploy whose earlier seed could not save files (an upload folder the
 * container could not write), or records an older seed created without
 * photos, get them on the next boot. A photo stored once and then removed
 * from its record stays removed (`seedPhotoOnce`).
 */
export async function backfillCatalogMedia(payload: Payload, ids: Ids) {
  let added = 0
  for (const museum of CATALOG_MUSEUMS) {
    for (const object of museum.objects) added += await backfillObject(payload, object, ids)
    added += await backfillMuseum(payload, museum, ids.museumIdByKey[museum.key]!)
  }
  for (const tour of CATALOG_TOURS) {
    added += await backfillTour(payload, tour, ids.tourIdByTitle[tour.title]!)
  }
  if (added) console.log(`Catalog: ${added} missing photos added`)
}
