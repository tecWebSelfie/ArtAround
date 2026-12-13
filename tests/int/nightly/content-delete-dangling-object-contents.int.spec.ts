import { afterAll, describe, expect, it } from 'vitest'
import { call, Sandbox } from './helpers'

/**
 * Nightly QA 2026-12-09, flow contents delete (area D). Low (data integrity).
 *
 * `objects.contents` is the owning side of the object → content relation,
 * and `Contents.afterDelete` does not remove the id from it (it cleans quiz
 * questions, tours and the search row only). After the author deletes a
 * content, `GET /api/objects/<id>?depth=0` still lists the dead id: the work
 * keeps a ghost "content", the editor counts it, and `minRows: 1` is
 * satisfied by a document that no longer exists.
 * Expected: deleting a content also takes it out of the work's list.
 */
const sandbox = new Sandbox()
afterAll(() => sandbox.cleanup())

describe('deleting a content', () => {
  it('removes it from the work it was about', async () => {
    const author = await sandbox.user('qadel')
    const { object } = await sandbox.anchors()
    const content = await sandbox.content(author, object)
    const before = await call('GET', `/api/objects/${object}?depth=0`)
    expect(before.json.contents).toContain(content.id)

    const del = await call('DELETE', `/api/contents/${content.id}`, { token: author.token })
    expect(del.status).toBe(200)

    const after = await call('GET', `/api/objects/${object}?depth=0`)
    expect(after.json.contents ?? []).not.toContain(content.id)
  })
})
