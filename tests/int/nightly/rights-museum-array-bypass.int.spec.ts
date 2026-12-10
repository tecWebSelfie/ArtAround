import { afterAll, describe, expect, it } from 'vitest'
import { call, richText, Sandbox } from './helpers'

/**
 * Nightly QA 2026-12-10 (area A, F3): `guardRights` (src/collections/Contents.ts)
 * only lets curators and directors of a museum make it the content's rights
 * holder (`rightsMuseum`, shown as "© <museum>" on the content page). It reads
 * the museum with `asId(data.rightsMuseum)`, which returns null for an array,
 * so `rightsMuseum: [<museumId>]` skips the check; Payload still stores the
 * first element of the array on this non-hasMany relationship. Any signed-in
 * author can therefore credit the copyright of their text to a museum they
 * have no role in (both on create and on update). The plain-string and
 * `{ id }` forms are refused with 403, as expected.
 * Correct behaviour: every form of the value goes through the same check.
 */
const sandbox = new Sandbox()
const museums: string[] = []
afterAll(async () => {
  const token = await sandbox.admin()
  for (const id of museums) await call('DELETE', `/api/museums/${id}`, { token })
  await sandbox.cleanup()
})
const fresh = () => Math.random().toString(36).slice(2, 9)

describe('rights holder museum', () => {
  it('cannot be set to a museum the author has no role in, whatever the value shape', async () => {
    const [director, author] = await Promise.all([sandbox.user('dir'), sandbox.user('aut')])
    const created = await call('POST', '/api/museums', {
      token: director.token,
      body: {
        name: `qa1210-${fresh()}`,
        shortDescription: 'qa',
        ticketInfo: { label: 'Tickets' },
        location: { address: 'Via QA 1', city: 'Bologna', latlng: [11.34, 44.49] },
      },
    })
    expect(created.status).toBe(201)
    const museum = created.json.doc.id as string
    museums.push(museum)
    const { object } = await sandbox.anchors()
    const content = await sandbox.content(author, object)

    // The reference behaviour: the string form is refused.
    const plain = await call('PATCH', `/api/contents/${content.id}`, {
      token: author.token,
      body: { rightsMuseum: museum },
    })
    expect(plain.status).toBe(403)

    // The array form must be refused too, on update...
    const array = await call('PATCH', `/api/contents/${content.id}`, {
      token: author.token,
      body: { rightsMuseum: [museum] },
    })
    const stored = await call('GET', `/api/contents/${content.id}?depth=0`, {
      token: await sandbox.admin(),
    })
    expect(stored.json.rightsMuseum ?? null).toBeNull()
    expect(array.status).toBe(403)

    // ...and on create.
    const onCreate = await call('POST', '/api/contents', {
      token: author.token,
      body: {
        title: `qa-${fresh()}`,
        body: richText('x'),
        difficulty: 'easy',
        rightsDeclaredAt: new Date().toISOString(),
        attachToObject: object,
        rightsMuseum: [museum],
      },
    })
    if (onCreate.json?.doc?.id) sandbox.track('contents', onCreate.json.doc.id)
    expect(onCreate.status).toBe(403)
  })
})
