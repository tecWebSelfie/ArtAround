import { afterAll, describe, expect, it } from 'vitest'
import { call, Sandbox } from './helpers'

/**
 * Nightly QA 2026-12-10 (area A, shape bypass): `visibility: null` turns a
 * private tour into a public one and skips the save guard that keeps private
 * contents out of public tours.
 *
 * `guardTourContents` (src/collections/Tours.ts) starts with
 * `if (!data.contents && !data.visibility) return data`, so a PATCH that only
 * sends `visibility: null` (falsy) returns before any check. Payload still
 * stores the null (the select field accepts it), and every read rule treats
 * "not private" as public (`visibility: { not_equals: 'private' }`,
 * src/lib/visibility.ts, which also matches null in Mongo). The explicit
 * `visibility: 'public'` is refused with 400 ("A public tour can't include
 * private contents"), the `null` form is accepted with 200 and the tour,
 * with its private stops, is readable by anyone.
 *
 * Correct behaviour: a null/falsy visibility is either refused or normalised
 * to the stored one (private), so the tour stays unreadable for anonymous
 * visitors, exactly as for the `'public'` form.
 */
const sandbox = new Sandbox()
afterAll(() => sandbox.cleanup())

describe('tour visibility', () => {
  it('cannot be nulled to expose a private tour with private stops', async () => {
    const [author, { museum, object }] = await Promise.all([sandbox.user('vis'), sandbox.anchors()])
    const first = await sandbox.content(author, object, { priv: true })
    const second = await sandbox.content(author, object, { priv: true })
    const created = await sandbox.tour(author, museum, [first.id, second.id], {
      visibility: 'private',
    })
    expect(created.status).toBe(201)
    const id = created.json.doc.id as string
    expect((await call('GET', `/api/tours/${id}?depth=0`)).status).toBe(404)

    // Reference behaviour: the explicit public form is refused.
    const explicit = await call('PATCH', `/api/tours/${id}`, {
      token: author.token,
      body: { visibility: 'public' },
    })
    expect(explicit.status).toBe(400)

    // The null form must not do what the public one cannot.
    await call('PATCH', `/api/tours/${id}`, { token: author.token, body: { visibility: null } })
    const anonymous = await call('GET', `/api/tours/${id}?depth=0`)
    expect(anonymous.status).toBe(404)
  })
})
