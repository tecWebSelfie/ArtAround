import sharp from 'sharp'
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import config from '@/payload.config'
import { requireMongoDB } from '../helpers/mongodb'
import { must } from '@/lib/must'

/**
 * Regression: the object page's museum row showed no picture. Its loader
 * (`loadObjectRelated`) reads the museum through the `objects.museums` join
 * at depth 2 and expects `museum.thumbnails` populated; the join's default
 * `maxDepth` (1) kept them bare ids, so `museum.picture` was always null.
 */

vi.mock('server-only', () => ({}))
// A page read outside a request: an anonymous visitor, not in museum mode.
vi.mock('@/features/auth/lib/session', async () => {
  const { getPayload: load } = await import('payload')
  const { default: payloadConfig } = await import('@/payload.config')
  return {
    getSession: async () => ({ payload: await load({ config: await payloadConfig }), user: null }),
    asViewer: async () => ({ user: null, overrideAccess: false as const }),
  }
})

const { loadObjectRelated } = await import('@/features/objects/lib/object-related')

const suffix = Math.random().toString(36).slice(2, 8)

/** A tiny PNG, as an upload's `file`. */
async function png(name: string) {
  const data = await sharp({
    create: { width: 8, height: 8, channels: 3, background: { r: 200, g: 80, b: 40 } },
  })
    .png()
    .toBuffer()
  return { data, mimetype: 'image/png', name: `${name}-${suffix}.png`, size: data.length }
}

describe('the object page museum picture', () => {
  let payload: Payload
  let objectId: string
  let related: Awaited<ReturnType<typeof loadObjectRelated>>
  const created: { collection: string; id: string }[] = []

  const create = async <T extends { id: string }>(
    collection: string,
    data: Record<string, unknown>,
    file?: Awaited<ReturnType<typeof png>>,
  ): Promise<T> => {
    const doc = (await payload.create({
      collection: collection as never,
      data: data as never,
      ...(file && { file }),
      context: { skipMintModelGeneration: true },
      overrideAccess: true,
    })) as unknown as T
    created.push({ collection, id: doc.id })
    return doc
  }

  beforeAll(async () => {
    await requireMongoDB()
    payload = await getPayload({ config: await config })

    const museum = await create('museums', {
      name: `Related museum ${suffix}`,
      accessibility: { isAccessible: false },
      shortDescription: 'Object related spec',
      ticketInfo: { label: 'free' },
      location: { address: 'x', city: 'Test', latlng: [9.19, 45.46] },
    })
    const thumbnail = await create('museumThumbnails', { alt: 'Museum' }, await png('museum'))
    const object = await create('objects', { name: `Related work ${suffix}` })
    objectId = object.id
    // `museums.objects` is derived from the museum's map: write the index the
    // way a map save would, without building one.
    await must(payload.db.collections.museums).updateOne(
      { _id: museum.id },
      { $set: { objects: [object.id], thumbnails: [thumbnail.id] } },
    )

    related = await loadObjectRelated({ id: object.id, contents: [] }, 'en')
  })

  afterAll(async () => {
    for (const { collection, id } of created.reverse()) {
      await payload
        .delete({ collection: collection as never, id, overrideAccess: true })
        .catch(() => {})
    }
  })

  it("shows the museum's thumbnail, with its URL", () => {
    expect(related.museum?.name).toBe(`Related museum ${suffix}`)
    expect(related.museum?.picture).toMatchObject({
      url: expect.stringContaining('museum'),
    })
  })
})
