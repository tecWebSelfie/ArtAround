import { afterAll, describe, expect, it } from 'vitest'
import { call, richText, Sandbox } from './helpers'

/**
 * Nightly QA 2026-12-09, flow contents create (area D). Low/Medium (the
 * expected behaviour is a product decision: scope or drop the uniqueness).
 *
 * `contents.title` is `unique: true` across the WHOLE collection, private
 * contents included (src/collections/Contents.ts). Creating a content whose
 * title equals the title of someone else's PRIVATE content answers 400
 * "Value must be unique" on `title`, so any signed-in user can probe whether
 * a private content with a guessed title exists (and squat the title of an
 * author's private draft). Private contents are meant to be invisible to
 * everybody but their author (`readContents`).
 * Expected: the answer does not depend on other people's private contents.
 */
const sandbox = new Sandbox()
afterAll(() => sandbox.cleanup())

describe('content title uniqueness', () => {
  it('does not reveal the private content of another author', async () => {
    const [author, prober] = await Promise.all([sandbox.user('qapriv'), sandbox.user('qaprobe')])
    const { object } = await sandbox.anchors()
    const secret = await sandbox.content(author, object, { priv: true })

    const res = await call('POST', '/api/contents', {
      token: prober.token,
      body: {
        title: secret.title,
        body: richText('probe'),
        difficulty: 'easy',
        rightsDeclaredAt: new Date().toISOString(),
        attachToObject: object,
      },
    })
    if (res.status === 201) sandbox.track('contents', res.json.doc.id)
    expect(res.status).toBe(201)
  })
})
