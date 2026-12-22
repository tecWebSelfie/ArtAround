import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, expect, it } from 'vitest'
import config from '@/payload.config'
import { nameSearch } from '@/lib/name-search'
import { requireMongoDB } from '../helpers/mongodb'

/**
 * Regression: the work, subject and museum pickers of the forms and the map
 * editor's object library looked for the typed text as one piece, so
 * "cecilia ecstasy" never found "Ecstasy of Saint Cecilia".
 */
const suffix = Math.random().toString(36).slice(2, 8)
let payload: Payload
let id: string

beforeAll(async () => {
  await requireMongoDB()
  payload = await getPayload({ config: await config })
  const object = await payload.create({
    collection: 'objects',
    data: { name: `Ecstasy of Saint Cecilia (${suffix})` },
    context: { skipMintModelGeneration: true },
  })
  id = object.id
})
afterAll(() => payload.delete({ collection: 'objects', id }))

it.each([
  ['words in any order', `cecilia ecstasy ${suffix}`],
  ['words still being typed, extra spaces', `  ecst   ${suffix} `],
  ['regex characters', `(${suffix})`],
])('finds a work by %s', async (_, typed) => {
  const { docs } = await payload.find({
    collection: 'objects',
    where: { and: nameSearch(typed) },
    select: { name: true },
  })
  expect(docs.map((doc) => doc.id)).toEqual([id])
})

it('leaves out a work that misses a word, and filters nothing when empty', async () => {
  const { docs } = await payload.find({
    collection: 'objects',
    where: { and: nameSearch(`giotto ${suffix}`) },
  })
  expect(docs).toEqual([])
  expect(nameSearch('  ')).toEqual([])
})
