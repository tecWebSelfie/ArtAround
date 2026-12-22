import sharp from 'sharp'
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import config from '@/payload.config'
import { requireMongoDB } from '../helpers/mongodb'
import { dropPlaceholderThumbnailAlts } from '../../scripts/seed-catalog'

/**
 * Regression: the museum picture's localized `alt` had a default value, which
 * Payload returns for every language not translated yet, so the deployed
 * Italian museum pages named their cover "Museum thumbnail image" instead of
 * the museum. Real MongoDB through the Local API.
 */
let payload: Payload
let id: string

beforeAll(async () => {
  await requireMongoDB()
  payload = await getPayload({ config: await config })
  const data = await sharp({
    create: { width: 8, height: 8, channels: 3, background: '#888888' },
  })
    .png()
    .toBuffer()
  const doc = await payload.create({
    collection: 'museumThumbnails',
    locale: 'en',
    data: { alt: 'Palazzo Ducale, Venice' },
    file: { data, mimetype: 'image/png', name: `alt-${Date.now()}.png`, size: data.length },
    overrideAccess: true,
  })
  id = String(doc.id)
}, 60_000)

afterAll(async () => {
  if (id) await payload.delete({ collection: 'museumThumbnails', id, overrideAccess: true })
})

describe('museum picture alt', () => {
  it('has no placeholder in a language without a translation', async () => {
    const italian = await payload.findByID({
      collection: 'museumThumbnails',
      id,
      locale: 'it',
      fallbackLocale: false,
      depth: 0,
      overrideAccess: true,
    })
    expect(italian.alt).not.toBe('Museum thumbnail image')
    const fallback = await payload.findByID({
      collection: 'museumThumbnails',
      id,
      locale: 'it',
      depth: 0,
      overrideAccess: true,
    })
    expect(fallback.alt).toBe('Palazzo Ducale, Venice')
  })

  // The placeholder was also stored as the picture's translations (it was the
  // default when they were written): the deployed Italian and German museum
  // pages still named their cover "Museum thumbnail image". The seed's repair
  // drops those values and their translator receipts, and keeps the English.
  it('drops the placeholder stored as a translation', async () => {
    const model = payload.db.collections.museumThumbnails!
    await model.updateOne(
      { _id: id },
      { $set: { 'alt.it': 'Museum thumbnail image', 'alt.de': 'Museum thumbnail image' } },
    )
    const receipt = await payload.create({
      collection: 'translator-provenance',
      data: {
        collectionSlug: 'museumThumbnails',
        documentId: id,
        targetLocale: 'it',
        sourceLocale: 'en',
        sourceFingerprint: 'x',
        translatedAt: new Date().toISOString(),
      } as never,
      overrideAccess: true,
    })

    await dropPlaceholderThumbnailAlts(payload)

    const raw = (await model.findById(id, { alt: 1 }).lean()) as { alt?: Record<string, string> }
    expect(raw.alt).toEqual({ en: 'Palazzo Ducale, Venice' })
    const left = await payload.find({
      collection: 'translator-provenance',
      where: { id: { equals: receipt.id } },
      overrideAccess: true,
    })
    expect(left.totalDocs).toBe(0)
  })
})
