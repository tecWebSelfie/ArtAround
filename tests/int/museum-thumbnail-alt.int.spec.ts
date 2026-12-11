import sharp from 'sharp'
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import config from '@/payload.config'
import { requireMongoDB } from '../helpers/mongodb'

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
})
