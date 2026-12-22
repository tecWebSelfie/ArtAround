import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import config from '@/payload.config'
import { requireMongoDB } from '../helpers/mongodb'

/**
 * Regression: a content's sources (the numbered links at the end of its
 * page) took any text. Any author could store a `javascript:` address, which
 * only React's own blocking kept from running, and a label of thousands of
 * characters. A source now links to a web address (http or https) and its
 * label is capped. Real MongoDB through the Local API.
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

const createWithSource = async (source: { label: string; url?: string }) => {
  const doc = await payload.create({
    collection: 'contents',
    locale: 'en',
    data: {
      title: `Sources ${suffix} ${created.length}`,
      difficulty: 'easy',
      body,
      author: authorId,
      sources: [source],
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
      email: `sources-${suffix}@example.com`,
      password: 'test-password',
      username: `sources${suffix}`,
      name: { firstName: 'Sources', lastName: 'Spec' },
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

describe('content sources', () => {
  it('keeps a web source and one without an address', async () => {
    await expect(
      createWithSource({ label: 'Catalogue', url: 'https://example.com/catalogue' }),
    ).resolves.toBeTruthy()
    await expect(createWithSource({ label: 'A printed book' })).resolves.toBeTruthy()
  })

  for (const url of ['javascript:alert(1)', 'data:text/html,<b>x</b>', 'example.com', 'https://']) {
    it(`refuses the address "${url}"`, async () => {
      await expect(createWithSource({ label: 'Bad', url })).rejects.toThrow(/invalid/)
    })
  }

  it('refuses a label longer than 300 characters', async () => {
    await expect(createWithSource({ label: 'L'.repeat(301) })).rejects.toThrow(/invalid/)
  })
})
