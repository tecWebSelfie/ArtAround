import { describe, expect, it } from 'vitest'
import { BASE } from './helpers'

/**
 * Nightly QA 2026-12-10 (area A, F4 upload collections): asking an upload
 * collection's file route for a file that doesn't exist answers 500
 * "Something went wrong" (and logs "File <name> for collection <slug> is
 * missing on the disk") instead of 404, for anonymous visitors, on every
 * public upload collection (`/api/<slug>/file/<name>`). The route resolves no
 * document for the name, then still opens the file path under the collection's
 * folder and the ENOENT surfaces as a server error. A mistyped or stale image
 * URL (a redeploy replaces the files, docs/standalone-deploy.md) therefore
 * reads as an outage, and anyone can fill the error log with one request each.
 * `..%252f..%252fpackage.json` takes the same path. Correct behaviour: 404 (a
 * 403 is acceptable for traversal-looking names), never 5xx.
 */
const SLUGS = ['contentImages', 'museumThumbnails', 'usersPropics', 'museumMaps', 'objectsModels']

describe('file route of the upload collections', () => {
  it.each(SLUGS)('%s answers 404 for a file that does not exist', async (slug) => {
    const res = await fetch(`${BASE}/api/${slug}/file/qa-does-not-exist-${Date.now()}.jpg`)
    expect(res.status).toBeLessThan(500)
    expect(res.status).toBe(404)
  })
})
