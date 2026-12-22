import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, expect, it, vi } from 'vitest'
import { mockBody } from '@/mocks/content.mock'
import config from '@/payload.config'
import { requireMongoDB } from '../helpers/mongodb'

/**
 * Regression: after an author corrected a content, "Shorter", "For children"
 * and "Tell me more" kept showing the texts written from the old version,
 * forever. Real MongoDB, with the collections' own hooks.
 */
vi.mock('server-only', () => ({}))

const suffix = Math.random().toString(36).slice(2, 8)
let payload: Payload
let userId: string
let contentId: string
let objectId: string

beforeAll(async () => {
  await requireMongoDB()
  payload = await getPayload({ config: await config })
  const user = await payload.create({
    collection: 'users',
    data: {
      email: `editor-${suffix}@example.com`,
      password: 'test-password-1',
      username: `editor_${suffix}`,
      name: { firstName: 'Editor', lastName: 'Spec', fullName: '' },
    },
  })
  userId = user.id
  const content = await payload.create({
    collection: 'contents',
    data: {
      title: `Versions ${suffix}`,
      difficulty: 'easy',
      body: mockBody('Painted in 1514.'),
      author: userId,
    } as never,
    context: { skipContentAudio: true },
  })
  contentId = content.id
  const object = await payload.create({
    collection: 'objects',
    data: { name: `Work ${suffix}`, description: 'Old', contents: [contentId] } as never,
    context: { skipMintModelGeneration: true, skipWikidataImport: true },
  })
  objectId = object.id
}, 60_000)

afterAll(async () => {
  await payload.delete({
    collection: 'contentVariants',
    where: { or: [{ content: { equals: contentId } }, { object: { equals: objectId } }] },
  })
  if (objectId) await payload.delete({ collection: 'objects', id: objectId })
  await payload.delete({ collection: 'contents', where: { id: { equals: contentId } } })
  if (userId) await payload.delete({ collection: 'users', id: userId })
})

const variant = (owner: { content: string } | { object: string }, generated = true) =>
  payload.create({
    collection: 'contentVariants',
    data: {
      kind: 'more',
      angle: 'more',
      ...owner,
      body: mockBody('Painted in 1514, in short.'),
      generation: { generated },
    } as never,
  })
const left = async (owner: 'content' | 'object', id: string) =>
  (await payload.count({ collection: 'contentVariants', where: { [owner]: { equals: id } } }))
    .totalDocs

it('drops the generated versions when the original text changes, keeping hand-written ones', async () => {
  await variant({ content: contentId })
  await variant({ content: contentId }, false)
  await variant({ object: objectId })
  // Nothing about the text: the versions still hold, as for a translation.
  await payload.update({ collection: 'contents', id: contentId, data: { difficulty: 'hard' } })
  await payload.update({
    collection: 'contents',
    id: contentId,
    locale: 'it',
    data: { title: `Versioni ${suffix}`, body: mockBody('Dipinto nel 1514.') as never },
    context: { skipContentAudio: true },
  })
  expect(await left('content', contentId)).toBe(2)

  await payload.update({
    collection: 'contents',
    id: contentId,
    data: { body: mockBody('Painted in 1516.') as never },
    context: { skipContentAudio: true },
  })
  expect(await left('content', contentId)).toBe(1)
  expect(await left('object', objectId)).toBe(0)
})

it('drops a work’s generated texts when its description changes', async () => {
  await variant({ object: objectId })
  await payload.update({
    collection: 'objects',
    id: objectId,
    data: { description: 'New' },
    context: { skipMintModelGeneration: true },
  })
  expect(await left('object', objectId)).toBe(0)
})

it('leaves no version of a deleted content', async () => {
  await payload.delete({ collection: 'contents', id: contentId })
  expect(await left('content', contentId)).toBe(0)
})
