import { describe, expect, it } from 'vitest'
import { BASE } from './helpers'

/**
 * Found 2026-12-15 (bug hunt), flow REST reads. Low.
 *
 * `GET /api/{collection}?page=-5` (or `page=abc`), open to anonymous
 * visitors, answers 500: Payload turns the page into a negative or NaN
 * `$skip` and MongoDB refuses the query ("invalid argument to $skip
 * stage"), logged as a server error on every such request. Expected: a
 * client error (400) or a valid answer, never a 500.
 */
describe('a bad ?page= on public collection reads', () => {
  for (const page of ['-5', '0', 'abc', '1e400']) {
    for (const collection of ['contents', 'museums']) {
      it(`${collection}?page=${page} does not answer 500`, async () => {
        const res = await fetch(`${BASE}/api/${collection}?page=${page}&limit=1`)
        expect(res.status).toBeLessThan(500)
      })
    }
  }
})
