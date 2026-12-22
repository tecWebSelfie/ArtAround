import { simulateReadableStream } from 'ai'
import { MockLanguageModelV4 } from 'ai/test'
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, expect, it, vi } from 'vitest'
import { mockBody } from '@/mocks/content.mock'
import config from '@/payload.config'
import { requireMongoDB } from '../helpers/mongodb'

/**
 * Regression: a "For children" text that the model left halfway through a link
 * was saved and served to every later visitor. Real route and MongoDB, with
 * the AI SDK's test model in place of the real one.
 */
const model = vi.hoisted(() => ({ text: '', reason: 'stop' as 'stop' | 'length', calls: 0 }))
vi.mock('server-only', () => ({}))
vi.mock('@/lib/rate-limit', () => ({ allowRequest: () => true }))
vi.mock('@/features/museums/lib/museum-mode', () => ({ lockedMuseumId: async () => null }))
vi.mock('@/features/content-expansion/lib/expansion-sources', () => ({
  externalSources: async () => [],
}))
vi.mock('@/features/auth/lib/session', () => ({
  asViewer: async () => ({ user: null, overrideAccess: false as const }),
}))
vi.mock('@/features/ai/lib/ai-models', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/ai/lib/ai-models')>()),
  textModel: async () =>
    new MockLanguageModelV4({
      doStream: async () => {
        model.calls += 1
        return {
          stream: simulateReadableStream({
            chunks: [
              { type: 'text-start', id: 't' },
              { type: 'text-delta', id: 't', delta: model.text },
              { type: 'text-end', id: 't' },
              {
                type: 'finish',
                finishReason: { unified: model.reason, raw: undefined },
                usage: {
                  inputTokens: {
                    total: 1,
                    noCache: 1,
                    cacheRead: undefined,
                    cacheWrite: undefined,
                  },
                  outputTokens: { total: 1, text: 1, reasoning: undefined },
                },
              },
            ],
          }),
        }
      },
    }),
}))

const { POST } = await import('@/app/api/expand/route')
let payload: Payload
let content: string

const saved = async () =>
  (
    await payload.find({
      collection: 'contentVariants',
      where: { content: { equals: content } },
      depth: 0,
    })
  ).docs

/** A visitor taps "For children" while the model answers `text`. */
async function forChildren(text: string, reason: 'stop' | 'length' = 'stop') {
  Object.assign(model, { text, reason })
  const response = await POST(
    new Request('http://localhost/api/expand', {
      method: 'POST',
      body: JSON.stringify({
        target: 'contents',
        id: content,
        lng: 'en',
        request: { kind: 'version', difficulty: 'easy', seconds: 30, audience: 'children' },
      }),
    }),
  )
  return response.text()
}

beforeAll(async () => {
  await requireMongoDB()
  payload = await getPayload({ config: await config })
  const doc = await payload.create({
    collection: 'contents',
    data: {
      title: `Cut ${Math.random().toString(36).slice(2, 8)}`,
      difficulty: 'easy',
      body: mockBody('A young warrior in bronze.'),
    } as never,
    context: { skipContentAudio: true },
  })
  content = doc.id
}, 60_000)

afterAll(async () => {
  await payload.delete({ collection: 'contentVariants', where: { content: { equals: content } } })
  await payload.delete({ collection: 'contents', id: content })
})

it('keeps only a finished text, and replaces an unfinished one saved before', async () => {
  await forChildren('He is younger than [Bronze B](/content/6b')
  await forChildren('He is a young warrior.', 'length')
  // Saving happens when the stream ends: leave it the time it would need.
  await new Promise((resolve) => setTimeout(resolve, 500))
  expect(await saved()).toHaveLength(0)

  // One saved before this check existed.
  await payload.create({
    collection: 'contentVariants',
    locale: 'en',
    data: {
      kind: 'version',
      content,
      difficulty: 'easy',
      audience: 'children',
      durationSeconds: 30,
      body: mockBody('He is younger than'),
      generation: { generated: true, model: 'test' },
    } as never,
  })
  expect(await forChildren('He is a young warrior.')).toContain('He is a young warrior.')
  await vi.waitFor(async () =>
    expect(JSON.stringify(await saved())).toContain('He is a young warrior.'),
  )
  expect(await saved()).toHaveLength(1)

  // From now on the saved text answers, without the model.
  const calls = model.calls
  expect(await forChildren('Another text.')).toContain('He is a young warrior.')
  expect(model.calls).toBe(calls)
})

/** Regression: a finished text without a last full stop was written again for every visitor. */
it('saves a finished text that ends without a full stop', async () => {
  await payload.delete({ collection: 'contentVariants', where: { content: { equals: content } } })
  await forChildren('Look for:\n\n- the shield\n- the spear')
  await vi.waitFor(async () => expect(await saved()).toHaveLength(1))
  const calls = model.calls
  expect(await forChildren('Another text.')).toContain('the spear')
  expect(model.calls).toBe(calls)
})

/** Regression: a version staff wrote without a last full stop was replaced by the model's. */
it('never replaces a text written by hand', async () => {
  await payload.delete({ collection: 'contentVariants', where: { content: { equals: content } } })
  await payload.create({
    collection: 'contentVariants',
    locale: 'en',
    data: {
      kind: 'version',
      content,
      difficulty: 'easy',
      audience: 'children',
      durationSeconds: 30,
      body: mockBody('Written by the museum'),
    } as never,
  })
  const calls = model.calls
  expect(await forChildren('Written by the model.')).toContain('Written by the museum')
  expect(model.calls).toBe(calls)
})
