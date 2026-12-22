import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import config from '@/payload.config'
import type { Content, User } from '@/payload-types'
import { requireMongoDB } from '../helpers/mongodb'

/**
 * Regression: a bought content could not become private, "it would disappear
 * from under" its buyers, but its author could simply delete it, and the
 * buyer's paid text was gone. Real MongoDB, deletes run as the author.
 */
let payload: Payload
let author: User
const suffix = Math.random().toString(36).slice(2, 8)
const created: { collection: 'users' | 'contents' | 'purchases'; id: string }[] = []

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
}

async function make<T>(collection: (typeof created)[number]['collection'], data: object) {
  const doc = await payload.create({ collection, data } as never)
  created.push({ collection, id: String((doc as { id: string }).id) })
  return doc as T
}

const makeUser = (name: string) =>
  make<User>('users', {
    email: `${name}-${suffix}@example.com`,
    password: 'test-password-1',
    username: `${name}_${suffix}`,
    name: { firstName: name, lastName: 'Spec' },
  })

/** A paid content with one purchase in the given state. */
async function soldContent(status: 'paid' | 'refunded') {
  const content = await make<Content>('contents', {
    title: `Sold ${status} ${suffix}`,
    difficulty: 'easy',
    body,
    price: 300,
    author: author.id,
  })
  const buyer = await makeUser(`buyer_${status}`)
  await make('purchases', {
    user: buyer.id,
    target: { relationTo: 'contents', value: content.id },
    unlockedContents: [content.id],
    status,
    stripeSessionID: `cs_test_${status}_${suffix}`,
  })
  return content
}

const deleteAsAuthor = (id: string) =>
  payload.delete({ collection: 'contents', id, user: author, overrideAccess: false })

beforeAll(async () => {
  await requireMongoDB()
  payload = await getPayload({ config: await config })
  author = await makeUser('seller')
}, 60_000)

afterAll(async () => {
  for (const { collection, id } of created.reverse()) {
    await payload.delete({ collection, id }).catch(() => undefined)
  }
})

describe('deleting a content on sale', () => {
  it('is refused to its author once someone bought it', async () => {
    const content = await soldContent('paid')
    await expect(deleteAsAuthor(content.id)).rejects.toThrow(
      'This content was bought: it cannot be deleted.',
    )
    expect(await payload.findByID({ collection: 'contents', id: content.id })).toBeTruthy()
  })

  it('is allowed when every purchase was refunded', async () => {
    const content = await soldContent('refunded')
    await expect(deleteAsAuthor(content.id)).resolves.toMatchObject({ id: content.id })
  })
})
