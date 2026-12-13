import { describe, expect, it } from 'vitest'
import { BASE } from './helpers'

/**
 * Nightly QA 2026-12-09, flow contents/REST reads (area D). Low/Medium.
 *
 * `GET /api/{contents,tours,objects,museums}?locale=all` (Payload's "every
 * locale" read, open to anonymous visitors) answers 500 "Something went
 * wrong." and the server logs `MongoServerError: Pipeline length must be no
 * longer than 1000 stages`: with ~36 locales the localized fields and joins
 * expand into one aggregation pipeline past Mongo's limit, so the request
 * burns a query and then crashes. (`subjects` answers 200: fewer fields.)
 * Expected: a client error (400/422) or a valid answer, never a 500.
 */
describe('locale=all on public collection reads', () => {
  for (const collection of ['contents', 'tours', 'objects', 'museums']) {
    it(`${collection} does not answer 500`, async () => {
      const res = await fetch(`${BASE}/api/${collection}?locale=all&limit=1`)
      expect(res.status).toBeLessThan(500)
    })
  }
})
