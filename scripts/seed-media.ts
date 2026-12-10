/**
 * Uploads the seeds' photos from `seed-assets/` (copied next to the
 * standalone build by scripts/copy-standalone-assets.mjs), so the seeds never
 * need the network. Shared by the catalog seed (`seed-catalog.ts`) and the
 * demo museum seed (`seed-demo-museum.ts`).
 *
 * Every upload gets its own stored file name, chosen by the caller and stable
 * across runs (`content-<work>-<n>.jpg`, `tour-<museum>-<n>.jpg`…): the name
 * is how a later boot tells "never uploaded" from "uploaded, then removed by
 * the staff", and only the first gets the photo again (`seedPhotoOnce`).
 */
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import type { Payload } from 'payload'

/** The upload collections a seed fills: all share `imageUpload`'s sizes. */
export type PhotoCollection =
  'objectsThumbnails' | 'contentImages' | 'toursThumbnails' | 'museumThumbnails'

/** Relative to the working directory: the repository, or the standalone root. */
export const seedAssetPath = (folder: 'objects' | 'museums', key: string) =>
  path.resolve('seed-assets', folder, `${key}.jpg`)

/** The upload already stored under `filename`, if any. */
export async function findSeedPhoto(
  payload: Payload,
  collection: PhotoCollection,
  filename: string,
) {
  const { docs } = await payload.find({
    collection,
    where: { filename: { equals: filename } },
    depth: 0,
    limit: 1,
    overrideAccess: true,
  })
  return docs[0]?.id as string | undefined
}

/**
 * The upload stored as `filename`, created from `source` the first time.
 * Undefined when the file can't be read or saved (a standalone without
 * `seed-assets/`, an upload folder the container can't write): the record is
 * seeded without its photo and the next boot's backfill tries again.
 */
export async function seedPhoto(
  payload: Payload,
  {
    collection,
    filename,
    source,
    alt,
    focalY,
  }: {
    collection: PhotoCollection
    filename: string
    source: string
    alt: string
    /** Where the subject's face or centre is, in % of the height (`pictureFocus`). */
    focalY?: number
  },
) {
  const existing = await findSeedPhoto(payload, collection, filename)
  if (existing) return existing
  try {
    const data = await readFile(source)
    const doc = await payload.create({
      collection,
      locale: 'en',
      depth: 0,
      overrideAccess: true,
      // The focal point is what card crops keep (src/lib/picture.ts); staff
      // can move it in the admin's image editor.
      data: focalY === undefined ? { alt } : { alt, focalX: 50, focalY },
      // A `file` rather than `filePath`, so the stored name is ours and not
      // the source's: one photo feeds several collections and records.
      file: { data, mimetype: 'image/jpeg', name: filename, size: data.length },
    })
    return String(doc.id)
  } catch (error) {
    console.warn(`No photo "${filename}": ${String(error)}`)
    return undefined
  }
}

/**
 * For a backfill: the photo only when none was ever stored under `filename`.
 * One already stored but missing from its record means the staff took it off
 * on purpose, and a boot must not put it back.
 */
export async function seedPhotoOnce(payload: Payload, options: Parameters<typeof seedPhoto>[1]) {
  if (await findSeedPhoto(payload, options.collection, options.filename)) return undefined
  return seedPhoto(payload, options)
}
