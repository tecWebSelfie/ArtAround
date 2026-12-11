import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import config from '@/payload.config'
import { seedMuseumCategories, type SeedCategory } from '../../scripts/seed-categories'
import { requireMongoDB } from '../helpers/mongodb'

/**
 * Museum category names (scripts/seed-categories.ts). Regression: the seed
 * stored the Italian names in the English locale, so English content pages
 * showed an "ARTE MODERNA" chip on the deployed site. The boot's seed now
 * writes English names, Italian under `it`, and repairs a database still
 * holding the legacy name. Real MongoDB; a spec-only slug per run.
 */
let payload: Payload
const suffix = Math.random().toString(36).slice(2, 8)
const category: SeedCategory = {
  slug: `spec-modern-${suffix}`,
  name: 'Modern art',
  itName: 'Arte moderna',
  legacyName: `Arte moderna ${suffix}`,
  description: 'Seed categories spec',
}

const nameIn = async (id: string, locale: 'en' | 'it') =>
  (
    await payload.findByID({
      collection: 'museumCategories',
      id,
      locale,
      fallbackLocale: false,
      depth: 0,
      overrideAccess: true,
    })
  ).name

beforeAll(async () => {
  await requireMongoDB()
  payload = await getPayload({ config: await config })
})

afterAll(async () => {
  await payload.delete({
    collection: 'museumCategories',
    where: { slug: { equals: category.slug } },
    overrideAccess: true,
  })
})

describe('seeded museum categories', () => {
  it('repairs a category holding its legacy Italian name in English', async () => {
    // What older seeds stored.
    const legacy = await payload.create({
      collection: 'museumCategories',
      locale: 'en',
      data: { slug: category.slug, name: category.legacyName!, description: 'x' },
      overrideAccess: true,
    })
    const ids = await seedMuseumCategories(payload, [category])
    expect(ids[category.slug]).toBe(String(legacy.id))
    expect(await nameIn(String(legacy.id), 'en')).toBe('Modern art')
    expect(await nameIn(String(legacy.id), 'it')).toBe('Arte moderna')
  })

  it('leaves a category someone renamed alone', async () => {
    const ids = await seedMuseumCategories(payload, [category])
    const id = ids[category.slug]!
    await payload.update({
      collection: 'museumCategories',
      id,
      locale: 'en',
      data: { name: 'Renaissance and Baroque' },
      overrideAccess: true,
    })
    await seedMuseumCategories(payload, [category])
    expect(await nameIn(id, 'en')).toBe('Renaissance and Baroque')
  })

  it('names every seeded category in English', async () => {
    const { MUSEUM_CATEGORIES } = await import('../../scripts/seed-categories')
    for (const seeded of MUSEUM_CATEGORIES) expect(seeded.name).not.toBe(seeded.itName)
  })
})
