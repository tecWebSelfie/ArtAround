import { afterAll, describe, expect, it } from 'vitest'
import { call, richText, Sandbox } from './helpers'

/**
 * Nightly QA 2026-12-09, flow contents (area D). Low/Medium.
 *
 * `createdAt` is accepted from any signed-in author, on create and on update
 * (`POST /api/contents` with `createdAt: "2099-01-01"` answers 201 and stores
 * it; so does a PATCH). The search index copies it into `source_created_at`,
 * the last key of the browsing order (`priority:desc,source_created_at:desc`),
 * so a content dated in the future is the FIRST card of `/search/contents` for
 * everyone, and a creator can also backdate their work.
 * Expected: the server owns the timestamp (the field is read-only for clients,
 * as `createdBy` is), so a created content is dated "now" and a PATCH of
 * `createdAt` leaves it unchanged.
 */
const sandbox = new Sandbox()
afterAll(() => sandbox.cleanup())

describe('content timestamps', () => {
  it('ignores a createdAt sent by the author', async () => {
    const author = await sandbox.user('qats')
    const { object } = await sandbox.anchors()
    const res = await call('POST', '/api/contents', {
      token: author.token,
      body: {
        title: `qa-ts-${Date.now()}`,
        body: richText('b'),
        difficulty: 'easy',
        rightsDeclaredAt: new Date().toISOString(),
        attachToObject: object,
        createdAt: '2099-01-01T00:00:00Z',
      },
    })
    expect(res.status).toBe(201)
    sandbox.track('contents', res.json.doc.id)
    expect(new Date(res.json.doc.createdAt).getTime()).toBeLessThan(Date.now() + 60_000)

    const patch = await call('PATCH', `/api/contents/${res.json.doc.id}`, {
      token: author.token,
      body: { createdAt: '2000-01-01T00:00:00Z' },
    })
    const created = patch.status === 200 ? patch.json.doc.createdAt : res.json.doc.createdAt
    expect(new Date(created).getFullYear()).toBeGreaterThan(2020)
  })
})
