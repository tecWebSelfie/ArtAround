import { ItemNode, LevelNode } from '@pascal-app/core'
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { listShopItems } from '@/features/checkout/lib/shop-items'
import { getMarketplaceResults } from '@/features/marketplace/lib/marketplace'
import { searchItems } from '@/features/search/lib/query'
import { createMuseumMap } from '@/mocks/museum.mock'
import config from '@/payload.config'
import type { Content, Tour, User } from '@/payload-types'
import { requireMongoDB } from '../helpers/mongodb'

/**
 * Regression: two lists read private documents with overridden access.
 * - The marketplace trusted the search index, so a stale row (the save that
 *   made a content private happened while Typesense was down) kept showing
 *   its title to everyone.
 * - The sandbox shop listed private tours with a paid stop, and failed whole
 *   for any signed-in visitor, whose quote can't read them.
 * Real MongoDB; only the Typesense query is replaced, to return a stale row.
 */
vi.mock('server-only', () => ({}))
vi.mock('@/features/search/lib/query', async (original) => ({
  ...(await original<typeof import('@/features/search/lib/query')>()),
  searchItems: vi.fn(),
}))

let payload: Payload
let author: User
let visitor: User
let secret: Content
let paid: Content
let privateTour: Tour
const created: {
  collection: 'tours' | 'contents' | 'objects' | 'museums' | 'users'
  id: string
}[] = []
const suffix = Math.random().toString(36).slice(2, 8)

async function make<T>(collection: (typeof created)[number]['collection'], data: object) {
  const doc = await payload.create({
    collection,
    data: data as never,
    context: { skipMintModelGeneration: true },
  } as never)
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

const makeContent = (data: Partial<Content>) =>
  make<Content>('contents', { difficulty: 'easy', body, author: author.id, ...data })

/** A museum with one work per content on its map: what a tour's stops need. */
async function makeMuseum(contents: Content[]) {
  const map = createMuseumMap(`pl_${suffix}`, { width: 12, depth: 8, partitions: [] })
  const level = LevelNode.parse(
    Object.values(map.nodes).find((node) => LevelNode.safeParse(node).success),
  )
  for (const [index, content] of contents.entries()) {
    const work = await make<{ id: string }>('objects', {
      name: `Work ${index} ${suffix}`,
      contents: [content.id],
    })
    const item = ItemNode.parse({
      parentId: level.id,
      position: [2 + index, 0, 2],
      asset: {
        id: work.id,
        name: work.id,
        category: 'museum-objects',
        src: 'http://localhost:3000/models/Avatar.glb',
        thumbnail: '',
      },
    })
    map.nodes[item.id] = item
    level.children = [...(level.children ?? []), item.id]
  }
  map.nodes[level.id] = level
  return make<{ id: string }>('museums', {
    name: `Private listings ${suffix}`,
    accessibility: { isAccessible: false },
    shortDescription: 'Private listings spec',
    ticketInfo: { label: 'free' },
    location: { address: 'x', city: 'Test', latlng: [9.19, 45.46] },
    map,
  })
}

const marketplaceTitles = async (user: User | null) =>
  (
    await getMarketplaceResults({
      payload,
      viewer: { user, overrideAccess: false },
      locale: 'en',
      query: '',
      kind: 'contents',
      price: 'all',
      page: 1,
    })
  ).items.map((item) => item.title)

const shopTitles = async (user: User | null) =>
  (await listShopItems(payload, user)).map((item) => item.title)

beforeAll(async () => {
  await requireMongoDB()
  payload = await getPayload({ config: await config })
  author = await makeUser('author')
  visitor = await makeUser('visitor')
  secret = await makeContent({ title: `Secret ${suffix}`, visibility: 'private' })
  paid = await makeContent({ title: `Paid ${suffix}`, price: 300 })
  const free = await makeContent({ title: `Free ${suffix}` })
  const museum = await makeMuseum([paid, free])
  privateTour = await make<Tour>('tours', {
    title: `Class visit ${suffix}`,
    visibility: 'private',
    author: author.id,
    museum: museum.id,
    contents: [paid.id, free.id],
  })
  vi.mocked(searchItems).mockResolvedValue({
    hits: [{ collection: 'contents', sourceId: String(secret.id) }],
    total: 1,
  } as never)
}, 60_000)

afterAll(async () => {
  for (const { collection, id } of created.reverse()) {
    await payload.delete({ collection, id }).catch(() => undefined)
  }
})

describe('the marketplace', () => {
  it('leaves a private content out, even with a stale index row', async () => {
    expect(await marketplaceTitles(null)).toEqual([])
    expect(await marketplaceTitles(visitor)).toEqual([])
    expect(await marketplaceTitles(author)).toEqual([secret.title])
  })
})

describe('the sandbox shop', () => {
  // The paid content itself is public: it must be listed for everyone.
  it.each(['anonymous', 'signed-in'])('hides a private tour from a visitor (%s)', async (who) => {
    const titles = await shopTitles(who === 'anonymous' ? null : visitor)
    expect(titles).toContain(paid.title)
    expect(titles).not.toContain(privateTour.title)
  })
})
