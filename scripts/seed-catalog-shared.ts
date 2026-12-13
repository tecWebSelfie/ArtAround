/**
 * Helpers shared by the catalog seed (`seed-catalog.ts`) and its photo
 * backfill (`seed-catalog-media.ts`): record lookup by current or legacy
 * name, create-or-rewrite, and the stable stored names of the photos.
 */
import type { Payload, Where } from 'payload'
import { CATALOG_MUSEUMS, CATALOG_TOURS, type CatalogObject } from './catalog-data'

/** Seeds never queue Mint models nor live Wikidata imports (offline boot). */
export const CONTEXT = { skipMintModelGeneration: true, skipWikidataImport: true }

export type Collection = 'users' | 'objects' | 'contents' | 'tours' | 'museums'

/** The first record whose `field` is one of `values` (current name first). */
export async function findByNames(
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

/** What `upsert` needs: where to look, by which names, and how to build the data. */
type UpsertOptions = {
  collection: Collection
  field: string
  names: string[]
  /** Built only for a write (see `upsert`). */
  buildData: () => Promise<Record<string, unknown>>
  rewrite: boolean
}

/**
 * Creates the record, or rewrites it when `rewrite` is set; otherwise leaves
 * it as it is. Returns its id and whether this run wrote it. The data is built
 * only for a write: building it stores the record's photos, and a photo
 * stored but not attached would read as "removed by the staff" to the
 * backfill.
 */
export async function upsert(payload: Payload, upsertOptions: UpsertOptions) {
  const { collection, field, names, buildData, rewrite } = upsertOptions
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

/** The catalog work a tour opens with: its cover is that work's photo. */
export const firstWorkOfTour = (tour: (typeof CATALOG_TOURS)[number]) =>
  CATALOG_MUSEUMS.flatMap((museum) => museum.objects).find((object) =>
    object.contents.some((content) => content.title === tour.stops[0]),
  )!

/** Stable stored names of the catalog's photos (see `seed-media.ts`). */
export const contentPhotoName = (object: CatalogObject, index: number) =>
  `content-${object.key}-${index + 1}.jpg`
export const tourPhotoName = (title: string) => {
  const tour = CATALOG_TOURS.find((candidate) => candidate.title === title)!
  const index = CATALOG_TOURS.filter((t) => t.museumKey === tour.museumKey).indexOf(tour)
  return `tour-${tour.museumKey}-${index + 1}.jpg`
}
