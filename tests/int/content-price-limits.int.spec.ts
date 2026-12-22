import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import config from '@/payload.config'
import { requireMongoDB } from '../helpers/mongodb'

/**
 * Regression: a content could be priced at any whole number of cents, but
 * Stripe charges at least €0.50 and only whole cents, so a content at €0.01
 * (or a fractional price written through the API) could never be bought: its
 * checkout failed with a server error. Real MongoDB through the Local API.
 */
let payload: Payload
const suffix = Math.random().toString(36).slice(2, 8)
const created: { collection: 'contents' | 'users'; id: string }[] = []
let authorId: string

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

let count = 0
const createPriced = async (price: number) => {
  const doc = await payload.create({
    collection: 'contents',
    locale: 'en',
    data: {
      title: `Priced ${suffix} ${++count}`,
      difficulty: 'easy',
      body,
      author: authorId,
      price,
    } as never,
    overrideAccess: true,
  })
  created.push({ collection: 'contents', id: String(doc.id) })
  return doc
}

beforeAll(async () => {
  await requireMongoDB()
  payload = await getPayload({ config: await config })
  const author = await payload.create({
    collection: 'users',
    data: {
      email: `price-${suffix}@example.com`,
      password: 'test-password',
      username: `price${suffix}`,
      name: { firstName: 'Price', lastName: 'Spec', fullName: 'Price Spec' },
    } as never,
    overrideAccess: true,
  })
  authorId = String(author.id)
  created.push({ collection: 'users', id: authorId })
})

afterAll(async () => {
  for (const { collection, id } of created.reverse()) {
    await payload.delete({ collection, id, overrideAccess: true }).catch(() => undefined)
  }
})

describe('content price limits', () => {
  it('keeps a free content and a price Stripe can charge', async () => {
    await expect(createPriced(0)).resolves.toMatchObject({ price: 0 })
    await expect(createPriced(50)).resolves.toMatchObject({ price: 50 })
    await expect(createPriced(999_999)).resolves.toMatchObject({ price: 999_999 })
  })

  it.each([1, 49, 12.5, 1_000_000])('refuses a price of %d cents', async (price) => {
    await expect(createPriced(price)).rejects.toThrow(/invalid: Price/)
  })
})
