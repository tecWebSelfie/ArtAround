/**
 * The museum categories the base seed writes (`src/seed.ts`), by slug.
 *
 * Names are editorial (`editorial()`, translated on demand): the English
 * locale is the source, so the English name is stored there and the Italian
 * one under `it`. Older seeds wrote the Italian names into the English locale,
 * so English pages showed "ARTE MODERNA" on a content's chip; the boot's seed
 * repairs a category still holding its legacy name (`legacyName`) and leaves
 * any other edit alone. Idempotent, like the rest of the seed.
 */
import type { Payload, RequiredDataFromCollectionSlug } from 'payload'

export type SeedCategory = RequiredDataFromCollectionSlug<'museumCategories'> & {
  slug: string
  /** The Italian name, stored under `it`. */
  itName: string
  /** What older seeds stored in the English locale. */
  legacyName?: string
}

export const MUSEUM_CATEGORIES: SeedCategory[] = [
  {
    slug: 'arte-antica',
    name: 'Ancient art',
    itName: 'Arte antica',
    legacyName: 'Arte antica',
    featured: true,
    description: 'Collections from antiquity through the early Renaissance.',
    icon: 'landmark',
    color: '#B45309',
  },
  {
    slug: 'arte-moderna',
    name: 'Modern art',
    itName: 'Arte moderna',
    legacyName: 'Arte moderna',
    description: 'Painting and sculpture from the Renaissance to the 19th century.',
    icon: 'palette',
    color: '#7C3AED',
  },
  {
    slug: 'arte-contemporanea',
    name: 'Contemporary art',
    itName: 'Arte contemporanea',
    legacyName: 'Arte contemporanea',
    featured: true,
    description: 'Twentieth-century and contemporary art.',
    icon: 'sparkles',
    color: '#DB2777',
  },
  {
    slug: 'archeologia',
    name: 'Archaeology',
    itName: 'Archeologia',
    legacyName: 'Archeologia',
    description: 'Archaeological finds and ancient civilisations.',
    icon: 'amphora',
    color: '#0F766E',
  },
  {
    slug: 'scienza',
    name: 'Science',
    itName: 'Scienza',
    legacyName: 'Scienza',
    description: 'Science, technology and the history of ideas.',
    icon: 'atom',
    color: '#0369A1',
  },
]

/** Creates the missing categories, repairs legacy names; returns their ids by slug. */
export async function seedMuseumCategories(
  payload: Payload,
  categories: SeedCategory[] = MUSEUM_CATEGORIES,
): Promise<Record<string, string>> {
  const idBySlug: Record<string, string> = {}
  for (const { itName, legacyName, ...data } of categories) {
    const { docs } = await payload.find({
      collection: 'museumCategories',
      where: { slug: { equals: data.slug } },
      locale: 'en',
      limit: 1,
      depth: 0,
      overrideAccess: true,
    })
    const found = docs[0]
    // A category someone renamed keeps its name: only the legacy one moves.
    if (found && found.name !== legacyName) {
      idBySlug[data.slug] = String(found.id)
      continue
    }
    const id = found
      ? String(
          (
            await payload.update({
              collection: 'museumCategories',
              id: found.id,
              locale: 'en',
              data: { name: data.name },
              overrideAccess: true,
            })
          ).id,
        )
      : String(
          (
            await payload.create({
              collection: 'museumCategories',
              locale: 'en',
              data,
              overrideAccess: true,
            })
          ).id,
        )
    await payload.update({
      collection: 'museumCategories',
      id,
      locale: 'it',
      data: { name: itName },
      overrideAccess: true,
    })
    idBySlug[data.slug] = id
    console.log(`Category "${data.slug}" ${found ? 'renamed in English' : 'created'}`)
  }
  return idBySlug
}
