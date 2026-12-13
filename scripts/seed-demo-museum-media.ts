/**
 * Photos of the demo museum seed (`seed-demo-museum.ts`): the works'
 * thumbnails and the covers of its contents, tours and museum card, uploaded
 * from the repository's `seed-assets/` and backfilled on later boots. Split
 * out of the seed to keep both files readable.
 */
import path from 'node:path'
import type { Payload } from 'payload'
import { OBJECTS, SUBJECT_CONTENTS, TOURS, MUSEUM } from './demo-museum-data'
import { seedAssetPath, seedPhotoOnce, type PhotoCollection } from './seed-media'

/**
 * The work's photo, uploaded once as its thumbnail: a Wikimedia Commons image
 * (`object.image`) saved in the repository at 800 px (`seed-assets/objects/`,
 * copied next to the standalone build by scripts/copy-standalone-assets.mjs),
 * so the seed never needs the network. Relative to the working directory: the
 * repository root, or the standalone root the boot script runs in.
 */
export async function objectThumbnail(payload: Payload, object: (typeof OBJECTS)[number]) {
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
export async function backfillThumbnails(payload: Payload) {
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

type CoverCollection = 'contents' | 'tours' | 'museums'
type CoverField = 'images' | 'thumbnail' | 'thumbnails'
type CoverPhoto = { collection: PhotoCollection; filename: string; source: string; alt: string }

/**
 * Gives one record its cover when it has none and none was ever stored
 * (`seedPhotoOnce`). Returns whether a cover was added; never throws.
 */
async function fillCover(
  payload: Payload,
  collection: CoverCollection,
  title: string,
  field: CoverField,
  photo: CoverPhoto,
) {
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
    if (!doc || (Array.isArray(current) ? current.length : current)) return false
    const id = await seedPhotoOnce(payload, photo)
    if (!id) return false
    await payload.update({
      collection,
      id: doc.id,
      depth: 0,
      overrideAccess: true,
      context: { skipMintModelGeneration: true },
      data: { [field]: field === 'thumbnail' ? id : [id] } as never,
    })
    return true
  } catch (error) {
    console.warn(`No cover added to "${title}": ${String(error)}`)
    return false
  }
}

const workPhoto = (
  collection: PhotoCollection,
  filename: string,
  work: (typeof OBJECTS)[number],
): CoverPhoto => ({
  collection,
  filename,
  source: seedAssetPath('objects', work.key),
  alt: `${work.name}, ${work.artist}`,
})

/** Every cover the demo museum should have: [collection, title, field, photo]. */
function demoCovers() {
  const covers: [CoverCollection, string, CoverField, CoverPhoto][] = []
  for (const object of OBJECTS) {
    for (const [index, content] of object.contents.entries()) {
      const filename = `content-${object.key}-${index + 1}.jpg`
      covers.push([
        'contents',
        content.title,
        'images',
        workPhoto('contentImages', filename, object),
      ])
    }
  }
  for (const subjectContent of SUBJECT_CONTENTS) {
    const work = OBJECTS.find((object) => object.key === subjectContent.photo)
    if (!work) continue
    const filename = `content-subject-${subjectContent.wikidataId}.jpg`
    covers.push([
      'contents',
      subjectContent.title,
      'images',
      workPhoto('contentImages', filename, work),
    ])
  }
  for (const [index, tour] of TOURS.entries()) {
    const work = OBJECTS.find((object) =>
      object.contents.some((content) => content.title === tour.stops[0]),
    )
    if (!work) continue
    const filename = `tour-pinacoteca-${index + 1}.jpg`
    covers.push(['tours', tour.title, 'thumbnail', workPhoto('toursThumbnails', filename, work)])
  }
  covers.push([
    'museums',
    MUSEUM.name,
    'thumbnails',
    {
      collection: 'museumThumbnails',
      filename: 'museum-pinacoteca.jpg',
      source: seedAssetPath('museums', 'pinacoteca'),
      alt: `${MUSEUM.name}, ${MUSEUM.city}`,
    },
  ])
  return covers
}

/**
 * Covers for the demo museum's tours, contents and museum card, which older
 * seeds left without a picture: a content shows its work's photo, a tour the
 * photo of its first stop's work, the museum its building (`seed-assets/`).
 * Fills only what is missing and was never stored (`seedPhotoOnce`), so a
 * cover the staff changed or removed stays as they left it. Never fails the
 * boot.
 */
export async function backfillDemoPhotos(payload: Payload) {
  let added = 0
  for (const [collection, title, field, photo] of demoCovers()) {
    if (await fillCover(payload, collection, title, field, photo)) added += 1
  }
  if (added) console.info(`${added} demo museum covers added.`)
}
