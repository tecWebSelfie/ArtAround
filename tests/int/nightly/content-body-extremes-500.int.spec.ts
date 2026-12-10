import { afterAll, describe, expect, it } from 'vitest'
import { call, richText, Sandbox } from './helpers'

/**
 * Nightly QA 2026-12-09, flow editor/huge rich text (area D). Low.
 *
 * Two bodies a client can send to `POST /api/contents` crash the write with a
 * 500 "Something went wrong." instead of a validation answer:
 *  - a 40 MB text (a 12 MB one is even stored): the BSON serializer throws
 *    `RangeError: The value of "offset" is out of range`;
 *  - a rich text nested ~400 levels deep: Mongo rejects it with
 *    `BSONObj exceeds maximum nested object depth`.
 * Neither is bounded by a field or route limit. Expected: a 4xx (400/413/422)
 * for a body that is too big or too deep, never a 500 (and the error log is
 * not the place a user finds out their text was too long).
 */
const sandbox = new Sandbox()
afterAll(() => sandbox.cleanup())

const create = async (token: string, object: string, body: unknown) => {
  const res = await call('POST', '/api/contents', {
    token,
    body: {
      title: `qa-big-${Math.random().toString(36).slice(2)}`,
      body,
      difficulty: 'easy',
      rightsDeclaredAt: new Date().toISOString(),
      attachToObject: object,
    },
  })
  if (res.status === 201) sandbox.track('contents', res.json.doc.id)
  return res
}

describe('extreme rich text bodies', () => {
  it('rejects a 40 MB body with a client error', async () => {
    const author = await sandbox.user('qabig')
    const { object } = await sandbox.anchors()
    const res = await create(author.token, object, richText('x'.repeat(40_000_000)))
    expect(res.status).toBeGreaterThanOrEqual(400)
    expect(res.status).toBeLessThan(500)
  })

  it('rejects a deeply nested body with a client error', async () => {
    const author = await sandbox.user('qadeep')
    const { object } = await sandbox.anchors()
    let node: unknown = {
      type: 'text',
      text: 'x',
      version: 1,
      format: 0,
      detail: 0,
      mode: 'normal',
      style: '',
    }
    for (let i = 0; i < 200; i++) {
      node = {
        type: 'list',
        listType: 'bullet',
        version: 1,
        format: '',
        indent: 0,
        direction: 'ltr',
        start: 1,
        tag: 'ul',
        children: [
          {
            type: 'listitem',
            value: 1,
            version: 1,
            format: '',
            indent: 0,
            direction: 'ltr',
            children: [node],
          },
        ],
      }
    }
    const res = await create(author.token, object, {
      root: {
        type: 'root',
        format: '',
        indent: 0,
        version: 1,
        direction: 'ltr',
        children: [node],
      },
    })
    expect(res.status).toBeGreaterThanOrEqual(400)
    expect(res.status).toBeLessThan(500)
  })
})
