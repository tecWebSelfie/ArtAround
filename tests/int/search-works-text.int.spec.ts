import { getPayload, type Payload } from 'payload'
import { ItemNode, LevelNode } from '@pascal-app/core'
import { createMuseumMap } from '@/mocks/museum.mock'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import config from '@/payload.config'
import { buildSearchDocument } from '@/features/search/lib/documents'
import { requireMongoDB } from '../helpers/mongodb'

/**
 * Tour and content search rows carry the works their stops show (name and
 * artist, in the excerpt: searched, never shown), so "Caravaggio" finds the
 * Galleria Borghese tour (docs/search.md → "Works" in tour and content rows).
 * Regression: the move to Typesense dropped that text, and on the deployed
 * site "caravaggio" found the work and one content but not the tour showing
 * it. Real MongoDB through the Local API: the row is what the hooks and the
 * reindex write.
 */
let payload: Payload
const suffix = Math.random().toString(36).slice(2, 8)
const created: {
  collection: 'tours' | 'contents' | 'objects' | 'museums' | 'users'
  id: string
}[] = []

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

async function make(collection: (typeof created)[number]['collection'], data: object) {
  const doc = (await payload.create({
    collection,
    data: data as never,
    locale: 'en',
    context: { skipMintModelGeneration: true },
    overrideAccess: true,
  } as never)) as unknown as { id: string }
  created.push({ collection, id: String(doc.id) })
  return doc
}

/** A museum map placing `objectIds` (a tour's stops must be the museum's works). */
function mapWith(objectIds: string[]) {
  const map = createMuseumMap(`sw_${suffix}`, { width: 12, depth: 8, partitions: [] })
  const level = LevelNode.parse(
    Object.values(map.nodes).find((node) => LevelNode.safeParse(node).success),
  )
  const items = objectIds.map((id, index) =>
    ItemNode.parse({
      parentId: level.id,
      position: [2 + index, 0, 2],
      asset: {
        id,
        name: id,
        category: 'museum-objects',
        src: 'http://localhost:3000/models/Avatar.glb',
        thumbnail: '',
      },
    }),
  )
  map.nodes[level.id] = level
  for (const item of items) map.nodes[item.id] = item
  level.children = [...(level.children ?? []), ...items.map(({ id }) => id)]
  return map
}

let content: { id: string }
let work: { id: string }
let tour: { id: string }
const workName = `Boy with a Basket ${suffix}`
const artist = `Michelangelo Merisi ${suffix}`

beforeAll(async () => {
  await requireMongoDB()
  payload = await getPayload({ config: await config })
  const author = await make('users', {
    email: `sw-${suffix}@example.com`,
    password: 'test-password',
    username: `sw${suffix}`,
    name: { firstName: 'Works', lastName: 'Spec', fullName: 'Works Spec' },
  })
  // A tour needs two stops: the second shows a work by another artist.
  const about = async (name: string, by: string) => {
    const work = await make('objects', { name, artist: by })
    const doc = await make('contents', {
      title: `SW ${name}`,
      difficulty: 'easy',
      body,
      author: author.id,
    })
    // The relation is authored on the object.
    await payload.update({
      collection: 'objects',
      id: work.id,
      data: { contents: [doc.id] },
      context: { skipMintModelGeneration: true },
      overrideAccess: true,
    })
    return { work, content: doc }
  }
  const first = await about(workName, artist)
  const second = await about(`Ecstasy ${suffix}`, `Bernini ${suffix}`)
  content = first.content
  work = first.work
  const museum = await make('museums', {
    name: `SW ${suffix}`,
    accessibility: { isAccessible: false },
    shortDescription: 'Search works spec',
    ticketInfo: { label: 'free' },
    location: { address: 'x', city: 'Test', latlng: [9.19, 45.46] },
    map: mapWith([first.work.id, second.work.id]),
  })
  tour = await make('tours', {
    title: `SW tour ${suffix}`,
    contents: [first.content.id, second.content.id],
    museum: museum.id,
    author: author.id,
  })
}, 60_000)

afterAll(async () => {
  for (const { collection, id } of [...created].reverse()) {
    await payload.delete({ collection, id, overrideAccess: true }).catch(() => undefined)
  }
})

describe('works in search rows', () => {
  it('a tour row is searchable by the works and artists of its stops', async () => {
    const row = await buildSearchDocument({ payload, collection: 'tours', id: tour.id })
    expect(row?.excerpt).toContain(workName)
    expect(row?.excerpt).toContain(artist)
    expect(row?.excerpt).toContain(`Bernini ${suffix}`)
  })

  // Regression: "raffaello" found nothing on the Italian site, whose cards read
  // "Raffaello e Bologna": only the English names were indexed.
  it('tours, contents and works are searchable by their translated names', async () => {
    const italian = (collection: 'tours' | 'contents' | 'objects', id: string, data: object) =>
      payload.update({
        collection,
        id,
        locale: 'it',
        data: data as never,
        context: { skipMintModelGeneration: true },
        overrideAccess: true,
      })
    await italian('tours', tour.id, { title: `Giro ${suffix}` })
    await italian('contents', content.id, { title: `Cesto dipinto ${suffix}`, body })
    await italian('objects', work.id, { name: `Fanciullo ${suffix}`, artist: `Merisi ${suffix}` })
    const row = async (collection: 'tours' | 'contents' | 'objects', id: string) =>
      (await buildSearchDocument({ payload, collection, id }))!
    const [tourRow, contentRow, workRow] = await Promise.all([
      row('tours', tour.id),
      row('contents', content.id),
      row('objects', work.id),
    ])
    expect(tourRow.excerpt).toContain(`Giro ${suffix}`)
    expect(contentRow.excerpt).toContain(`Cesto dipinto ${suffix}`)
    for (const { excerpt } of [tourRow, contentRow, workRow]) {
      expect(excerpt).toContain(`Fanciullo ${suffix}`)
      expect(excerpt).toContain(`Merisi ${suffix}`)
    }
    // The row's own names stay English.
    expect(workRow.title).toBe(workName)
  })

  it('a content row is searchable by the work it is about', async () => {
    const row = await buildSearchDocument({ payload, collection: 'contents', id: content.id })
    expect(row?.excerpt).toContain(workName)
    expect(row?.excerpt).toContain(artist)
  })
})
