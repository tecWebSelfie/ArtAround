import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import config from '@/payload.config'
import { dropLegacyTitleTranslations } from '../../scripts/seed-catalog'
import { requireMongoDB } from '../helpers/mongodb'

/**
 * Regression: the catalog's first run rewrote the example museum's "[DEV]"
 * tours in English only, and on the deployed site their Italian pages kept
 * the old titles ("[DEV] Capolavori del museo civico" for "The Riace Bronzes
 * and Magna Graecia"). The repair, run by every seed, drops a translation that
 * is one of the record's legacy titles, with its translator receipt, and
 * keeps any other translation. Real MongoDB through the Local API.
 */
let payload: Payload
const suffix = Math.random().toString(36).slice(2, 8)
const LEGACY = `[DEV] Capolavori ${suffix}`
const created: { collection: 'contents' | 'users' | 'translator-provenance'; id: string }[] = []

const body = {
  root: {
    type: 'root',
    version: 1,
    direction: 'ltr',
    format: '',
    indent: 0,
    children: [
      { type: 'paragraph', version: 1, children: [{ type: 'text', version: 1, text: 'x' }] },
    ],
  },
} as never

let stale: { id: string }
let kept: { id: string }

beforeAll(async () => {
  await requireMongoDB()
  payload = await getPayload({ config: await config })
  const author = await payload.create({
    collection: 'users',
    data: {
      email: `lt-${suffix}@example.com`,
      password: 'test-password',
      username: `lt${suffix}`,
      name: { firstName: 'Legacy', lastName: 'Spec', fullName: 'Legacy Spec' },
    } as never,
    overrideAccess: true,
  })
  created.push({ collection: 'users', id: String(author.id) })
  const content = async (en: string, it: string) => {
    const doc = await payload.create({
      collection: 'contents',
      locale: 'en',
      data: { title: en, difficulty: 'easy', body, author: author.id } as never,
      overrideAccess: true,
    })
    created.push({ collection: 'contents', id: String(doc.id) })
    // Stored as an older seed or the translator left it (an Italian update
    // through the Local API would also need the Italian body).
    await payload.db.collections.contents!.updateOne({ _id: doc.id }, { $set: { 'title.it': it } })
    const receipt = await payload.create({
      collection: 'translator-provenance',
      data: {
        collectionSlug: 'contents',
        documentId: String(doc.id),
        targetLocale: 'it',
        sourceLocale: 'en',
        sourceFingerprint: 'x',
        translatedAt: new Date().toISOString(),
      },
      overrideAccess: true,
    })
    created.push({ collection: 'translator-provenance', id: String(receipt.id) })
    return { id: String(doc.id) }
  }
  stale = await content(`The Riace Bronzes ${suffix}`, LEGACY)
  kept = await content(`Riace Bronze A ${suffix}`, `Bronzo di Riace A ${suffix}`)
}, 60_000)

afterAll(async () => {
  for (const { collection, id } of [...created].reverse()) {
    await payload.delete({ collection, id, overrideAccess: true }).catch(() => undefined)
  }
})

const italianTitle = async (id: string) =>
  (
    await payload.findByID({
      collection: 'contents',
      id,
      locale: 'it',
      fallbackLocale: false,
      depth: 0,
      overrideAccess: true,
    })
  ).title

const receipts = (id: string) =>
  payload.count({
    collection: 'translator-provenance',
    where: { and: [{ documentId: { equals: id } }, { targetLocale: { equals: 'it' } }] },
    overrideAccess: true,
  })

describe('dropLegacyTitleTranslations', () => {
  it('drops a translation that is a legacy title, with its receipt', async () => {
    expect(await dropLegacyTitleTranslations(payload, 'contents', stale.id, [LEGACY])).toBe(1)
    expect(await italianTitle(stale.id)).toBeFalsy()
    expect((await receipts(stale.id)).totalDocs).toBe(0)
    const english = await payload.findByID({
      collection: 'contents',
      id: stale.id,
      locale: 'en',
      depth: 0,
      overrideAccess: true,
    })
    expect(english.title).toBe(`The Riace Bronzes ${suffix}`)
  })

  it('keeps any other translation', async () => {
    expect(await dropLegacyTitleTranslations(payload, 'contents', kept.id, [LEGACY])).toBe(0)
    expect(await italianTitle(kept.id)).toBe(`Bronzo di Riace A ${suffix}`)
    expect((await receipts(kept.id)).totalDocs).toBe(1)
  })
})
