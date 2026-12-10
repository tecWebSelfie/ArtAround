import sharp from 'sharp'
import { afterAll, describe, expect, it } from 'vitest'
import { BASE, call, richText, Sandbox } from './helpers'

/**
 * Nightly QA 2026-12-10 (area A, F4 upload collections): the pictures of a
 * PRIVATE content are public. `contentImages` has `read: anyone`
 * (src/collections/Contents.ts) and an upload doc carries no owner or parent,
 * so once an author attaches a picture to a content and makes the content
 * private, an anonymous visitor still reads the upload doc
 * (`GET /api/contentImages/<id>`), downloads the file
 * (`/api/contentImages/file/<name>`) and can list/search every upload with
 * `GET /api/contentImages?where[filename][like]=...`, so private drafts are
 * enumerable by anyone, though the content itself answers 404.
 * Correct behaviour: a picture used only by private contents follows them
 * (readable by the author, staff and super admins only).
 */
const sandbox = new Sandbox()
const images: string[] = []
afterAll(async () => {
  const token = await sandbox.admin()
  for (const id of images) await call('DELETE', `/api/contentImages/${id}`, { token })
  await sandbox.cleanup()
})

describe('a private content picture', () => {
  it('is not readable by an anonymous visitor', async () => {
    const [author, { object }] = await Promise.all([sandbox.user('img'), sandbox.anchors()])
    const stem = `qapriv${Math.random().toString(36).slice(2, 8)}`
    const jpeg = await sharp({
      create: { width: 64, height: 64, channels: 3, background: { r: 9, g: 9, b: 9 } },
    })
      .jpeg()
      .toBuffer()
    const form = new FormData()
    form.append('alt', 'qa')
    form.append('file', new Blob([new Uint8Array(jpeg)], { type: 'image/jpeg' }), `${stem}.jpg`)
    const upload = await fetch(`${BASE}/api/contentImages`, {
      method: 'POST',
      headers: { authorization: `JWT ${author.token}` },
      body: form,
    })
    expect(upload.status).toBe(201)
    const image = ((await upload.json()) as { doc: { id: string; url: string } }).doc
    images.push(image.id)

    const created = await call('POST', '/api/contents', {
      token: author.token,
      body: {
        title: `qa-${stem}`,
        body: richText('private draft'),
        difficulty: 'easy',
        rightsDeclaredAt: new Date().toISOString(),
        attachToObject: object,
        images: [image.id],
      },
    })
    expect(created.status).toBe(201)
    const content = created.json.doc.id as string
    sandbox.track('contents', content)
    const flip = await call('PATCH', `/api/contents/${content}`, {
      token: author.token,
      body: { visibility: 'private' },
    })
    expect(flip.status).toBe(200)
    expect((await call('GET', `/api/contents/${content}?depth=0`)).status).toBe(404)

    // The picture must not stay public while its only content is private.
    const doc = await call('GET', `/api/contentImages/${image.id}`)
    const file = await fetch(BASE + image.url)
    const list = await call('GET', `/api/contentImages?where[filename][like]=${stem}&depth=0`)
    expect({ doc: doc.status, file: file.status, listed: list.json.totalDocs }).toEqual({
      doc: 404,
      file: 404,
      listed: 0,
    })
  })
})
