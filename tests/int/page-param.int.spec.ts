import { describe, expect, it } from 'vitest'
import { pageHref, parsePageParam } from '@/lib/page-param'

/**
 * `?page=` of the paginated lists (`src/lib/page-param.ts`). Regression: the
 * marketplace and `/search/*` read `?page=1.5` as a fractional page (the
 * pager read "0.5 1.5 / 5 2.5" on the deployed site).
 */
describe('the page parameter', () => {
  it('is a whole page, 1 for anything else', () => {
    expect(parsePageParam('1.5')).toBe(1)
    expect(parsePageParam('3.9')).toBe(3)
    expect(parsePageParam(['4', '2'])).toBe(4)
    for (const bad of [undefined, '', 'abc', '-2', '0', 'NaN', 'Infinity']) {
      expect(parsePageParam(bad)).toBe(1)
    }
  })

  it('moves to another page keeping every other parameter', () => {
    expect(pageHref('/en/search/contents', { q: 'giotto', at: 'x', page: '999' }, 5)).toBe(
      '/en/search/contents?q=giotto&at=x&page=5',
    )
    expect(pageHref('/en/marketplace', { page: '999', kind: 'tours' }, 1)).toBe(
      '/en/marketplace?kind=tours',
    )
  })
})
