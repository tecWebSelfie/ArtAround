import { describe, expect, it } from 'vitest'
import { BASE } from './helpers'

/**
 * Found 2026-12-15 (bug hunt), flow REST reads. Low.
 *
 * Malformed list parameters, open to anonymous visitors, answered 500 and
 * logged a server error: an infinite `limit`, a `sort` that is no field
 * name (`-`, `$where`), and `where` values MongoDB can't cast or use (a
 * number field compared with text, an object where text is expected, a
 * `near` on a text field). Expected: a client error (400), never a 500.
 */
const cases = {
  sortAndLimit: ['limit=1e400', 'sort=-', 'sort=%24where', 'sort=title,,-'],
  where: [
    'where%5Bprice%5D%5Bgreater_than%5D=abc',
    'where%5Btitle%5D%5Bequals%5D%5B%24gt%5D=',
    'where%5Btitle%5D%5Bnear%5D=abc',
  ],
}

describe('malformed list parameters on public collection reads', () => {
  for (const [group, queries] of Object.entries(cases)) {
    for (const query of queries) {
      it(`${group}: contents?${query} does not answer 500`, async () => {
        const limit = query.startsWith('limit=') ? '' : '&limit=1'
        const res = await fetch(`${BASE}/api/contents?${query}${limit}`)
        expect(res.status).toBeLessThan(500)
      })
    }
  }

  it('still sorts by a real field, descending too', async () => {
    const res = await fetch(`${BASE}/api/contents?sort=-createdAt,title&limit=1`)
    expect(res.status).toBe(200)
  })
})
