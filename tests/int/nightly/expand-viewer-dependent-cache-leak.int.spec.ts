import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { MockLanguageModelV4 } from 'ai/test'
import { simulateReadableStream } from 'ai'
import { getPayload, type Payload } from 'payload'
import config from '@/payload.config'
import { requireMongoDB } from '../../helpers/mongodb'
import { call, richText, Sandbox, type Account } from './helpers'

/**
 * Nightly QA 2026-11-29, flow B7 (area B: AI expansion cache).
 *
 * `/api/expand` for `target: 'objects'` builds the model prompt from the work's
 * description PLUS the bodies of the contents the *requesting* visitor can read
 * (`readSubject`: paid bodies the visitor owns or wrote, private contents their
 * author/staff can read), and from the museum's other works and contents
 * (`museumLinks`: titles and ids). The generated text is saved as a
 * `contentVariants` document keyed only by (object, angle, age, ...)
 * (`variantWhere`), which does not depend on who asked, and step 3 then serves
 * the saved text to ANY later visitor. So the first requester entitled to a
 * hidden text decides what everybody else is shown: text derived from a private
 * or unbought paid body (and the title/link of a private content) reaches
 * anonymous visitors.
 *
 * The route is called in-process (the AI is mocked with an `ai/test` model that
 * echoes the prompt it receives, so the saved text proves what entered the
 * prompt) against the same local database the nightly server uses; the viewer
 * is switched through the mocked `asViewer`, with real Payload access rules.
 * Expected: a text saved while a privileged visitor was reading never contains
 * what an anonymous visitor may not read (e.g. generate only from public
 * material, or key/skip the cache by the visitor's entitlements).
 */
const viewer = vi.hoisted(() => ({ id: null as string | null }))
const payloadRef = vi.hoisted(() => ({ current: null as unknown }))
vi.mock('server-only', () => ({}))
vi.mock('@/lib/rate-limit', () => ({ allowRequest: () => true }))
vi.mock('@/features/museums/lib/museum-mode', () => ({ lockedMuseumId: async () => null }))
vi.mock('@/features/content-expansion/lib/expansion-sources', () => ({
  externalSources: async () => [],
}))
vi.mock('@/features/auth/lib/session', () => ({
  asViewer: async () => {
    if (!viewer.id) return { user: null, overrideAccess: false as const }
    const payload = payloadRef.current as Payload
    const user = await payload.findByID({
      collection: 'users',
      id: viewer.id,
      overrideAccess: true,
      depth: 0,
    })
    return { user: { ...user, collection: 'users' }, overrideAccess: false as const }
  },
}))
// A model that answers with the whole prompt it was given: the saved text then
// shows exactly which material reached the model.
vi.mock('@/features/ai/lib/ai-models', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/ai/lib/ai-models')>()),
  textModel: async () =>
    new MockLanguageModelV4({
      provider: 'mock',
      modelId: 'echo',
      doStream: async (options) => {
        const prompt = options.prompt
          .map((message) =>
            typeof message.content === 'string'
              ? message.content
              : message.content.map((part) => ('text' in part ? part.text : '')).join(' '),
          )
          .join('\n\n')
        return {
          stream: simulateReadableStream({
            chunks: [
              { type: 'text-start', id: 't' },
              { type: 'text-delta', id: 't', delta: prompt },
              { type: 'text-end', id: 't' },
              {
                type: 'finish',
                finishReason: { unified: 'stop' as const, raw: undefined },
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

const sandbox = new Sandbox()
let payload: Payload
let author: Account
let museum: string
let object: string
let otherObject: string
const variantIds: string[] = []
const tag = Math.random().toString(36).slice(2, 9)

/** Asks `/api/expand` for an addition on `angle` of `object`, as `userId` (null: anonymous). */
async function expand(userId: string | null, angle: 'more' | 'curiosities' | 'story') {
  viewer.id = userId
  const res = await POST(
    new Request('http://localhost/api/expand', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        target: 'objects',
        id: object,
        lng: 'en',
        request: { kind: 'more', angle },
      }),
    }),
  )
  const text = await res.text()
  // Streaming saves in `onFinish`, right after the stream closes.
  await new Promise((resolve) => setTimeout(resolve, 500))
  return { status: res.status, text }
}

beforeAll(async () => {
  await requireMongoDB()
  payload = await getPayload({ config: await config })
  payloadRef.current = payload
  author = await sandbox.user('qaauth')
  ;({ museum, object } = await sandbox.placedAnchors())
  const museumDoc = await call('GET', `/api/museums/${museum}?depth=0`)
  otherObject = (museumDoc.json.objects as string[]).find((id) => id !== object)!
  // Start from no saved variant of this object, so the first requester writes it.
  const old = await payload.find({
    collection: 'contentVariants',
    where: { object: { equals: object } },
    pagination: false,
    depth: 0,
  })
  for (const doc of old.docs) {
    await payload.delete({ collection: 'contentVariants', id: doc.id })
  }
})

afterAll(async () => {
  for (const id of variantIds) {
    await payload.delete({ collection: 'contentVariants', id }).catch(() => {})
  }
  const mine = await payload.find({
    collection: 'contentVariants',
    where: { object: { equals: object } },
    pagination: false,
    depth: 0,
  })
  for (const doc of mine.docs) {
    await payload.delete({ collection: 'contentVariants', id: doc.id }).catch(() => {})
  }
  await sandbox.cleanup()
})

describe('/api/expand saves text derived from what the first requester could read', () => {
  it('private content body: not shown to an anonymous visitor', async () => {
    const marker = `PRIVBODY${tag}`
    const priv = await sandbox.content(author, object)
    await call('PATCH', `/api/contents/${priv.id}`, {
      token: author.token,
      body: { body: richText(marker), visibility: 'private' },
    })
    // Premise: the author's own request is built from the private body.
    const own = await expand(author.id, 'story')
    expect(own.status).toBe(200)
    expect(own.text).toContain(marker)
    // The saved text is then served to everyone.
    const anonymous = await expand(null, 'story')
    expect(anonymous.status).toBe(200)
    expect(anonymous.text).not.toContain(marker)
  })

  it('unbought paid body: not shown to an anonymous visitor', async () => {
    const marker = `PAIDBODY${tag}`
    const admin = await sandbox.admin()
    // Only a verified creator may set a price: the super admin creates it for the author.
    const paid = await call('POST', '/api/contents', {
      token: admin,
      body: {
        title: `qa-paid-${tag}`,
        body: richText(marker),
        difficulty: 'easy',
        rightsDeclaredAt: new Date().toISOString(),
        attachToObject: object,
        price: 500,
        author: author.id,
      },
    })
    expect(paid.status).toBe(201)
    sandbox.track('contents', paid.json.doc.id)
    // The author reads their own paid body, so it reaches the prompt and the saved text.
    const own = await expand(author.id, 'curiosities')
    expect(own.status).toBe(200)
    expect(own.text).toContain(marker)
    const anonymous = await expand(null, 'curiosities')
    expect(anonymous.status).toBe(200)
    expect(anonymous.text).not.toContain(marker)
  })

  it('private content of another work: its id and title are not offered to anonymous visitors', async () => {
    const priv = await sandbox.content(author, otherObject, { priv: true })
    const own = await expand(author.id, 'more')
    expect(own.status).toBe(200)
    expect(own.text).toContain(priv.id)
    const anonymous = await expand(null, 'more')
    expect(anonymous.status).toBe(200)
    expect(anonymous.text).not.toContain(priv.id)
    expect(anonymous.text).not.toContain(priv.title)
  })
})
