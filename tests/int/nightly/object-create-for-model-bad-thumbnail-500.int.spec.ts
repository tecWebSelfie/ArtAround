import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { BASE, call, Sandbox, type Account } from './helpers'

/**
 * Nightly QA 2026-12-09 (area D, flow 1): `POST /api/objects/create-for-model`
 * hands its inputs to Payload with only a shape check, so bad values reach
 * MongoDB.
 *
 * - `thumbnail` is validated as "any string up to 64 chars"
 *   (src/endpoints/objectModelGeneration.ts): `"not-an-id"` makes the ObjectId
 *   cast fail and the request answers a bare 500 "Something went wrong."
 *   (the same happens on `POST /api/objects`, the field has no id check);
 * - a well-formed id of a thumbnail that does not exist (`000000000000000000000000`)
 *   is stored as is, leaving a dangling upload reference: the flat-artwork job
 *   built from it later fails on every retry (`objectThumbnailFile`);
 * - a malformed or empty JSON body throws in `await req.json?.()` (outside any
 *   try/catch) and answers 500 too, like the generate-model route already
 *   reported in `non-object-body-500`.
 *
 * Correct behaviour: 400 for each, nothing created.
 */
const sandbox = new Sandbox()
const museums: string[] = []
let staff: Account
beforeAll(async () => {
  staff = await sandbox.user('staff')
  const res = await call('POST', '/api/museums', {
    token: staff.token,
    body: {
      name: `qa-${Math.random().toString(36).slice(2, 8)}`,
      shortDescription: 'qa',
      ticketInfo: { label: 'Tickets' },
      location: { address: 'Via QA 1', city: 'Bologna', latlng: [11.34, 44.49] },
    },
  })
  if (res.status !== 201) throw new Error(`museum create failed: ${res.status}`)
  museums.push(res.json.doc.id)
})
afterAll(async () => {
  const token = await sandbox.admin()
  for (const id of museums) await call('DELETE', `/api/museums/${id}`, { token })
  await sandbox.cleanup()
})

const create = (body: unknown) =>
  call('POST', '/api/objects/create-for-model', { token: staff.token, body })

describe('create-for-model with hostile input', () => {
  it('refuses a thumbnail that is not an id with a 4xx', async () => {
    const res = await create({ name: 'qa thumb junk', thumbnail: 'not-an-id' })
    expect(res.status).toBeGreaterThanOrEqual(400)
    expect(res.status).toBeLessThan(500)
  })

  it('refuses a thumbnail that does not exist', async () => {
    const res = await create({ name: 'qa thumb ghost', thumbnail: '000000000000000000000000' })
    expect(res.status).toBeGreaterThanOrEqual(400)
    expect(res.status).toBeLessThan(500)
  })

  it('answers 400 to a malformed or empty JSON body', async () => {
    const send = async (body: string) =>
      (
        await fetch(`${BASE}/api/objects/create-for-model`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', authorization: `JWT ${staff.token}` },
          body,
        })
      ).status
    expect([await send('{bad'), await send('')]).toEqual([400, 400])
  })
})
